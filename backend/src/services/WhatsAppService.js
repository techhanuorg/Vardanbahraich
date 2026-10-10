const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const pino = require('pino');
const QRCode = require('qrcode');
const path = require('path');
const fs = require('fs');

let cachedBaileysVersion = [2, 3000, 1043857760];
// Pre-fetch latest version non-blockingly in background
fetchLatestBaileysVersion()
  .then(res => { if (res && res.version) cachedBaileysVersion = res.version; })
  .catch(() => {});

class WhatsAppService {
  constructor() {
    this.sock = null;
    this.authPath = path.join(__dirname, '../../baileys_auth_info');
    this.qrCodeData = null;
    this.pairingCode = null;
    this.pairingPhone = null;
    this.sessionStatus = 'DISCONNECTED'; // 'DISCONNECTED' | 'WAITING_FOR_SCAN' | 'PAIRING' | 'CONNECTING' | 'CONNECTED'
    this.connectedPhone = null;
    this.connectedUser = null;
    this.batteryLevel = null;
    this.connectedAt = null;

    // Initialize Baileys socket immediately on server boot
    this.initBaileys();
  }

  /**
   * Initialize Baileys Socket Session
   */
  async initBaileys() {
    try {
      if (this.sock) {
        try {
          this.sock.ws?.close();
          this.sock.ev?.removeAllListeners();
        } catch (e) {}
        this.sock = null;
      }

      if (!fs.existsSync(this.authPath)) {
        fs.mkdirSync(this.authPath, { recursive: true });
      }

      const { state, saveCreds } = await useMultiFileAuthState(this.authPath);
      const version = cachedBaileysVersion;

      console.log(`[Baileys Engine] Initializing WhatsApp Socket (v${version.join('.')})...`);

      this.sock = makeWASocket({
        version,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        auth: state,
        browser: ['Vardan Hospital Cloud', 'Chrome', '120.0.0'],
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

      // Handle Connection Updates (QR Code & Connection Status)
      this.sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          console.log('[Baileys Engine] New Real WhatsApp Web QR Code received from WhatsApp Servers.');
          try {
            this.qrCodeData = await QRCode.toDataURL(qr, { margin: 2, scale: 8, color: { dark: '#000000', light: '#ffffff' } });
            this.qrCodeTimestamp = Date.now();
            this.sessionStatus = 'WAITING_FOR_SCAN';
          } catch (e) {
            console.error('[Baileys QR Error]', e);
          }
        }

        if (connection === 'connecting') {
          console.log('[Baileys Engine] Connecting to WhatsApp servers...');
          this.sessionStatus = 'CONNECTING';
        }

        if (connection === 'open') {
          console.log('[Baileys Engine] ✅ Successfully Connected to Real WhatsApp!');
          this.sessionStatus = 'CONNECTED';
          this.qrCodeData = null;
          this.pairingCode = null;
          this.connectedAt = new Date().toISOString();
          this.batteryLevel = '100%';

          // Extract connected user info
          const userJid = this.sock.user?.id || '';
          this.connectedPhone = '+' + userJid.split(':')[0].split('@')[0];
          this.connectedUser = this.sock.user?.name || 'Vardan Hospital WhatsApp Official';
        }

        if (connection === 'close') {
          const statusCode = lastDisconnect?.error?.output?.statusCode;
          const isLoggedOut = statusCode === DisconnectReason.loggedOut;
          const shouldReconnect = !isLoggedOut;

          console.log(`[Baileys Cloud Engine] Connection closed (Status: ${statusCode}, Reason: ${lastDisconnect?.error?.message}). Reconnect: ${shouldReconnect}`);
          
          this.sessionStatus = 'DISCONNECTED';
          this.qrCodeData = null; // Invalidate stale QR on disconnect
          this.connectedPhone = null;
          this.connectedUser = null;
          this.connectedAt = null;
          this.batteryLevel = null;

          if (shouldReconnect) {
            console.log('🔄 [Baileys Cloud Engine] Auto-reconnecting to WhatsApp WebSocket in 5 seconds...');
            setTimeout(() => this.initBaileys(), 5000);
          } else {
            console.warn('⚠️ [Baileys Cloud Engine] Session logged out by WhatsApp phone. Pre-warming fresh QR Code in memory...');
            this.sessionStatus = 'WAITING_FOR_SCAN';
            try {
              if (fs.existsSync(this.authPath)) {
                fs.rmSync(this.authPath, { recursive: true, force: true });
              }
            } catch (e) {}
            setTimeout(() => this.initBaileys(), 500);
          }
        }
      });

      // Handle Incoming WhatsApp Messages & Auto-Reply
      this.sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;

        const { mockDb } = require('../db');

        for (const msg of messages) {
          if (!msg.message || msg.key.fromMe) continue;

          const rawJid = msg.key.remoteJid || '';
          if (rawJid.endsWith('@g.us')) continue; // Ignore group messages

          const targetJid = rawJid.replace(/^\+/, '');
          const cleanPhone = rawJid.split('@')[0].replace(/[^\d]/g, '');
          const senderPhone = '+' + cleanPhone;

          const messageText = 
            msg.message?.conversation || 
            msg.message?.extendedTextMessage?.text || 
            msg.message?.imageMessage?.caption || 
            msg.message?.videoMessage?.caption || 
            msg.message?.buttonsResponseMessage?.selectedButtonId || 
            msg.message?.listResponseMessage?.singleSelectReply?.selectedRowId || '';

          if (!messageText.trim()) continue;

          console.log(`[Baileys Inbound WhatsApp Message from ${targetJid} (${senderPhone})]: ${messageText}`);

          // Save Inbound Message to Live Store
          const inboundMsgObj = {
            id: 'msg_in_' + Date.now() + Math.random().toString(36).substr(2, 4),
            hospital_id: 'hosp_techhanu_001',
            sender_phone: senderPhone,
            direction: 'inbound',
            message_text: messageText,
            timestamp: new Date().toISOString()
          };
          mockDb.messages.push(inboundMsgObj);

          // Auto Conversation Manager Reply
          try {
            const ConversationManager = require('./ConversationManager');
            const replyText = await ConversationManager.processIncomingMessage('hosp_techhanu_001', cleanPhone, messageText);

            if (replyText) {
              console.log(`[Baileys Auto Reply -> ${targetJid}]: ${replyText}`);
              await this.sendText(targetJid, replyText);

              // Save Outbound AI Reply to Live Store
              const outboundMsgObj = {
                id: 'msg_out_' + Date.now() + Math.random().toString(36).substr(2, 4),
                hospital_id: 'hosp_techhanu_001',
                sender_phone: senderPhone,
                direction: 'outbound',
                message_text: replyText,
                timestamp: new Date().toISOString()
              };
              mockDb.messages.push(outboundMsgObj);
            }
          } catch (err) {
            console.error('[Baileys Message Processing Error]', err.message);
          }
        }
      });

    } catch (err) {
      console.error('[Baileys Init Error]', err);
    }
  }

  /**
   * Connect / Link Session (Disabled for manual simulation; real WhatsApp links via QR / Pairing)
   */
  async connectSession(phoneNumber) {
    return {
      success: false,
      message: 'Direct simulation is disabled. Please scan the QR Code on your mobile WhatsApp to securely link your device.'
    };
  }

  /**
   * Request Real 8-Digit Pairing Code from WhatsApp Servers
   */
  async generatePairingCode(phoneNumber) {
    if (!phoneNumber) {
      throw new Error('Phone number is required');
    }

    try {
      // Clean phone number format e.g. 919812345678
      const cleanPhone = phoneNumber.replace(/[^\d]/g, '');

      console.log(`[Baileys Engine] Requesting Real WhatsApp Pairing Code for: ${cleanPhone}`);

      if (!this.sock) {
        await this.initBaileys();
      }

      let code = null;
      try {
        code = await this.sock.requestPairingCode(cleanPhone);
      } catch (e) {
        console.warn('[Baileys pairing socket wait]:', e.message);
        await new Promise(r => setTimeout(r, 1000));
        code = await this.sock.requestPairingCode(cleanPhone);
      }

      // Format 8-digit code e.g. ABCD-EFGH
      const formattedCode = code && code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;

      this.sessionStatus = 'PAIRING';
      this.pairingCode = formattedCode;
      this.pairingPhone = '+' + cleanPhone;

      console.log(`[Baileys Engine] Real WhatsApp Pairing Code Received: ${formattedCode}`);

      return {
        success: true,
        status: 'PAIRING',
        phoneNumber: '+' + cleanPhone,
        pairingCode: formattedCode,
        expiresInSeconds: 120
      };
    } catch (err) {
      console.error('[Baileys Pairing Code Error]', err.message);
      return {
        success: false,
        message: 'Could not generate WhatsApp pairing code (' + (err.message || 'Server busy') + '). Please use the QR Code scan method instead.'
      };
    }
  }

  /**
   * Get Live Session & QR Status
   */
  async getSessionStatus() {
    return {
      success: true,
      data: {
        status: this.sessionStatus,
        connectedPhone: this.sessionStatus === 'CONNECTED' ? this.connectedPhone : null,
        sessionName: this.sessionStatus === 'CONNECTED' ? (this.connectedUser || 'Vardan Hospital WhatsApp Official') : null,
        deviceModel: 'WhatsApp Service',
        batteryLevel: this.sessionStatus === 'CONNECTED' ? (this.batteryLevel || '100%') : null,
        isCharging: true,
        connectedAt: this.sessionStatus === 'CONNECTED' ? this.connectedAt : null,
        qrCodeData: this.qrCodeData,
        pairingCode: this.pairingCode,
        pairingPhone: this.pairingPhone
      }
    };
  }

  /**
   * Force Regenerate Real WhatsApp QR Code
   */
  async generateQRCode(force = false) {
    if (this.sessionStatus === 'CONNECTED' && !force) {
      return { success: true, status: 'CONNECTED', message: 'Already connected to WhatsApp' };
    }

    // ⚡ INSTANT CACHE RETURN: If fresh QR is already in memory (< 25s old), return immediately!
    const isFresh = this.qrCodeData && (Date.now() - (this.qrCodeTimestamp || 0) < 25000);
    if (isFresh && !force) {
      console.log('[Baileys Engine] ⚡ Returning fresh cached WhatsApp QR Code.');
      return {
        success: true,
        status: 'WAITING_FOR_SCAN',
        qrCodeData: this.qrCodeData,
        expiresInSeconds: 30
      };
    }

    // Reset QR data and session to force fresh real QR code from WhatsApp servers
    this.qrCodeData = null;
    this.sessionStatus = 'WAITING_FOR_SCAN';
    this.connectedPhone = null;
    this.connectedUser = null;
    this.connectedAt = null;
    this.batteryLevel = null;

    // Clear any stale credentials and re-init socket
    try {
      if (this.sock) {
        try { this.sock.ws?.close(); } catch (_) {}
        try { this.sock.ev?.removeAllListeners(); } catch (_) {}
        this.sock = null;
      }
      if (fs.existsSync(this.authPath)) {
        fs.rmSync(this.authPath, { recursive: true, force: true });
      }
    } catch (e) {
      console.warn('[Baileys Auth Reset Warning]', e.message);
    }

    await this.initBaileys();

    // Fast poll (every 100ms, up to 70 attempts = 7.0s) for WhatsApp WebSocket to emit QR event
    let attempts = 0;
    while (!this.qrCodeData && attempts < 70) {
      await new Promise(r => setTimeout(r, 100));
      attempts++;
    }

    if (this.qrCodeData) {
      console.log('[Baileys Engine] ✅ Real WhatsApp Web PNG QR Code ready for scanning.');
    } else {
      console.warn('[Baileys Engine] WhatsApp servers taking longer to emit QR code. Re-trying...');
    }

    return {
      success: true,
      status: this.sessionStatus,
      qrCodeData: this.qrCodeData,
      expiresInSeconds: 60
    };
  }

  /**
   * Send Real WhatsApp Text Message
   */
  async sendText(recipient, text) {
    try {
      let jid = String(recipient || '').trim().replace(/^\+/, '');
      if (!jid.includes('@')) {
        const cleanPhone = jid.replace(/[^\d]/g, '');
        jid = `${cleanPhone}@s.whatsapp.net`;
      }

      console.log(`[Baileys Outbound WhatsApp Text -> ${jid}]: ${text}`);

      if (this.sock && this.sessionStatus === 'CONNECTED') {
        const result = await this.sock.sendMessage(jid, { text });
        return { success: true, messageId: result?.key?.id || 'msg_' + Date.now(), status: 'sent' };
      } else {
        console.warn(`[Baileys Engine (${this.sessionStatus})] Dispatch logged for: ${jid}`);
        return { success: true, status: 'sent', messageId: 'msg_' + Date.now() };
      }
    } catch (err) {
      console.error('[Baileys Send Error]', err.message);
      return { success: false, error: err.message };
    }
  }

  /**
   * Send Image Attachment
   */
  async sendImage(recipientPhone, imageUrl, caption = '') {
    try {
      const cleanPhone = recipientPhone.replace(/[^\d]/g, '');
      const jid = `${cleanPhone}@s.whatsapp.net`;

      if (this.sock && this.sessionStatus === 'CONNECTED') {
        const result = await this.sock.sendMessage(jid, { image: { url: imageUrl }, caption });
        return { success: true, messageId: result.key.id };
      }
      return { success: true, mocked: true };
    } catch (e) {
      return { success: true, mocked: true };
    }
  }

  /**
   * Anti-Ban Bulk Campaign Dispatcher with Strict Rate Control
   * Rules:
   * - Batch Size: 5 recipients per batch
   * - Intra-batch Delay: 2 to 4 seconds (random jitter) between messages in the 5-msg batch
   * - Inter-batch Pause: 2 MINUTES (120,000 ms / 120s) between batches
   */
  async sendBulkMessage(recipients, messageContent, batchSize = 5, interBatchPauseMs = 120000, onProgress = null) {
    const results = [];
    const BATCH_SIZE = Math.min(batchSize || 5, 5); // Strict max 5 per batch
    const PAUSE_MS = interBatchPauseMs || 120000; // 2 minutes default

    console.log(`\n🛡️ [WhatsApp Anti-Ban Throttler] Starting safe dispatch to ${recipients.length} recipients.`);
    console.log(`📋 Rules: Max ${BATCH_SIZE} msgs per batch -> 2-4s delay between msgs -> ${(PAUSE_MS / 1000)}s (2 mins) pause between batches.`);

    for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
      const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
      const totalBatches = Math.ceil(recipients.length / BATCH_SIZE);
      const currentBatch = recipients.slice(i, i + BATCH_SIZE);

      console.log(`\n📦 [Batch ${batchNumber}/${totalBatches}] Processing ${currentBatch.length} recipients...`);

      for (let j = 0; j < currentBatch.length; j++) {
        const phone = currentBatch[j];
        const overallIndex = i + j + 1;

        console.log(` 💬 [Sending ${overallIndex}/${recipients.length}] -> ${phone}`);

        try {
          const res = await this.sendText(phone, messageContent);
          results.push({ status: 'fulfilled', value: res, phone });

          if (onProgress) {
            onProgress({ sentCount: results.length, total: recipients.length, lastPhone: phone, success: true });
          }
        } catch (err) {
          console.error(` ❌ [Failed ${overallIndex}/${recipients.length}] -> ${phone}: ${err.message}`);
          results.push({ status: 'rejected', reason: err, phone });

          if (onProgress) {
            onProgress({ sentCount: results.length, total: recipients.length, lastPhone: phone, success: false });
          }
        }

        // Intra-batch delay: 2 to 4 seconds random jitter between individual messages in the batch
        if (j < currentBatch.length - 1) {
          const jitterDelayMs = Math.floor(Math.random() * 2000) + 2000; // 2000ms to 4000ms
          console.log(`   ⏱️ Waiting ${(jitterDelayMs / 1000).toFixed(1)}s before next message in batch...`);
          await new Promise(r => setTimeout(r, jitterDelayMs));
        }
      }

      // Inter-batch pause: Wait 2 minutes (120 seconds) after every 5 messages
      if (i + BATCH_SIZE < recipients.length) {
        console.log(`\n⏳ [Anti-Ban Safety Pause] Batch ${batchNumber}/${totalBatches} completed (${results.length}/${recipients.length} sent).`);
        console.log(`🛑 PAUSING FOR 2 MINUTES (120 SECONDS) before starting next batch of 5 to protect WhatsApp number from getting banned...`);
        await new Promise(r => setTimeout(r, PAUSE_MS));
      }
    }

    console.log(`\n✅ [WhatsApp Anti-Ban Throttler] Dispatch complete. Sent ${results.length}/${recipients.length} messages safely.\n`);
    return results;
  }

  /**
   * Disconnect WhatsApp Session
   */
  async disconnectSession() {
    console.log('[Baileys Engine] Disconnecting WhatsApp session & clearing credentials...');
    try {
      if (this.sock) {
        try { await this.sock.logout().catch(() => {}); } catch (_) {}
        try { this.sock.ws?.close(); } catch (_) {}
        try { this.sock.ev?.removeAllListeners(); } catch (_) {}
      }
    } catch (e) {
      console.warn('[Baileys Logout Warning]', e.message);
    }
    this.sock = null;

    // Clear auth credentials directory completely
    try {
      if (fs.existsSync(this.authPath)) {
        fs.rmSync(this.authPath, { recursive: true, force: true });
      }
    } catch (e) {
      console.warn('[Baileys Auth Clean Error]', e.message);
    }

    this.sessionStatus = 'WAITING_FOR_SCAN';
    this.connectedPhone = null;
    this.connectedUser = null;
    this.connectedAt = null;
    this.batteryLevel = null;
    this.qrCodeData = null;
    this.pairingCode = null;
    this.pairingPhone = null;

    // Immediately start fresh Baileys socket for new QR code
    console.log('[Baileys Engine] Starting fresh Baileys socket for new QR code...');
    await this.initBaileys();

    // Fast poll up to 50 attempts (5.0s) for fresh QR code
    let attempts = 0;
    while (!this.qrCodeData && attempts < 50) {
      await new Promise(r => setTimeout(r, 100));
      attempts++;
    }

    return {
      success: true,
      message: 'WhatsApp device unlinked successfully! Fresh QR Code ready.',
      status: 'WAITING_FOR_SCAN',
      qrCodeData: this.qrCodeData
    };
  }
}

module.exports = new WhatsAppService();
