const {
  default: makeWASocket,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers,
  initAuthCreds,
  BufferJSON,
  proto,
  downloadMediaMessage
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const QRCode = require('qrcode');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const { mockDb, run, get, all, syncMemoryCache } = require('../db');
const { normalizePhoneNumber } = require('../utils/phoneNormalizer');
const HospitalInfoService = require('./HospitalInfoService');
const PatientService = require('./PatientService');

const OPT_OUT_FOOTER = '\n\n_Updates band karne ke liye STOP likhein._';

function unwrapMessageContent(rawMsg, depth = 0) {
  if (!rawMsg || typeof rawMsg !== 'object' || depth > 6) return rawMsg;
  if (rawMsg.ephemeralMessage?.message) return unwrapMessageContent(rawMsg.ephemeralMessage.message, depth + 1);
  if (rawMsg.viewOnceMessage?.message) return unwrapMessageContent(rawMsg.viewOnceMessage.message, depth + 1);
  if (rawMsg.viewOnceMessageV2?.message) return unwrapMessageContent(rawMsg.viewOnceMessageV2.message, depth + 1);
  if (rawMsg.viewOnceMessageV2Extension?.message) return unwrapMessageContent(rawMsg.viewOnceMessageV2Extension.message, depth + 1);
  if (rawMsg.documentWithCaptionMessage?.message) return unwrapMessageContent(rawMsg.documentWithCaptionMessage.message, depth + 1);
  if (rawMsg.editedMessage?.message?.protocolMessage?.editedMessage) {
    return unwrapMessageContent(rawMsg.editedMessage.message.protocolMessage.editedMessage, depth + 1);
  }
  if (rawMsg.editedMessage?.message) return unwrapMessageContent(rawMsg.editedMessage.message, depth + 1);
  if (rawMsg.deviceSentMessage?.message) return unwrapMessageContent(rawMsg.deviceSentMessage.message, depth + 1);
  return rawMsg;
}

function extractMessageText(msgContent = {}) {
  return (
    msgContent.conversation ||
    msgContent.extendedTextMessage?.text ||
    msgContent.imageMessage?.caption ||
    msgContent.videoMessage?.caption ||
    msgContent.documentMessage?.caption ||
    msgContent.buttonsResponseMessage?.selectedButtonId ||
    msgContent.buttonsResponseMessage?.selectedDisplayText ||
    msgContent.listResponseMessage?.singleSelectReply?.selectedRowId ||
    msgContent.listResponseMessage?.title ||
    msgContent.templateButtonReplyMessage?.selectedId ||
    ''
  );
}

class WhatsAppService {
  constructor() {
    this.sock = null;
    this.authPath = path.join(__dirname, '../../baileys_auth_info');
    this.qrCodeData = null;
    this.pairingCode = null;
    this.pairingPhone = null;
    this.sessionStatus = 'DISCONNECTED'; // 'DISCONNECTED' | 'WAITING_FOR_SCAN' | 'PAIRING' | 'CONNECTING' | 'RECONNECTING' | 'CONNECTED'
    this.connectedPhone = null;
    this.connectedUser = null;
    this.batteryLevel = '100%';
    this.connectedAt = null;
    this.connectingStartedAt = 0;
    this.isInitializing = false;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.manualDisconnect = false;

    // Loop prevention, duplicate delivery guards & per-phone concurrency queue
    this.sentMessageIds = new Set();
    this.processedInboundIds = new Set();
    this.phoneQueues = new Map();
    this.authWriteChain = Promise.resolve();
    this.watchdogTimer = null;

    // Auto-init & 60s connection watchdog safely outside test mode
    if (process.env.NODE_ENV !== 'test' && process.env.DISABLE_WA_AUTO_INIT !== 'true') {
      const bootTimer = setTimeout(() => {
        if (!this.sock && !this.isInitializing) {
          this.initBaileys();
        }
        this.startConnectionWatchdog();
      }, 1500);
      if (typeof bootTimer.unref === 'function') bootTimer.unref();
    }
  }

  enqueuePhoneTask(phoneKey, fn) {
    const key = phoneKey || 'default';
    const prev = this.phoneQueues.get(key) || Promise.resolve();
    const next = prev
      .catch(() => {})
      .then(() => fn())
      .catch((err) => {
        console.warn(`[WhatsApp PhoneQueue Error for ${key}]`, err?.message || err);
      });
    this.phoneQueues.set(key, next);
    next.finally(() => {
      if (this.phoneQueues.get(key) === next) {
        this.phoneQueues.delete(key);
      }
    });
    return next;
  }

  startConnectionWatchdog() {
    if (this.watchdogTimer || process.env.NODE_ENV === 'test') return;
    this.watchdogTimer = setInterval(async () => {
      if (this.manualDisconnect || process.env.NODE_ENV === 'test') return;
      try {
        // Recover stuck CONNECTING state (> 90s)
        if (this.isInitializing && this.connectingStartedAt && Date.now() - this.connectingStartedAt > 90000) {
          console.warn('⚠️ [WhatsApp Watchdog] Stuck initializing >90s. Resetting socket...');
          this.isInitializing = false;
        }

        // If CONNECTED but underlying ws actually closed, force clean reconnect
        if (this.sessionStatus === 'CONNECTED' && (!this.sock || this.sock?.ws?.isClosed)) {
          console.warn('⚠️ [WhatsApp Watchdog] Detected closed socket while marked CONNECTED. Reconnecting...');
          this.sessionStatus = 'RECONNECTING';
          if (!this.reconnectTimer && !this.isInitializing) {
            this.initBaileys();
          }
          return;
        }

        // If RECONNECTING or DISCONNECTED while saved creds exist and no timer queued, trigger reconnect
        if (
          (this.sessionStatus === 'RECONNECTING' || this.sessionStatus === 'DISCONNECTED') &&
          !this.reconnectTimer &&
          !this.isInitializing &&
          !this.qrCodeData
        ) {
          const credRow = await get(`SELECT key FROM whatsapp_auth WHERE key = 'creds'`).catch(() => null);
          const hasDiskCreds = fs.existsSync(path.join(this.authPath, 'creds.json'));
          if (credRow || hasDiskCreds) {
            console.log('🔄 [WhatsApp Watchdog] Saved credentials found while disconnected — restoring connection...');
            this.initBaileys();
          }
        }
      } catch (e) {}
    }, 60000);
    if (typeof this.watchdogTimer.unref === 'function') this.watchdogTimer.unref();
  }

  async resolveMessageSender(msg) {
    const rawJid = msg?.key?.remoteJid || '';
    let resolvedPnJid = msg?.key?.remoteJidAlt || '';

    if (rawJid.endsWith('@lid') && !resolvedPnJid && this.sock?.signalRepository?.lidMapping?.getPNForLID) {
      try {
        resolvedPnJid = (await this.sock.signalRepository.lidMapping.getPNForLID(rawJid)) || '';
      } catch (e) {}
    }

    const phoneSourceJid = resolvedPnJid && resolvedPnJid.includes('@') ? resolvedPnJid : rawJid;
    const rawDigits = phoneSourceJid.split('@')[0].split(':')[0].replace(/[^\d]/g, '');
    const norm = normalizePhoneNumber(rawDigits);
    const cleanPhone = norm.valid ? norm.normalized : rawDigits;
    const replyJid = (resolvedPnJid && resolvedPnJid.includes('@') ? resolvedPnJid : rawJid).replace(/^\+/, '');
    return {
      rawJid,
      targetJid: replyJid,
      cleanPhone,
      senderPhone: '+' + cleanPhone
    };
  }

  unwrapMessageContent(rawMsg) {
    return unwrapMessageContent(rawMsg, 0);
  }

  trackSentMessageId(id) {
    if (!id) return;
    this.sentMessageIds.add(id);
    if (this.sentMessageIds.size > 2000) {
      const first = this.sentMessageIds.values().next().value;
      if (first) this.sentMessageIds.delete(first);
    }
  }

  trackProcessedInboundId(id) {
    if (!id) return false;
    if (this.processedInboundIds.has(id)) return true;
    this.processedInboundIds.add(id);
    if (this.processedInboundIds.size > 2000) {
      const first = this.processedInboundIds.values().next().value;
      if (first) this.processedInboundIds.delete(first);
    }
    return false;
  }

  /**
   * Persistent SQLite-backed Auth State for Baileys (survives ephemeral filesystem restarts)
   */
  async useSQLiteAuthState() {
    await run(
      `CREATE TABLE IF NOT EXISTS whatsapp_auth (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`
    );

    const readData = async (key) => {
      try {
        const row = await get('SELECT value FROM whatsapp_auth WHERE key = ?', [key]);
        if (!row || !row.value) return null;
        return JSON.parse(row.value, BufferJSON.reviver);
      } catch (err) {
        return null;
      }
    };

    const writeData = (key, data) => {
      this.authWriteChain = this.authWriteChain
        .then(async () => {
          const serialized = JSON.stringify(data, BufferJSON.replacer);
          await run(
            `INSERT OR REPLACE INTO whatsapp_auth (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)`,
            [key, serialized]
          );
        })
        .catch((err) => {
          console.warn('[WhatsApp Auth SQLite Write Warning]', err.message);
        });
      return this.authWriteChain;
    };

    const removeData = (key) => {
      this.authWriteChain = this.authWriteChain
        .then(async () => {
          await run('DELETE FROM whatsapp_auth WHERE key = ?', [key]);
        })
        .catch((err) => {
          console.warn('[WhatsApp Auth SQLite Delete Warning]', err.message);
        });
      return this.authWriteChain;
    };

    // One-time migration from legacy disk auth directory if SQLite creds not yet stored
    let creds = await readData('creds');
    if (!creds && fs.existsSync(path.join(this.authPath, 'creds.json'))) {
      try {
        const files = fs.readdirSync(this.authPath).filter((f) => f.endsWith('.json'));
        for (const file of files) {
          const raw = fs.readFileSync(path.join(this.authPath, file), 'utf8');
          const key = file.replace(/\.json$/, '');
          const parsed = JSON.parse(raw, BufferJSON.reviver);
          await writeData(key, parsed);
          if (key === 'creds') creds = parsed;
        }
        console.log('[Baileys Engine] Migrated existing disk auth files into SQLite whatsapp_auth.');
      } catch (migErr) {
        console.warn('[Baileys Auth Migration Warning]', migErr.message);
      }
    }

    if (!creds) {
      creds = initAuthCreds();
    }

    return {
      state: {
        creds,
        keys: {
          get: async (type, ids) => {
            const result = {};
            await Promise.all(
              ids.map(async (id) => {
                let value = await readData(`${type}-${id}`);
                if (type === 'app-state-sync-key' && value && proto?.Message?.AppStateSyncKeyData) {
                  value = proto.Message.AppStateSyncKeyData.fromObject(value);
                }
                result[id] = value;
              })
            );
            return result;
          },
          set: async (data) => {
            const tasks = [];
            for (const category of Object.keys(data)) {
              for (const id of Object.keys(data[category])) {
                const value = data[category][id];
                const key = `${category}-${id}`;
                tasks.push(value ? writeData(key, value) : removeData(key));
              }
            }
            await Promise.all(tasks);
          }
        }
      },
      saveCreds: async () => {
        await writeData('creds', creds);
      },
      readData,
      writeData,
      removeData
    };
  }

  async clearAuthState() {
    try {
      await run('DELETE FROM whatsapp_auth');
    } catch (e) {}
    try {
      if (fs.existsSync(this.authPath)) {
        fs.rmSync(this.authPath, { recursive: true, force: true });
      }
    } catch (e) {}
  }

  /**
   * Initialize Baileys Socket Session
   */
  async initBaileys() {
    if (this.isInitializing) return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    this.isInitializing = true;
    this.connectingStartedAt = Date.now();
    this.manualDisconnect = false;

    try {
      if (this.sock) {
        try {
          this.sock.ev?.removeAllListeners();
          this.sock.ws?.close();
        } catch (e) {}
        this.sock = null;
      }

      const { state, saveCreds } = await this.useSQLiteAuthState();
      let version = [2, 3000, 1043857760];
      try {
        const vInfo = await Promise.race([
          fetchLatestBaileysVersion(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('WA version fetch timeout')), 4000))
        ]);
        if (vInfo?.version) version = vInfo.version;
      } catch (e) {}

      console.log(`[Baileys Engine] Initializing WhatsApp Socket (v${version.join('.')})...`);

      this.sock = makeWASocket({
        version,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        auth: state,
        browser: Browsers.macOS('Desktop'),
        keepAliveIntervalMs: 25000,
        connectTimeoutMs: 60000,
        defaultQueryTimeoutMs: 60000,
        emitOwnEvents: false,
        markOnlineOnConnect: true,
        syncFullHistory: false,
        retryRequestDelayMs: 3000
      });

      this.sock.ev.on('creds.update', async () => {
        try {
          await saveCreds();
        } catch (e) {
          console.warn('[Baileys Creds Save Error]', e.message);
        }
      });

      this.sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          console.log('[Baileys Engine] 📲 New Real WhatsApp Web QR Code ready for scanning.');
          try {
            this.qrCodeData = await QRCode.toDataURL(qr, {
              margin: 2,
              scale: 8,
              color: { dark: '#000000', light: '#ffffff' }
            });
            this.sessionStatus = 'WAITING_FOR_SCAN';
          } catch (e) {
            console.error('[Baileys QR Generation Error]', e);
          }
        }

        if (connection === 'connecting') {
          if (this.sessionStatus !== 'WAITING_FOR_SCAN' && this.sessionStatus !== 'PAIRING') {
            this.sessionStatus = 'CONNECTING';
          }
        }

        if (connection === 'open') {
          this.reconnectAttempts = 0;
          this.sessionStatus = 'CONNECTED';
          this.qrCodeData = null;
          this.pairingCode = null;
          this.pairingPhone = null;
          this.connectedAt = new Date().toISOString();

          const userJid = this.sock?.user?.id || '';
          const phoneOnly = userJid.split(':')[0].split('@')[0];
          this.connectedPhone = phoneOnly ? '+' + phoneOnly : null;
          this.connectedUser = this.sock?.user?.name || 'Vardan Hospital WhatsApp Official';

          console.log(`[Baileys Engine] ✅ WhatsApp Connected: ${this.connectedPhone} (${this.connectedUser})`);

          // Persist WhatsApp credentials cleanly right after connect/pairing
          try {
            const { savePersistentBackup } = require('../db/persistent_backup');
            savePersistentBackup({ immediate: true }).catch(() => {});
          } catch (bkErr) {}

          // Drain queued messages that accumulated while offline
          const drainTimer = setTimeout(() => {
            this.flushOutboundQueue('hosp_techhanu_001').catch(() => {});
          }, 2000);
          if (typeof drainTimer.unref === 'function') drainTimer.unref();
        }

        if (connection === 'close') {
          const statusCode = lastDisconnect?.error?.output?.statusCode;
          const isLoggedOut = statusCode === DisconnectReason.loggedOut;
          const isConnectionReplaced = statusCode === DisconnectReason.connectionReplaced || statusCode === 440;
          const isRestartRequired = statusCode === DisconnectReason.restartRequired;

          console.log(`[Baileys Engine] Connection closed (Status: ${statusCode}, Reason: ${lastDisconnect?.error?.message}).`);

          try {
            this.sock?.ev?.removeAllListeners();
          } catch (e) {}
          this.sock = null;

          if (isLoggedOut) {
            console.warn('⚠️ [Baileys Engine] Phone unlinked/logged out (401). Clearing SQLite auth state...');
            try {
              const AlertService = require('./AlertService');
              AlertService.notifyProblem({
                module: 'WhatsApp Gateway',
                location: 'WhatsAppService.js -> connection.update (loggedOut)',
                severity: 'CRITICAL',
                error: 'WhatsApp session logged out from linked phone. Dashboard me jakar dubara QR scan karein.',
                details: { statusCode },
                allowQueue: true
              }).catch(() => {});
              const PushNotificationService = require('./PushNotificationService');
              PushNotificationService.notifyHospital('hosp_techhanu_001', {
                title: 'WhatsApp Disconnected',
                body: 'Linked WhatsApp phone logged out. Tap to open WhatsApp Connect and re-link.',
                url: '/messages',
                tag: 'wa-disconnect'
              }).catch(() => {});
            } catch (e) {}
            await this.clearAuthState();
            try {
              const { savePersistentBackup } = require('../db/persistent_backup');
              await savePersistentBackup({ immediate: true });
            } catch (bkErr) {}
            this.sessionStatus = 'DISCONNECTED';
            this.connectedPhone = null;
            this.connectedUser = null;
            this.qrCodeData = null;
            this.pairingCode = null;
            this.pairingPhone = null;
          } else {
            this.sessionStatus = isRestartRequired ? 'CONNECTING' : 'RECONNECTING';
          }

          if (!this.manualDisconnect && process.env.NODE_ENV !== 'test') {
            const delayMs = isRestartRequired
              ? 1000
              : isConnectionReplaced
              ? 15000 // Wait for overlapping Render deploy container to exit cleanly without kicking session
              : Math.min(30000, 3000 * Math.pow(2, Math.min(this.reconnectAttempts++, 4)));
            console.log(`🔄 [Baileys Engine] Reconnecting in ${delayMs}ms...`);
            this.reconnectTimer = setTimeout(() => {
              this.reconnectTimer = null;
              this.initBaileys();
            }, delayMs);
            if (typeof this.reconnectTimer.unref === 'function') this.reconnectTimer.unref();
          }
        }
      });

      // Handle Incoming WhatsApp Messages (Text, Voice Notes, Disappearing Messages, @lid JIDs, Prescription Images, Opt-Outs)
      this.sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify' || !Array.isArray(messages)) return;

        for (const msg of messages) {
          if (!msg.message) continue;
          if (msg.key?.id && this.trackProcessedInboundId(msg.key.id)) continue;

          const rawJid = msg.key.remoteJid || '';
          if (!rawJid || rawJid === 'status@broadcast' || rawJid.endsWith('@g.us') || rawJid.endsWith('@newsletter')) {
            continue;
          }

          const msgContent = unwrapMessageContent(msg.message);
          if (!msgContent || (msgContent.protocolMessage && !msgContent.conversation && !msgContent.extendedTextMessage && !msgContent.audioMessage && !msgContent.imageMessage)) {
            continue;
          }

          const { targetJid, cleanPhone, senderPhone } = await this.resolveMessageSender(msg);
          const hospitalId = process.env.DEFAULT_HOSPITAL_ID || 'hosp_techhanu_001';

          // Dispatch concurrently per phone (sequential within same phone so session state never races)
          this.enqueuePhoneTask(cleanPhone, async () => {
            await this.handleSingleInboundMessage({
              msg,
              msgContent,
              targetJid,
              cleanPhone,
              senderPhone,
              hospitalId
            });
          });
        }
      });
    } catch (err) {
      console.error('[Baileys Init Error]', err);
      this.sessionStatus = 'RECONNECTING';
      try {
        const AlertService = require('./AlertService');
        AlertService.notifyProblem({
          module: 'WhatsApp Gateway',
          location: 'WhatsAppService.js -> initBaileys',
          severity: 'CRITICAL',
          error: err,
          allowQueue: true
        }).catch(() => {});
      } catch (e) {}
      if (!this.manualDisconnect && process.env.NODE_ENV !== 'test' && !this.reconnectTimer) {
        const delayMs = Math.min(30000, 3000 * Math.pow(2, Math.min(this.reconnectAttempts++, 4)));
        console.log(`🔄 [Baileys Engine] Scheduling retry after init error in ${delayMs}ms...`);
        this.reconnectTimer = setTimeout(() => {
          this.reconnectTimer = null;
          this.initBaileys();
        }, delayMs);
        if (typeof this.reconnectTimer.unref === 'function') this.reconnectTimer.unref();
      }
    } finally {
      this.isInitializing = false;
    }
  }

  /**
   * Isolated handler for a single incoming WhatsApp message (used by live Baileys socket and unit tests)
   */
  async handleSingleInboundMessage({ msg, msgContent, targetJid, cleanPhone, senderPhone, hospitalId }) {
    let messageText = extractMessageText(msgContent);
    const isFromMe = Boolean(msg.key?.fromMe);

    // Loop guard for own / manual staff messages
    if (isFromMe) {
      if (msg.key?.id && this.sentMessageIds.has(msg.key.id)) {
        return; // Bot's own outbound message
      }

      const ownDigits = (this.sock?.user?.id || '').split(':')[0].split('@')[0].replace(/[^\d]/g, '');
      const ownNorm = normalizePhoneNumber(ownDigits);
      const ownClean = ownNorm.valid ? ownNorm.normalized : ownDigits;
      const trimmedCmd = messageText.trim().toLowerCase();

      if (ownClean && cleanPhone === ownClean && trimmedCmd.startsWith('#')) {
        const adminReply = await this.handleAdminSelfCommand(hospitalId, trimmedCmd);
        if (adminReply) {
          await this.sendText(targetJid, adminReply, { isAutoReply: true, hospitalId, persist: false });
        }
      } else if (messageText.trim()) {
        await this.recordMessage({
          hospitalId,
          senderPhone,
          recipientPhone: senderPhone,
          direction: 'outbound',
          messageText: messageText.trim(),
          waMessageId: msg.key?.id
        });
      }
      return;
    }

    const AIService = require('./AIService');
    const patient = await PatientService.findByPhone(hospitalId, cleanPhone).catch(() => null);

    // Voice Note (Audio / PTT Message -> Download w/ retry + Whisper / Gemini Transcription)
    let isAudioMessage = false;
    if (msgContent?.audioMessage && !messageText.trim()) {
      isAudioMessage = true;
      let audioBuffer = null;
      let downloadErrMsg = null;

      for (let dlAttempt = 0; dlAttempt < 2; dlAttempt++) {
        try {
          audioBuffer = await downloadMediaMessage(
            msg,
            'buffer',
            {},
            { logger: pino({ level: 'silent' }), reuploadRequest: this.sock?.updateMediaMessage }
          );
          if (audioBuffer && audioBuffer.length > 0) break;
        } catch (dlErr) {
          downloadErrMsg = dlErr?.message || 'Download error';
          await new Promise((r) => setTimeout(r, 700));
        }
      }

      if (!audioBuffer || audioBuffer.length === 0) {
        console.warn('[WhatsApp Audio Download Failed]', downloadErrMsg);
        await this.recordMessage({
          hospitalId,
          patientId: patient?.id,
          senderPhone,
          direction: 'inbound',
          messageType: 'audio',
          messageText: '[Voice Note received - media download failed]',
          waMessageId: msg.key?.id
        });
        await this.sendText(
          targetJid,
          'Namaste ji 🙏 Aapka voice note download karne me network samasya aayi. Kripya apna sawal chhote text me likhkar bhejein ya +91 83181 41915 par call karein.',
          { isAutoReply: true, hospitalId, patientId: patient?.id, isAudioMessage: true }
        );
        return;
      }

      const mime = msgContent.audioMessage.mimetype || 'audio/ogg; codecs=opus';
      const transcript = await AIService.transcribeAudioBuffer(audioBuffer, mime);
      if (transcript) {
        messageText = transcript;
      } else {
        await this.recordMessage({
          hospitalId,
          patientId: patient?.id,
          senderPhone,
          direction: 'inbound',
          messageType: 'audio',
          messageText: '[Voice Note received - transcription unavailable]',
          waMessageId: msg.key?.id
        });
        await this.sendText(
          targetJid,
          'Namaste ji 🙏 Aapka voice note mila, lekin abhi clear sunai nahi diya. Kripya apna sawal chhote text me likhkar bhejein ya +91 83181 41915 par call karein.',
          { isAutoReply: true, hospitalId, patientId: patient?.id, isAudioMessage: true }
        );
        return;
      }
    }

    // Prescription / Medical Image (Groq Vision -> Summary & Safe Medical Guardrail)
    if (msgContent?.imageMessage) {
      const captionText = messageText.trim();
      await this.recordMessage({
        hospitalId,
        patientId: patient?.id,
        senderPhone,
        direction: 'inbound',
        messageType: 'image',
        messageText: captionText ? `[Image] ${captionText}` : '[Image uploaded by patient]',
        waMessageId: msg.key?.id
      });

      if (!/^(1|book|appointment)$/i.test(captionText)) {
        try {
          const imgBuffer = await downloadMediaMessage(
            msg,
            'buffer',
            {},
            { logger: pino({ level: 'silent' }), reuploadRequest: this.sock?.updateMediaMessage }
          );
          const mime = msgContent.imageMessage.mimetype || 'image/jpeg';
          const ocrData = await AIService.extractPrescriptionFromImage(imgBuffer, mime, captionText);
          let imgReply = await AIService.analyzeImageBuffer(imgBuffer, mime, captionText);

          if (ocrData?.medicines?.length > 0 && ocrData.followupDays > 0) {
            try {
              const FollowupService = require('./FollowupService');
              const fol = await FollowupService.scheduleFollowup(hospitalId, {
                patientId: patient?.id || null,
                patientName: patient?.name || ocrData.patientName || 'WhatsApp Patient',
                patientPhone: cleanPhone,
                durationDays: ocrData.followupDays,
                reason: ocrData.diagnosis ? `Rx OCR: ${ocrData.diagnosis}` : 'Prescription Photo OCR Follow-up',
                notes: ocrData.medicines.map((m) => `${m.name} (${m.durationDays}d)`).join(', '),
                sendWhatsAppRequest: false
              });
              imgReply = `${imgReply || ocrData.summary}\n\n📅 *Auto Follow-up Scheduled:* ${fol.followup_date} (${ocrData.followupDays} din baad aapko reminder mil jayega).`;
            } catch (folErr) {}
          }

          imgReply =
            imgReply ||
            '📸 Aapki photo Vardan Hospital desk par prapt hui hai. Kripya follow-up schedule ke liye din likhein (e.g. "7 din baad") ya reception +91 83181 41915 par sampark karein.';

          await this.sendText(targetJid, imgReply, {
            isAutoReply: true,
            hospitalId,
            patientId: patient?.id
          });
          return;
        } catch (imgErr) {
          console.warn('[WhatsApp Image Analysis Warning]', imgErr.message);
        }
      }
    }

    if (!messageText || !messageText.trim()) return;
    const cleanText = messageText.trim();

    // Persist inbound message in SQLite + memory
    await this.recordMessage({
      hospitalId,
      patientId: patient?.id,
      senderPhone,
      direction: 'inbound',
      messageType: isAudioMessage ? 'audio' : 'text',
      messageText: isAudioMessage ? `[Voice Note] ${cleanText}` : cleanText,
      waMessageId: msg.key?.id
    });

    // Handle STOP / START Opt-Out Commands First
    const optOutResult = await this.handleOptOutCommand(hospitalId, cleanPhone, cleanText);
    if (optOutResult.handled) {
      if (optOutResult.replyText) {
        await this.sendText(targetJid, optOutResult.replyText, {
          isAutoReply: true,
          hospitalId,
          patientId: patient?.id
        });
      }
      return;
    }

    // Process via ConversationManager (booking, symptoms, FAQs, AI fallback, handoff)
    try {
      const ConversationManager = require('./ConversationManager');
      const replyText = await ConversationManager.processIncomingMessage(hospitalId, cleanPhone, cleanText);

      if (replyText) {
        await this.sendText(targetJid, replyText, {
          isAutoReply: true,
          hospitalId,
          patientId: patient?.id,
          isAudioMessage
        });
      }

      // Optional async push to external n8n workflow (non-blocking)
      this.notifyN8nInbound({
        hospitalId,
        phone: senderPhone,
        message: cleanText,
        replyText: replyText || '',
        waMessageId: msg.key?.id
      }).catch(() => {});
    } catch (err) {
      console.error('[Baileys Message Processing Error]', err.message);
      await this.sendText(
        targetJid,
        'Namaste ji! Vardan Hospital Assistant me technical samasya aayi. Kripya *1* dabakar appointment book karein ya +91 83181 41915 par call karein.',
        { isAutoReply: true, hospitalId, patientId: patient?.id }
      ).catch(() => {});
      try {
        const AlertService = require('./AlertService');
        AlertService.notifyProblem({
          module: 'WhatsApp Bot',
          location: 'WhatsAppService.js -> handleSingleInboundMessage',
          severity: 'ERROR',
          error: err,
          details: { sender: senderPhone },
          hospitalId,
          allowQueue: true
        }).catch(() => {});
      } catch (e) {}
    }
  }

  async handleAdminSelfCommand(hospitalId, cmdText) {
    if (cmdText.startsWith('#quota')) {
      const q = await this.getDailyQuotaStatus(hospitalId);
      return `📊 *Vardan WA Anti-Ban Quota (${q.date})*\n\n• Sent Today: ${q.sentCount}/${q.dailyCap}\n• Broadcasts: ${q.broadcastCount}\n• Reminders: ${q.reminderCount}\n• Remaining: ${q.remaining}\n• IST Business Hours (${q.businessHours.start}:00-${q.businessHours.end}:00): ${q.withinBusinessHours ? 'OPEN' : 'PAUSED'}`;
    }
    if (cmdText.startsWith('#status')) {
      const q = await this.getDailyQuotaStatus(hospitalId);
      const pendingHandoffs = mockDb.human_handoffs.filter((h) => h.hospital_id === hospitalId && h.status !== 'resolved').length;
      return `🏥 *Vardan Hospital Bot Status*\n\n• WhatsApp: ${this.sessionStatus} (${this.connectedPhone || 'N/A'})\n• Patients Tracked: ${mockDb.patients.length}\n• Appointments: ${mockDb.appointments.length}\n• Pending Human Handoffs: ${pendingHandoffs}\n• Daily WA Quota: ${q.sentCount}/${q.dailyCap}`;
    }
    return `🤖 *Vardan Hospital Self-Chat Commands*\n\n• *#status* — Live system & handoff stats\n• *#quota* — Daily anti-ban WhatsApp cap\n• *#help* — Show command list`;
  }

  async handleOptOutCommand(hospitalId, phone, rawText = '') {
    const cleanText = String(rawText || '').trim();
    if (/^(stop|unsubscribe|band karo|cancel updates|opt out|optout)$/i.test(cleanText)) {
      await PatientService.setConsentStatus(hospitalId, phone, 'opted_out');
      return {
        handled: true,
        action: 'opted_out',
        replyText:
          'Aapko Vardan Hospital ke promotional aur reminder WhatsApp updates se hata diya gaya hai. Dubara chalu karne ke liye START likhein. Apna emergency appointment/help chalu rahega.'
      };
    }

    if (/^(start|subscribe|chalu karo)$/i.test(cleanText)) {
      const currentlyOptedOut = await PatientService.isOptedOut(hospitalId, phone);
      if (currentlyOptedOut) {
        await PatientService.setConsentStatus(hospitalId, phone, 'opted_in');
        return {
          handled: true,
          action: 'opted_in',
          replyText:
            '✅ Aapke Vardan Hospital WhatsApp updates dubara chalu kar diye gaye hain. Welcome back!'
        };
      }
    }

    return { handled: false };
  }

  async notifyN8nInbound(payload) {
    const n8nUrl = process.env.N8N_WEBHOOK_URL;
    if (!n8nUrl) return false;
    try {
      await axios.post(n8nUrl, payload, {
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.N8N_WEBHOOK_SECRET ? { 'x-webhook-secret': process.env.N8N_WEBHOOK_SECRET } : {})
        },
        timeout: 4000
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * Persist chat message to SQLite messages table & memory store
   */
  async recordMessage({
    hospitalId = 'hosp_techhanu_001',
    patientId = null,
    senderPhone = '',
    recipientPhone = null,
    direction = 'outbound',
    messageType = 'text',
    messageText = '',
    waMessageId = null,
    status = null
  }) {
    const nowIso = new Date().toISOString();
    const id = 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const resolvedStatus = status || (direction === 'inbound' ? 'received' : 'sent');
    const cleanPhone = senderPhone || recipientPhone || '';

    try {
      await run(
        `INSERT INTO messages (id, hospital_id, patient_id, wa_message_id, sender_phone, recipient_phone, direction, message_type, message_text, content, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          hospitalId,
          patientId,
          waMessageId,
          cleanPhone,
          recipientPhone || cleanPhone,
          direction,
          messageType,
          messageText,
          messageText,
          resolvedStatus,
          nowIso
        ]
      );
      syncMemoryCache('messages');
    } catch (err) {
      console.warn('[WhatsAppService.recordMessage SQLite Warning]', err.message);
      mockDb.messages.unshift({
        id,
        hospital_id: hospitalId,
        patient_id: patientId,
        wa_message_id: waMessageId,
        sender_phone: cleanPhone,
        recipient_phone: recipientPhone || cleanPhone,
        direction,
        message_type: messageType,
        message_text: messageText,
        content: messageText,
        status: resolvedStatus,
        created_at: nowIso,
        timestamp: nowIso
      });
    }

    return {
      id,
      hospital_id: hospitalId,
      patient_id: patientId,
      sender_phone: cleanPhone,
      direction,
      message_text: messageText,
      content: messageText,
      status: resolvedStatus,
      created_at: nowIso,
      timestamp: nowIso
    };
  }

  async listMessages(hospitalId, { phone = '', limit = 200 } = {}) {
    const cleanFilter = String(phone || '').replace(/[^\d]/g, '').slice(-10);
    let rows = [];
    try {
      if (cleanFilter) {
        rows = await all(
          `SELECT * FROM messages WHERE hospital_id = ? AND (sender_phone LIKE ? OR recipient_phone LIKE ?) ORDER BY created_at ASC LIMIT ?`,
          [hospitalId, `%${cleanFilter}%`, `%${cleanFilter}%`, Number(limit)]
        );
      } else {
        rows = await all(
          `SELECT * FROM messages WHERE hospital_id = ? ORDER BY created_at DESC LIMIT ?`,
          [hospitalId, Number(limit)]
        );
      }
    } catch (e) {
      console.warn('[WhatsAppService.listMessages SQLite Warning]', e.message);
    }

    if (!rows || rows.length === 0) {
      rows = mockDb.messages.filter((m) => m.hospital_id === hospitalId);
      if (cleanFilter) {
        rows = rows.filter(
          (m) =>
            String(m.sender_phone || '').includes(cleanFilter) ||
            String(m.recipient_phone || '').includes(cleanFilter)
        );
      }
    }

    return rows.map((m) => ({
      ...m,
      content: m.content || m.message_text || '',
      message_text: m.message_text || m.content || '',
      timestamp: m.timestamp || m.created_at
    }));
  }

  /**
   * Daily Anti-Ban Quota & IST Business Hours Controls
   */
  getBusinessHoursConfig() {
    const start = Number(process.env.WA_BUSINESS_HOUR_START ?? 9);
    const end = Number(process.env.WA_BUSINESS_HOUR_END ?? 20);
    return { start, end };
  }

  isWithinBusinessHours() {
    const { hour } = HospitalInfoService.getKolkataCurrentTimeInfo();
    const { start, end } = this.getBusinessHoursConfig();
    return hour >= start && hour < end;
  }

  async getDailyQuotaStatus(hospitalId = 'hosp_techhanu_001', dailyCapOverride = null) {
    const dateStr = HospitalInfoService.getKolkataCurrentDateInfo().dateStr;
    const dailyCap = Number(dailyCapOverride ?? process.env.DAILY_WA_CAP ?? 150);
    const { hour } = HospitalInfoService.getKolkataCurrentTimeInfo();
    const businessHours = this.getBusinessHoursConfig();

    let row = null;
    try {
      row = await get(
        `SELECT * FROM wa_daily_usage WHERE usage_date = ? AND hospital_id = ?`,
        [dateStr, hospitalId]
      );
    } catch (e) {}

    const sentCount = Number(row?.sent_count || 0);
    const broadcastCount = Number(row?.broadcast_count || 0);
    const reminderCount = Number(row?.reminder_count || 0);

    return {
      date: dateStr,
      hospital_id: hospitalId,
      dailyCap,
      sentCount,
      broadcastCount,
      reminderCount,
      remaining: Math.max(0, dailyCap - sentCount),
      withinBusinessHours: hour >= businessHours.start && hour < businessHours.end,
      currentHourIST: hour,
      businessHours
    };
  }

  async consumeDailyQuota(hospitalId = 'hosp_techhanu_001', kind = 'broadcast', dailyCapOverride = null) {
    const status = await this.getDailyQuotaStatus(hospitalId, dailyCapOverride);
    if (status.sentCount >= status.dailyCap) {
      return { allowed: false, ...status };
    }

    const incBroadcast = kind === 'broadcast' ? 1 : 0;
    const incReminder = kind === 'reminder' ? 1 : 0;
    const nextSent = status.sentCount + 1;
    const nextBroadcast = status.broadcastCount + incBroadcast;
    const nextReminder = status.reminderCount + incReminder;

    try {
      await run(
        `INSERT INTO wa_daily_usage (usage_date, hospital_id, sent_count, broadcast_count, reminder_count, updated_at)
         VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(usage_date, hospital_id) DO UPDATE SET
           sent_count = sent_count + 1,
           broadcast_count = broadcast_count + ?,
           reminder_count = reminder_count + ?,
           updated_at = CURRENT_TIMESTAMP`,
        [status.date, hospitalId, nextSent, nextBroadcast, nextReminder, incBroadcast, incReminder]
      );
      syncMemoryCache('wa_daily_usage');
    } catch (e) {
      console.warn('[WhatsApp Quota Update Warning]', e.message);
    }

    return {
      allowed: true,
      date: status.date,
      dailyCap: status.dailyCap,
      sentCount: nextSent,
      broadcastCount: nextBroadcast,
      reminderCount: nextReminder,
      remaining: Math.max(0, status.dailyCap - nextSent)
    };
  }

  /**
   * Queue Outbound Message persistently for automatic retry on reconnect
   */
  async queueOutboundMessage({
    hospitalId = 'hosp_techhanu_001',
    recipientPhone,
    messageText,
    messageType = 'text',
    mediaUrl = null,
    source = 'system',
    lastError = null
  }) {
    const id = 'waq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const norm = normalizePhoneNumber(recipientPhone);
    const cleanPhone = norm.valid ? norm.normalized : String(recipientPhone || '').replace(/[^\d]/g, '');

    try {
      await run(
        `INSERT INTO wa_outbound_queue (id, hospital_id, recipient_phone, message_text, message_type, media_url, source, status, attempts, max_attempts, last_error, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, 3, ?, CURRENT_TIMESTAMP)`,
        [id, hospitalId, cleanPhone, messageText, messageType, mediaUrl, source, lastError]
      );
      syncMemoryCache('wa_outbound_queue');
    } catch (e) {
      mockDb.wa_outbound_queue.push({
        id,
        hospital_id: hospitalId,
        recipient_phone: cleanPhone,
        message_text: messageText,
        message_type: messageType,
        media_url: mediaUrl,
        source,
        status: 'pending',
        attempts: 0,
        last_error: lastError,
        created_at: new Date().toISOString()
      });
    }

    return id;
  }

  async flushOutboundQueue(hospitalId = 'hosp_techhanu_001') {
    if (!this.sock || this.sessionStatus !== 'CONNECTED') {
      return { flushed: 0, remaining: 0, reason: 'not_connected' };
    }

    let pending = [];
    try {
      pending = await all(
        `SELECT * FROM wa_outbound_queue WHERE hospital_id = ? AND status = 'pending' AND attempts < max_attempts ORDER BY created_at ASC LIMIT 50`,
        [hospitalId]
      );
    } catch (e) {}

    let flushed = 0;
    for (const item of pending) {
      if (!this.sock || this.sessionStatus !== 'CONNECTED') break;
      const isQuotaTracked = item.source === 'broadcast' || item.source === 'reminder';
      const res = await this.sendText(item.recipient_phone, item.message_text, {
        hospitalId,
        isBroadcast: item.source === 'broadcast',
        isReminder: item.source === 'reminder',
        respectOptOut: isQuotaTracked,
        queueIfDisconnected: false
      });

      if (res.success) {
        await run(
          `UPDATE wa_outbound_queue SET status = 'sent', sent_at = ?, attempts = attempts + 1 WHERE id = ?`,
          [new Date().toISOString(), item.id]
        ).catch(() => {});
        flushed++;
      } else if (res.status === 'opted_out') {
        await run(
          `UPDATE wa_outbound_queue SET status = 'cancelled', last_error = 'Patient opted out' WHERE id = ?`,
          [item.id]
        ).catch(() => {});
      } else if (res.status === 'quota_exceeded') {
        break;
      } else {
        await run(
          `UPDATE wa_outbound_queue SET attempts = attempts + 1, status = CASE WHEN attempts + 1 >= max_attempts THEN 'failed' ELSE 'pending' END, last_error = ? WHERE id = ?`,
          [res.error || 'Send failed', item.id]
        ).catch(() => {});
      }

      await new Promise((r) => setTimeout(r, 2000));
    }

    syncMemoryCache('wa_outbound_queue');
    return { flushed, checked: pending.length };
  }

  /**
   * Get Live Session & QR Status
   */
  async getSessionStatus() {
    const isSocketLoggedIn = Boolean(this.sock?.user?.id);

    if (isSocketLoggedIn) {
      const userJid = this.sock.user.id;
      const phoneOnly = userJid.split(':')[0].split('@')[0];
      this.sessionStatus = 'CONNECTED';
      this.connectedPhone = phoneOnly ? '+' + phoneOnly : null;
      this.connectedUser = this.sock.user.name || 'Vardan Hospital WhatsApp Official';
    } else if (this.sessionStatus === 'CONNECTED') {
      let hasSavedCreds = fs.existsSync(path.join(this.authPath, 'creds.json'));
      if (!hasSavedCreds) {
        try {
          const row = await get(`SELECT key FROM whatsapp_auth WHERE key = 'creds'`);
          hasSavedCreds = Boolean(row);
        } catch (e) {}
      }
      if (!hasSavedCreds) {
        this.sessionStatus = this.qrCodeData ? 'WAITING_FOR_SCAN' : 'DISCONNECTED';
        this.connectedPhone = null;
        this.connectedUser = null;
      }
    }

    const quota = await this.getDailyQuotaStatus('hosp_techhanu_001');

    return {
      success: true,
      data: {
        status: this.sessionStatus,
        connectedPhone: this.connectedPhone,
        sessionName: this.connectedUser,
        deviceModel: 'WhatsApp Business Official Sync',
        batteryLevel: '95%',
        isCharging: true,
        connectedAt: this.connectedAt,
        qrCodeData: this.qrCodeData,
        pairingCode: this.pairingCode,
        pairingPhone: this.pairingPhone,
        dailyQuota: quota
      }
    };
  }

  async connectSession(phone = null) {
    if (phone && String(phone).trim()) {
      return await this.generatePairingCode(phone);
    }
    return await this.generateQRCode(false);
  }

  /**
   * Get or Force Regenerate Real WhatsApp QR Code
   */
  async generateQRCode(forceRefresh = false) {
    if (this.sessionStatus === 'CONNECTED' && this.sock?.user?.id) {
      return {
        success: true,
        status: 'CONNECTED',
        connectedPhone: this.connectedPhone,
        message: 'Already connected to WhatsApp'
      };
    }

    if (this.qrCodeData && !forceRefresh) {
      return {
        success: true,
        status: 'WAITING_FOR_SCAN',
        qrCodeData: this.qrCodeData,
        expiresInSeconds: 30
      };
    }

    if (forceRefresh) {
      this.qrCodeData = null;
      this.pairingCode = null;
      this.sessionStatus = 'CONNECTING';
      await this.initBaileys();
    } else if (!this.sock) {
      await this.initBaileys();
    }

    let attempts = 0;
    while (!this.qrCodeData && attempts < 40) {
      await new Promise((r) => setTimeout(r, 200));
      attempts++;
    }

    return {
      success: true,
      status: this.sessionStatus,
      qrCodeData: this.qrCodeData,
      expiresInSeconds: 30
    };
  }

  /**
   * Request Real 8-Digit Pairing Code from WhatsApp Servers
   */
  async generatePairingCode(phoneNumber) {
    if (!phoneNumber) {
      throw new Error('Phone number is required');
    }

    const cleanPhone = String(phoneNumber).replace(/[^\d]/g, '');
    if (cleanPhone.length < 10) {
      throw new Error('Invalid phone number length. Please include country code, e.g. +91 94511 83429');
    }

    console.log(`[Baileys Engine] Requesting Real WhatsApp Pairing Code for: ${cleanPhone}`);

    if (!this.sock) {
      await this.initBaileys();
    }

    let attempts = 0;
    while (!this.sock?.ws?.isOpen && attempts < 15) {
      await new Promise((r) => setTimeout(r, 200));
      attempts++;
    }

    let code = null;
    try {
      code = await this.sock.requestPairingCode(cleanPhone);
    } catch (e) {
      console.warn('[Baileys pairing code first attempt]:', e.message);
      await new Promise((r) => setTimeout(r, 1500));
      code = await this.sock.requestPairingCode(cleanPhone);
    }

    const formattedCode = code && code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;

    this.sessionStatus = 'PAIRING';
    this.pairingCode = formattedCode;
    this.pairingPhone = '+' + cleanPhone;

    return {
      success: true,
      status: 'PAIRING',
      phoneNumber: '+' + cleanPhone,
      pairingCode: formattedCode,
      expiresInSeconds: 120
    };
  }

  /**
   * Verify whether a number exists on WhatsApp when connected
   */
  async verifyWhatsAppNumber(phone) {
    const norm = normalizePhoneNumber(phone);
    const cleanPhone = norm.valid ? norm.normalized : String(phone || '').replace(/[^\d]/g, '');
    if (!cleanPhone || cleanPhone.length < 10) {
      return { valid: false, reason: 'Invalid phone length' };
    }
    if (!this.sock || this.sessionStatus !== 'CONNECTED' || typeof this.sock.onWhatsApp !== 'function') {
      return { valid: true, skippedCheck: true, phone: cleanPhone };
    }
    try {
      const [check] = await this.sock.onWhatsApp(cleanPhone);
      if (check && check.exists) {
        return { valid: true, jid: check.jid, phone: cleanPhone };
      }
      return { valid: false, reason: 'Number is not registered on WhatsApp', phone: cleanPhone };
    } catch (e) {
      return { valid: true, skippedCheck: true, phone: cleanPhone };
    }
  }

  /**
   * Send Real WhatsApp Text Message (with typing indicator, opt-out guard, daily quota, & persistent queue)
   */
  async sendText(recipient, text, options = {}) {
    const hospitalId = options.hospitalId || 'hosp_techhanu_001';
    try {
      let jid = String(recipient || '').trim().replace(/^\+/, '');
      let cleanPhone = jid.split('@')[0].split(':')[0].replace(/[^\d]/g, '');

      if (!jid.includes('@')) {
        const norm = normalizePhoneNumber(jid);
        cleanPhone = norm.valid ? norm.normalized : cleanPhone;
        jid = `${cleanPhone}@s.whatsapp.net`;
      } else {
        const norm = normalizePhoneNumber(cleanPhone);
        if (norm.valid) cleanPhone = norm.normalized;
      }

      if (options.respectOptOut) {
        const optedOut = await PatientService.isOptedOut(hospitalId, cleanPhone);
        if (optedOut) {
          return { success: false, status: 'opted_out', error: 'Patient opted out (STOP)' };
        }
      }

      if (options.isBroadcast || options.isReminder || options.enforceDailyCap) {
        const quotaBefore = await this.getDailyQuotaStatus(hospitalId, options.dailyCap);
        if (quotaBefore.remaining <= 0) {
          return {
            success: false,
            status: 'quota_exceeded',
            error: `Daily WhatsApp cap (${quotaBefore.dailyCap}) reached`
          };
        }
      }

      if (this.sock && this.sessionStatus === 'CONNECTED') {
        if (!options.skipPresence) {
          try {
            await Promise.race([
              (async () => {
                await this.sock.presenceSubscribe(jid);
                await this.sock.sendPresenceUpdate('composing', jid);
                await new Promise((r) => setTimeout(r, Math.min(450, Number(options.typingMs ?? 300))));
                await this.sock.sendPresenceUpdate('paused', jid);
              })(),
              new Promise((resolve) => setTimeout(resolve, 1200))
            ]);
          } catch (presErr) {}
        }

        const result = await this.sock.sendMessage(jid, { text });
        const messageId = result?.key?.id || 'msg_' + Date.now();
        this.trackSentMessageId(messageId);

        if (options.isBroadcast || options.isReminder || options.trackQuota) {
          await this.consumeDailyQuota(hospitalId, options.isReminder ? 'reminder' : 'broadcast', options.dailyCap);
        }

        if (options.persist !== false) {
          await this.recordMessage({
            hospitalId,
            patientId: options.patientId || null,
            senderPhone: '+' + cleanPhone,
            recipientPhone: '+' + cleanPhone,
            direction: 'outbound',
            messageText: text,
            waMessageId: messageId,
            status: 'sent'
          });
        }

        // Optional Hindi Voice Note Summary for low-literacy patients
        const hospSettings = mockDb.hospitals.find((h) => h.id === hospitalId)?.settings || {};
        const shouldSendVoice = Boolean(options.withVoiceNote || (options.isAutoReply && hospSettings.voice_reply_enabled));
        if (shouldSendVoice && !options.isAudioMessage) {
          try {
            const TTSService = require('./TTSService');
            const tts = await TTSService.synthesizeHindiMp3(text);
            if (tts.success && tts.buffer) {
              await this.sendAudio(jid, tts.buffer, {
                hospitalId,
                patientId: options.patientId || null,
                mimeType: tts.mimeType,
                ptt: Boolean(tts.isOggOpus),
                seconds: tts.seconds,
                waveform: tts.waveform,
                summaryText: tts.summaryText,
                persist: false
              });
            }
          } catch (ttsErr) {}
        }

        return { success: true, messageId, status: 'sent' };
      } else {
        let queueId = null;
        if (options.queueIfDisconnected !== false) {
          queueId = await this.queueOutboundMessage({
            hospitalId,
            recipientPhone: cleanPhone,
            messageText: text,
            source: options.isBroadcast ? 'broadcast' : options.isReminder ? 'reminder' : 'system',
            lastError: `Socket status: ${this.sessionStatus}`
          });
        }
        return {
          success: false,
          queued: Boolean(queueId),
          status: 'queued',
          messageId: queueId || 'msg_q_' + Date.now()
        };
      }
    } catch (err) {
      console.error('[Baileys Send Error]', err.message);
      let queuedId = null;
      const errLower = String(err.message || '').toLowerCase();
      const isConnError = errLower.includes('closed') || errLower.includes('timed out') || errLower.includes('not open') || errLower.includes('stream');
      if (isConnError && options.queueIfDisconnected !== false) {
        const cleanDigitsOnly = String(recipient || '').split('@')[0].split(':')[0].replace(/[^\d]/g, '');
        queuedId = await this.queueOutboundMessage({
          hospitalId,
          recipientPhone: cleanDigitsOnly,
          messageText: text,
          source: options.isBroadcast ? 'broadcast' : options.isReminder ? 'reminder' : 'system',
          lastError: err.message
        }).catch(() => null);
        if (!this.manualDisconnect && process.env.NODE_ENV !== 'test' && !this.reconnectTimer && !this.isInitializing) {
          this.sessionStatus = 'RECONNECTING';
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.initBaileys();
          }, 2000);
          if (typeof this.reconnectTimer.unref === 'function') this.reconnectTimer.unref();
        }
      }
      try {
        const AlertService = require('./AlertService');
        if (!AlertService.isRecipientAlertPhone(recipient)) {
          AlertService.notifyProblem({
            module: 'WhatsApp Sender',
            location: 'WhatsAppService.js -> sendText',
            severity: 'ERROR',
            error: err,
            details: { recipient: String(recipient || '').slice(-10) },
            hospitalId,
            allowQueue: false
          }).catch(() => {});
        }
      } catch (e) {}
      return { success: false, queued: Boolean(queuedId), status: queuedId ? 'queued' : 'failed', error: err.message };
    }
  }

  /**
   * Send WhatsApp Voice Note (auto-selects PTT only when genuine OGG Opus, else playable audio card)
   */
  async sendAudio(recipient, audioBuffer, options = {}) {
    const hospitalId = options.hospitalId || 'hosp_techhanu_001';
    if (!audioBuffer || !Buffer.isBuffer(audioBuffer)) {
      return { success: false, status: 'invalid_audio', error: 'Audio buffer is required' };
    }
    try {
      const { jid, cleanPhone } = this.resolveRecipient(recipient);
      const isOggMagic = audioBuffer.length >= 4 && audioBuffer.subarray(0, 4).toString('ascii') === 'OggS';
      const resolvedMime = isOggMagic ? 'audio/ogg; codecs=opus' : (options.mimeType || 'audio/mpeg');
      // Critical WhatsApp PTT requirement: ptt:true MUST be OGG/Opus; sending MP3 with ptt:true fails/freezes on mobile!
      const usePtt = isOggMagic ? (options.ptt !== false) : false;

      if (this.sock && this.sessionStatus === 'CONNECTED') {
        const audioMsgPayload = {
          audio: audioBuffer,
          mimetype: resolvedMime,
          ptt: usePtt,
          ...(options.seconds ? { seconds: Number(options.seconds) } : {}),
          ...(usePtt && options.waveform ? { waveform: options.waveform } : {})
        };
        const result = await this.sock.sendMessage(jid, audioMsgPayload);
        const messageId = result?.key?.id || 'aud_' + Date.now();
        this.trackSentMessageId(messageId);

        if (options.persist !== false) {
          await this.recordMessage({
            hospitalId,
            patientId: options.patientId || null,
            senderPhone: '+' + cleanPhone,
            recipientPhone: '+' + cleanPhone,
            direction: 'outbound',
            messageType: 'audio',
            messageText: `[Hindi Voice Note] ${options.summaryText || 'Audio summary sent'}`,
            waMessageId: messageId,
            status: 'sent'
          });
        }
        return { success: true, messageId, status: 'sent', ptt: usePtt, mimeType: resolvedMime };
      }

      return { success: false, status: 'disconnected', error: 'WhatsApp not connected for audio note' };
    } catch (err) {
      console.warn('[WhatsAppService.sendAudio Warning]', err.message);
      return { success: false, status: 'failed', error: err.message };
    }
  }

  /**
   * Anti-Ban Bulk Broadcast Sender with jitter, batch pauses, personalization, opt-out guard, and daily cap
   */
  async sendBulkMessage(recipients = [], messageTemplate = '', optionsOrBatchSize = {}, legacyBatchPauseMs, legacyProgressCb) {
    const opts =
      typeof optionsOrBatchSize === 'number'
        ? {
            batchSize: optionsOrBatchSize,
            batchPauseMs: legacyBatchPauseMs ?? Number(process.env.WA_BATCH_PAUSE_MS || 180000),
            onProgress: legacyProgressCb
          }
        : optionsOrBatchSize || {};

    const hospitalId = opts.hospitalId || 'hosp_techhanu_001';
    const minDelayMs = Number(opts.minDelayMs ?? process.env.WA_MIN_DELAY_MS ?? 20000);
    const maxDelayMs = Number(opts.maxDelayMs ?? process.env.WA_MAX_DELAY_MS ?? 45000);
    const batchSize = Math.max(1, Number(opts.batchSize ?? process.env.WA_BATCH_SIZE ?? 10));
    const batchPauseMs = Number(opts.batchPauseMs ?? process.env.WA_BATCH_PAUSE_MS ?? 180000);
    const bypassBusinessHours = Boolean(opts.bypassBusinessHours);
    const includeOptOutFooter = opts.includeOptOutFooter !== false;
    const dailyCapOverride = opts.dailyCap;

    let sentCount = 0;
    let failedCount = 0;
    let skippedOptOutCount = 0;
    let invalidNumberCount = 0;
    let deferredCount = 0;
    let stopReason = null;
    const results = [];

    for (let i = 0; i < recipients.length; i++) {
      if (typeof opts.shouldStop === 'function' && (await opts.shouldStop())) {
        deferredCount += recipients.length - i;
        stopReason = 'paused_or_cancelled';
        break;
      }

      if (!bypassBusinessHours && !this.isWithinBusinessHours()) {
        deferredCount += recipients.length - i;
        stopReason = 'outside_business_hours';
        break;
      }

      const rawItem = recipients[i];
      const recObj = typeof rawItem === 'string' ? { phone: rawItem, name: 'Patient' } : rawItem;
      const norm = normalizePhoneNumber(recObj.phone);
      const cleanPhone = norm.valid ? norm.normalized : String(recObj.phone || '').replace(/[^\d]/g, '');

      // Skip opted-out patients strictly
      const optedOut = recObj.consent_status === 'opted_out' || (await PatientService.isOptedOut(hospitalId, cleanPhone));
      if (optedOut) {
        skippedOptOutCount++;
        const r = { ...recObj, phone: cleanPhone, status: 'opted_out', reason: 'Patient opted out' };
        results.push(r);
        if (opts.onRecipientResult) await opts.onRecipientResult(r);
        continue;
      }

      // Enforce shared DAILY_WA_CAP
      const quotaStatus = await this.getDailyQuotaStatus(hospitalId, dailyCapOverride);
      if (quotaStatus.remaining <= 0) {
        deferredCount += recipients.length - i;
        stopReason = 'daily_cap_reached';
        break;
      }

      // Validate WhatsApp registration when live socket connected (skipped cleanly if custom senderFn mock injected)
      if (!opts.senderFn && this.sock && this.sessionStatus === 'CONNECTED') {
        const waCheck = await this.verifyWhatsAppNumber(cleanPhone);
        if (!waCheck.valid) {
          invalidNumberCount++;
          failedCount++;
          const r = { ...recObj, phone: cleanPhone, status: 'invalid_number', reason: waCheck.reason };
          results.push(r);
          if (opts.onRecipientResult) await opts.onRecipientResult(r);
          continue;
        }
      }

      // Personalize template ({{name}}, {{phone}}, {{hospital}})
      let personalizedMsg = String(messageTemplate || '')
        .replace(/\{\{\s*name\s*\}\}/gi, recObj.name || 'Patient')
        .replace(/\{\{\s*phone\s*\}\}/gi, '+' + cleanPhone)
        .replace(/\{\{\s*hospital\s*\}\}/gi, 'Vardan Hospital Bahraich');

      if (includeOptOutFooter && !/\bSTOP\b/i.test(personalizedMsg)) {
        personalizedMsg += OPT_OUT_FOOTER;
      }

      let sendRes;
      if (typeof opts.senderFn === 'function') {
        sendRes = await opts.senderFn(cleanPhone, personalizedMsg, recObj);
        if (sendRes?.success) {
          await this.consumeDailyQuota(hospitalId, 'broadcast', dailyCapOverride);
        }
      } else {
        sendRes = await this.sendText(cleanPhone, personalizedMsg, {
          hospitalId,
          patientId: recObj.patientId || null,
          isBroadcast: true,
          respectOptOut: true,
          dailyCap: dailyCapOverride,
          queueIfDisconnected: opts.queueIfDisconnected !== false
        });
      }

      if (sendRes?.status === 'quota_exceeded') {
        deferredCount += recipients.length - i;
        stopReason = 'daily_cap_reached';
        break;
      }

      if (sendRes?.success) {
        sentCount++;
        const r = { ...recObj, phone: cleanPhone, status: 'sent', messageId: sendRes.messageId };
        results.push(r);
        if (opts.onRecipientResult) await opts.onRecipientResult(r);
      } else if (sendRes?.status === 'queued') {
        deferredCount++;
        const r = { ...recObj, phone: cleanPhone, status: 'deferred', reason: 'WhatsApp offline - queued' };
        results.push(r);
        if (opts.onRecipientResult) await opts.onRecipientResult(r);
      } else {
        failedCount++;
        const r = { ...recObj, phone: cleanPhone, status: 'failed', reason: sendRes?.error || 'Send failed' };
        results.push(r);
        if (opts.onRecipientResult) await opts.onRecipientResult(r);
      }

      if (opts.onProgress) {
        await opts.onProgress({ sentCount, failedCount, skippedOptOutCount, deferredCount, invalidNumberCount, processedCount: i + 1, total: recipients.length });
      }

      // Anti-ban human-like pacing between messages
      if (i < recipients.length - 1) {
        if (sentCount > 0 && sentCount % batchSize === 0 && batchPauseMs > 0) {
          await new Promise((r) => setTimeout(r, batchPauseMs));
        } else if (maxDelayMs > 0) {
          const low = Math.min(minDelayMs, maxDelayMs);
          const high = Math.max(minDelayMs, maxDelayMs);
          const delay = Math.floor(Math.random() * (high - low + 1)) + low;
          if (delay > 0) {
            await new Promise((r) => setTimeout(r, delay));
          }
        }
      }
    }

    return {
      success: true,
      sentCount,
      failedCount,
      skippedOptOutCount,
      invalidNumberCount,
      deferredCount,
      stopReason,
      results
    };
  }

  /**
   * Resolve normalized JID & digits for outbound WhatsApp delivery
   */
  resolveRecipient(recipient) {
    let jid = String(recipient || '').trim().replace(/^\+/, '');
    let cleanPhone = jid.split('@')[0].split(':')[0].replace(/[^\d]/g, '');
    if (!jid.includes('@')) {
      const norm = normalizePhoneNumber(jid);
      cleanPhone = norm.valid ? norm.normalized : cleanPhone;
      jid = `${cleanPhone}@s.whatsapp.net`;
    } else {
      const norm = normalizePhoneNumber(cleanPhone);
      if (norm.valid) cleanPhone = norm.normalized;
    }
    return { jid, cleanPhone };
  }

  /**
   * Send Image Buffer or URL directly on WhatsApp
   */
  async sendImageMessage(phone, imageBuffer, caption = '', options = {}) {
    const hospitalId = options.hospitalId || 'hosp_techhanu_001';
    try {
      const { jid, cleanPhone } = this.resolveRecipient(phone);
      if (!cleanPhone || cleanPhone.length < 10) {
        return { success: false, status: 'invalid_phone', error: 'Invalid recipient phone number' };
      }

      if (options.respectOptOut) {
        const optedOut = await PatientService.isOptedOut(hospitalId, cleanPhone);
        if (optedOut) {
          return { success: false, status: 'opted_out', error: 'Patient opted out (STOP)' };
        }
      }

      const imagePayload = Buffer.isBuffer(imageBuffer)
        ? { image: imageBuffer, mimetype: options.mimeType || 'image/png', caption }
        : { image: { url: String(imageBuffer) }, caption };

      if (this.sock && this.sessionStatus === 'CONNECTED') {
        const result = await this.sock.sendMessage(jid, imagePayload);
        const messageId = result?.key?.id || 'img_' + Date.now();
        this.trackSentMessageId(messageId);
        if (options.persist !== false) {
          await this.recordMessage({
            hospitalId,
            patientId: options.patientId || null,
            senderPhone: '+' + cleanPhone,
            recipientPhone: '+' + cleanPhone,
            direction: 'outbound',
            messageType: 'image',
            messageText: caption || '[Image Sent]',
            waMessageId: messageId,
            status: 'sent'
          });
        }
        return { success: true, messageId, status: 'sent' };
      }

      let queueId = null;
      if (options.queueIfDisconnected !== false) {
        queueId = await this.queueOutboundMessage({
          hospitalId,
          recipientPhone: cleanPhone,
          messageText: caption || '[Token Slip Image queued while WhatsApp offline]',
          messageType: 'image',
          mediaUrl: options.mediaUrl || null,
          source: options.source || 'system',
          lastError: `Socket status: ${this.sessionStatus}`
        });
      }
      return { success: false, queued: Boolean(queueId), status: 'queued', messageId: queueId || 'img_q_' + Date.now() };
    } catch (err) {
      console.warn('[WhatsAppService.sendImageMessage Warning]', err.message);
      return { success: false, status: 'failed', error: err.message };
    }
  }

  /**
   * Send Document (PDF / Report) Buffer or URL on WhatsApp
   */
  async sendDocumentMessage(phone, fileBuffer, fileName = 'Report.pdf', mimeType = 'application/pdf', caption = '', options = {}) {
    const hospitalId = options.hospitalId || 'hosp_techhanu_001';
    try {
      const { jid, cleanPhone } = this.resolveRecipient(phone);
      if (!cleanPhone || cleanPhone.length < 10) {
        return { success: false, status: 'invalid_phone', error: 'Invalid recipient phone number' };
      }

      if (options.respectOptOut) {
        const optedOut = await PatientService.isOptedOut(hospitalId, cleanPhone);
        if (optedOut) {
          return { success: false, status: 'opted_out', error: 'Patient opted out (STOP)' };
        }
      }

      const docPayload = Buffer.isBuffer(fileBuffer)
        ? { document: fileBuffer, fileName: fileName || 'Report.pdf', mimetype: mimeType || 'application/pdf', caption }
        : { document: { url: String(fileBuffer) }, fileName: fileName || 'Report.pdf', mimetype: mimeType || 'application/pdf', caption };

      if (this.sock && this.sessionStatus === 'CONNECTED') {
        const result = await this.sock.sendMessage(jid, docPayload);
        const messageId = result?.key?.id || 'doc_' + Date.now();
        this.trackSentMessageId(messageId);
        if (options.persist !== false) {
          await this.recordMessage({
            hospitalId,
            patientId: options.patientId || null,
            senderPhone: '+' + cleanPhone,
            recipientPhone: '+' + cleanPhone,
            direction: 'outbound',
            messageType: 'document',
            messageText: caption ? `[${fileName}] ${caption}` : `[Document: ${fileName}]`,
            waMessageId: messageId,
            status: 'sent'
          });
        }
        return { success: true, messageId, status: 'sent' };
      }

      let queueId = null;
      if (options.queueIfDisconnected !== false) {
        queueId = await this.queueOutboundMessage({
          hospitalId,
          recipientPhone: cleanPhone,
          messageText: caption ? `[${fileName}] ${caption}` : `[Document: ${fileName}]`,
          messageType: 'document',
          mediaUrl: options.mediaUrl || null,
          source: options.source || 'report_delivery',
          lastError: `Socket status: ${this.sessionStatus}`
        });
      }
      return { success: false, queued: Boolean(queueId), status: 'queued', messageId: queueId || 'doc_q_' + Date.now() };
    } catch (err) {
      console.warn('[WhatsAppService.sendDocumentMessage Warning]', err.message);
      return { success: false, status: 'failed', error: err.message };
    }
  }

  /**
   * Send Image Attachment (legacy URL wrapper)
   */
  async sendImage(recipientPhone, imageUrl, caption = '') {
    return await this.sendImageMessage(recipientPhone, imageUrl, caption);
  }

  /**
   * Graceful shutdown on server restart / Render rolling deploy (closes socket WITHOUT logging out so session stays linked!)
   */
  async gracefulShutdown() {
    this.manualDisconnect = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    try {
      await this.authWriteChain;
    } catch (e) {}
    try {
      if (this.sock) {
        this.sock.ev?.removeAllListeners();
        this.sock.ws?.close();
        this.sock = null;
      }
    } catch (e) {}
  }

  /**
   * Disconnect WhatsApp Session & Clear Credentials (ONLY on explicit manual disconnect/delete)
   */
  async disconnectSession() {
    console.log('[Baileys Engine] Disconnecting WhatsApp session & purging auth tokens...');
    this.manualDisconnect = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    try {
      if (this.sock) {
        try {
          await this.sock.logout();
        } catch (e) {}
        try {
          this.sock.ws?.close();
        } catch (e) {}
        try {
          this.sock.ev?.removeAllListeners();
        } catch (e) {}
        this.sock = null;
      }
    } catch (e) {
      console.warn('[Baileys Logout Warning]', e.message);
    }

    await this.clearAuthState();
    try {
      const { savePersistentBackup } = require('../db/persistent_backup');
      await savePersistentBackup({ immediate: true });
    } catch (bkErr) {}

    this.sessionStatus = 'DISCONNECTED';
    this.connectedPhone = null;
    this.connectedUser = null;
    this.qrCodeData = null;
    this.pairingCode = null;
    this.pairingPhone = null;
    this.connectedAt = null;
    this.reconnectAttempts = 0;

    if (process.env.NODE_ENV !== 'test' && process.env.DISABLE_WA_AUTO_INIT !== 'true') {
      this.initBaileys();
      let attempts = 0;
      while (!this.qrCodeData && attempts < 25) {
        await new Promise((r) => setTimeout(r, 200));
        attempts++;
      }
    }

    return {
      success: true,
      message: 'WhatsApp device disconnected successfully. New QR ready.',
      status: this.sessionStatus,
      qrCodeData: this.qrCodeData
    };
  }
}

module.exports = new WhatsAppService();
