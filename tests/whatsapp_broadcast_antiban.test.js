const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { test, describe, before } = require('node:test');

const { bootstrapDatabase } = require('../backend/src/db/bootstrap');
const { all, get } = require('../backend/src/db');
const WhatsAppService = require('../backend/src/services/WhatsAppService');
const CampaignService = require('../backend/src/services/CampaignService');
const PatientService = require('../backend/src/services/PatientService');
const DoctorService = require('../backend/src/services/DoctorService');
const AppointmentService = require('../backend/src/services/AppointmentService');
const HandoffService = require('../backend/src/services/HandoffService');
const ReminderScheduler = require('../backend/src/services/ReminderScheduler');
const ConversationManager = require('../backend/src/services/ConversationManager');
const AIService = require('../backend/src/services/AIService');

const hospitalId = 'hosp_techhanu_001';

describe('Vardan Hospital WhatsApp Agent, Anti-Ban Broadcast & n8n Validation', () => {
  before(async () => {
    await bootstrapDatabase();
  });

  test('1. Schema bootstrap seeds 7 official Vardan doctors, FAQs, and zero hardcoded API keys', async () => {
    const docs = await DoctorService.listDoctors(hospitalId, { status: 'active' });
    assert.strictEqual(docs.length, 7);
    assert.ok(docs.some((d) => d.name.includes('Naseeb Ali')));
    assert.ok(!docs.some((d) => d.name.includes('Amit Sharma')));

    const tables = await all(
      `SELECT name FROM sqlite_master WHERE type='table' AND name IN ('whatsapp_auth','campaigns','campaign_recipients','wa_daily_usage','wa_outbound_queue','suggested_faqs','conversations')`
    );
    assert.strictEqual(tables.length, 7);

    // Ensure no leaked hardcoded OpenRouter key in AIService when OPENROUTER env vars aren't set
    if (!process.env.OPENROUTER_API_KEY && !process.env.OPENROUTER_API_KEYS) {
      assert.strictEqual(AIService.openrouterKeyPool.length, 0);
    }
  });

  test('2. Baileys SQLite auth state roundtrip (BufferJSON safe)', async () => {
    await WhatsAppService.clearAuthState();
    const { state, saveCreds } = await WhatsAppService.useSQLiteAuthState();
    state.creds.me = { id: '918318141915:1@s.whatsapp.net', name: 'Vardan Desk' };
    await saveCreds();

    const sampleKey = Buffer.from('test-signal-key-bytes-12345');
    await state.keys.set({ 'pre-key': { '42': { public: sampleKey } } });

    const reloaded = await WhatsAppService.useSQLiteAuthState();
    assert.strictEqual(reloaded.state.creds.me.id, '918318141915:1@s.whatsapp.net');
    const fetchedKeys = await reloaded.state.keys.get('pre-key', ['42']);
    assert.ok(Buffer.isBuffer(fetchedKeys['42'].public));
    assert.strictEqual(fetchedKeys['42'].public.toString(), 'test-signal-key-bytes-12345');
  });

  test('3. AI Dialogue respects official Vardan doctors and anti-hallucination guardrail', async () => {
    const validRes = await AIService.processDialogue(hospitalId, '919911223344', 'Dr Naseeb aaj kab milenge?');
    assert.strictEqual(validRes.success, true);
    assert.ok(validRes.replyText.includes('Dr. Naseeb Ali'));

    const unknownRes = await AIService.processDialogue(hospitalId, '919911223344', 'doctor amit kab aate hai');
    assert.strictEqual(unknownRes.success, true);
    assert.ok(!unknownRes.replyText.includes('Amit Sharma'));
    assert.ok(unknownRes.replyText.includes('available nahi hai'));
  });

  test('4. Multi-patient HandoffService isolation and ConversationManager reset', async () => {
    const h1 = await HandoffService.triggerHandoff(hospitalId, { phone: '919900001111', reason: 'Billing help' });
    const h2 = await HandoffService.triggerHandoff(hospitalId, { phone: '919900002222', reason: 'Emergency triage' });
    assert.notStrictEqual(h1.id, h2.id);

    const suppressed = await ConversationManager.processIncomingMessage(hospitalId, '919900001111', 'hello');
    assert.strictEqual(suppressed, null);

    const resumed = await ConversationManager.processIncomingMessage(hospitalId, '919900001111', 'reset');
    assert.ok(resumed && resumed.includes('Re-activated'));

    // Second patient still remains in handoff
    const stillHandoff = await HandoffService.hasActiveHandoff(hospitalId, '919900002222');
    assert.ok(stillHandoff);
    await HandoffService.resolveHandoff(hospitalId, h2.id, '919900002222');
  });

  test('5. STOP / START patient opt-out blocks and re-enables broadcasts', async () => {
    const pOpt = await PatientService.createPatient(hospitalId, {
      name: 'Opt Out Test',
      phone: '919988112233',
      age: 40,
      gender: 'Male'
    });
    assert.ok(pOpt.patient);

    const stopRes = await WhatsAppService.handleOptOutCommand(hospitalId, '919988112233', 'STOP');
    assert.strictEqual(stopRes.handled, true);
    assert.strictEqual(stopRes.action, 'opted_out');
    assert.strictEqual(await PatientService.isOptedOut(hospitalId, '919988112233'), true);

    const blockedSend = await WhatsAppService.sendText('919988112233', 'Camp invite', {
      hospitalId,
      respectOptOut: true,
      isBroadcast: true
    });
    assert.strictEqual(blockedSend.status, 'opted_out');

    const startRes = await WhatsAppService.handleOptOutCommand(hospitalId, '919988112233', 'START');
    assert.strictEqual(startRes.handled, true);
    assert.strictEqual(startRes.action, 'opted_in');
    assert.strictEqual(await PatientService.isOptedOut(hospitalId, '919988112233'), false);
  });

  test('6. Anti-Ban Campaign Queue enforces deduplication, opt-out exclusion, {{name}} & STOP footer, daily cap deferral, and clean resume', async () => {
    const sentLog = [];
    await PatientService.createPatient(hospitalId, { name: 'Campaign User A', phone: '919700000001', age: 30, gender: 'Male' });
    await PatientService.createPatient(hospitalId, { name: 'Campaign User B', phone: '919700000002', age: 32, gender: 'Female' });
    await PatientService.createPatient(hospitalId, { name: 'Campaign User C', phone: '919700000003', age: 45, gender: 'Male' });
    await PatientService.createPatient(hospitalId, { name: 'Campaign OptedOut D', phone: '919700000004', age: 50, gender: 'Male', consent_status: 'opted_out' });

    const cmp = await CampaignService.createCampaign(hospitalId, {
      name: 'AntiBan Neuro Camp',
      targetAudience: 'custom_phones',
      filterOptions: {
        phones: [
          { name: 'Campaign User A', phone: '919700000001' },
          { name: 'Campaign User A Dup', phone: '+91 97000 00001' },
          { name: 'Campaign User B', phone: '919700000002' },
          { name: 'Campaign User C', phone: '919700000003' },
          { name: 'Campaign OptedOut D', phone: '919700000004' }
        ]
      },
      messageContent: 'Namaste {{name}}, Free camp at Vardan Hospital.'
    });

    assert.strictEqual(cmp.total_recipients, 3); // Deduplicated User A + skipped OptedOut D
    assert.ok(cmp.opted_out_skipped >= 1);

    const quotaBefore = await WhatsAppService.getDailyQuotaStatus(hospitalId);
    const tightCap = quotaBefore.sentCount + 2;

    const firstPass = await CampaignService.dispatchCampaign(hospitalId, cmp.id, {
      dailyCap: tightCap,
      minDelayMs: 5,
      maxDelayMs: 10,
      batchSize: 2,
      batchPauseMs: 5,
      bypassBusinessHours: true,
      awaitCompletion: true,
      senderFn: async (phone, msg) => {
        sentLog.push({ phone, msg });
        return { success: true, messageId: 'mock_' + phone };
      }
    });

    assert.strictEqual(firstPass.successfulCount, 2);
    assert.strictEqual(firstPass.status, 'paused_quota');
    assert.strictEqual(firstPass.deferredCount, 1);
    assert.strictEqual(sentLog.length, 2);
    assert.ok(sentLog[0].msg.includes('Namaste Campaign User A'));
    assert.ok(sentLog[0].msg.includes('STOP'));

    // Resume next day / higher cap -> sends ONLY remaining 1 recipient, never duplicates first 2
    const secondPass = await CampaignService.resumeCampaign(hospitalId, cmp.id, {
      dailyCap: tightCap + 5,
      minDelayMs: 5,
      maxDelayMs: 10,
      batchSize: 2,
      batchPauseMs: 5,
      bypassBusinessHours: true,
      awaitCompletion: true,
      senderFn: async (phone, msg) => {
        sentLog.push({ phone, msg });
        return { success: true, messageId: 'mock_' + phone };
      }
    });

    assert.strictEqual(secondPass.status, 'completed');
    assert.strictEqual(secondPass.successfulCount, 3);
    assert.strictEqual(sentLog.length, 3);
    assert.strictEqual(sentLog[2].phone, '919700000003');
  });

  test('7. ReminderScheduler uses IST tomorrow date, persists reminder_sent=1, and respects daily cap', async () => {
    const tomorrowIST = ReminderScheduler.getKolkataTomorrowDateStr();
    const p = await PatientService.createPatient(hospitalId, {
      name: 'Reminder Patient',
      phone: '919600000009',
      age: 29,
      gender: 'Female'
    });

    const apt = await AppointmentService.bookAppointment(hospitalId, {
      patientId: p.patient.id,
      patientName: 'Reminder Patient',
      patientPhone: '919600000009',
      doctorId: 'doc_naseeb_ali',
      appointmentDate: tomorrowIST,
      appointmentTime: '11:20:00',
      bookingSource: 'whatsapp'
    });

    const sentPhones = [];
    const run1 = await ReminderScheduler.checkAndSendReminders(hospitalId, {
      targetDateStr: tomorrowIST,
      minDelayMs: 1,
      maxDelayMs: 2,
      batchSize: 5,
      batchPauseMs: 1,
      dailyCap: 100,
      senderFn: async (phone, text, a) => {
        if (a.id === apt.id) sentPhones.push(phone);
        return { success: true, status: 'sent' };
      }
    });
    assert.ok(run1.sent >= 1);
    assert.ok(sentPhones.includes('919600000009'));

    const aptRow = await get('SELECT reminder_sent FROM appointments WHERE id = ?', [apt.id]);
    assert.strictEqual(aptRow.reminder_sent, 1);

    // Running again should NOT resend to already-reminded appointment
    const sentBeforeSecondRun = sentPhones.length;
    await ReminderScheduler.checkAndSendReminders(hospitalId, {
      targetDateStr: tomorrowIST,
      minDelayMs: 1,
      maxDelayMs: 2,
      dailyCap: 100,
      senderFn: async (phone, text, a) => {
        if (a.id === apt.id) sentPhones.push(phone);
        return { success: true, status: 'sent' };
      }
    });
    assert.strictEqual(sentPhones.length, sentBeforeSecondRun);
  });

  test('8. Offline sendText queues persistently in wa_outbound_queue and records chat messages', async () => {
    const res = await WhatsAppService.sendText('919500000008', 'Queue test message', {
      hospitalId
    });
    assert.strictEqual(res.status, 'queued');
    assert.strictEqual(res.queued, true);

    const row = await get('SELECT * FROM wa_outbound_queue WHERE id = ?', [res.messageId]);
    assert.ok(row);
    assert.strictEqual(row.status, 'pending');

    await WhatsAppService.recordMessage({
      hospitalId,
      senderPhone: '+919500000008',
      direction: 'inbound',
      messageText: 'Test chat message'
    });
    const history = await WhatsAppService.listMessages(hospitalId, { phone: '919500000008' });
    assert.ok(history.some((m) => m.message_text === 'Test chat message'));
  });

  test('9. Validate all upgraded n8n workflow JSONs against n8n-skills rules', () => {
    const n8nDir = path.resolve(__dirname, '../n8n');
    const manifest = JSON.parse(fs.readFileSync(path.join(n8nDir, 'n8n_workflows_manifest.json'), 'utf8'));
    assert.ok(Array.isArray(manifest.workflows) && manifest.workflows.length === 7);

    const uuidV4Regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    for (const entry of manifest.workflows) {
      const wfPath = path.join(n8nDir, entry.file);
      assert.ok(fs.existsSync(wfPath), `Missing workflow file: ${entry.file}`);
      const wf = JSON.parse(fs.readFileSync(wfPath, 'utf8'));

      assert.strictEqual(wf.settings?.timezone, 'Asia/Kolkata', `${entry.file} must use Asia/Kolkata timezone`);
      assert.ok(Array.isArray(wf.nodes) && wf.nodes.length >= 3, `${entry.file} must have nodes`);

      const nodeNames = new Set(wf.nodes.map((n) => n.name));
      for (const node of wf.nodes) {
        assert.ok(uuidV4Regex.test(node.id), `${entry.file} node "${node.name}" needs UUID v4 id`);

        if (node.type === 'n8n-nodes-base.webhook') {
          assert.strictEqual(node.parameters.responseMode, 'responseNode', `${entry.file} webhook must use responseNode`);
        }
        if (node.type === 'n8n-nodes-base.respondToWebhook') {
          assert.strictEqual(typeof node.parameters?.options?.responseCode, 'number', `${entry.file} Respond node needs options.responseCode`);
        }
        if (node.type === 'n8n-nodes-base.httpRequest') {
          assert.strictEqual(node.retryOnFail, true, `${entry.file} HTTP node "${node.name}" must enable retryOnFail`);
          assert.strictEqual(node.onError, 'continueErrorOutput', `${entry.file} HTTP node "${node.name}" must use continueErrorOutput`);
          const outBranches = wf.connections?.[node.name]?.main || [];
          assert.ok(outBranches.length >= 2 && outBranches[1]?.length > 0, `${entry.file} HTTP node "${node.name}" must wire error branch main[1]`);
        }
        if (node.type === 'n8n-nodes-base.switch') {
          assert.strictEqual(node.parameters?.options?.fallbackOutput, 'extra', `${entry.file} Switch must enable fallbackOutput: extra`);
        }
      }

      // Verify zero dangling connections
      for (const [src, cfg] of Object.entries(wf.connections || {})) {
        assert.ok(nodeNames.has(src), `${entry.file} connection source "${src}" missing`);
        for (const group of cfg.main || []) {
          for (const edge of group) {
            assert.ok(nodeNames.has(edge.node), `${entry.file} connection target "${edge.node}" missing`);
          }
        }
      }
    }
  });
});
