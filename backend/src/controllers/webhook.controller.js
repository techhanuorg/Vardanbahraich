const WhatsAppService = require('../services/WhatsAppService');
const AIService = require('../services/AIService');
const PatientService = require('../services/PatientService');
const HandoffService = require('../services/HandoffService');
const ConversationManager = require('../services/ConversationManager');
const AlertService = require('../services/AlertService');
const { normalizePhoneNumber } = require('../utils/phoneNormalizer');

/**
 * Handle Inbound WhatsApp Webhook Event from OpenWA / n8n
 */
async function handleWhatsAppWebhook(req, res) {
  try {
    const payload = req.body || {};
    const rawSender = payload.phone || payload.sender_phone || payload.from;
    const messageText = (payload.text || payload.content || payload.body || '').trim();
    const hospitalId =
      payload.hospital_id ||
      req.headers['x-hospital-id'] ||
      process.env.DEFAULT_HOSPITAL_ID ||
      'hosp_techhanu_001';
    const skipSend = payload.skip_send === true || payload.mode === 'n8n_reply';

    console.log(`📩 [Inbound Webhook Received] Phone: ${rawSender} | Text: "${messageText}"`);

    if (!rawSender || !messageText) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Missing phone or text' }
      });
    }

    const norm = normalizePhoneNumber(rawSender);
    const cleanPhone = norm.valid ? norm.normalized : String(rawSender).replace(/[^\d]/g, '');

    // 1. Register or Fetch Patient Profile cleanly
    let patient = await PatientService.findByPhone(hospitalId, cleanPhone);
    if (!patient) {
      const extracted = AIService.extractPatientData(messageText);
      const newPatientRes = await PatientService.createPatient(hospitalId, {
        name: extracted.extracted.name !== 'Unknown Patient' ? extracted.extracted.name : 'WhatsApp User',
        phone: cleanPhone,
        age: extracted.extracted.age,
        gender: extracted.extracted.gender,
        source: 'whatsapp'
      });
      patient = newPatientRes.patient;
    }

    // 2. Persist Inbound Message
    await WhatsAppService.recordMessage({
      hospitalId,
      patientId: patient?.id || null,
      senderPhone: '+' + cleanPhone,
      direction: 'inbound',
      messageText
    });

    // 3. Handle STOP / START Opt-Out Commands First
    const optOutResult = await WhatsAppService.handleOptOutCommand(hospitalId, cleanPhone, messageText);
    if (optOutResult.handled) {
      if (!skipSend && optOutResult.replyText) {
        await WhatsAppService.sendText(cleanPhone, optOutResult.replyText, {
          isAutoReply: true,
          hospitalId,
          patientId: patient?.id
        });
      }
      return res.json({
        success: true,
        action: optOutResult.action,
        intent: optOutResult.action,
        patientId: patient?.id || null,
        response: optOutResult.replyText
      });
    }

    // 4. Check Active Human Handoff
    const activeHandoff = await HandoffService.hasActiveHandoff(hospitalId, cleanPhone);
    if (activeHandoff && !['reset', 'bot', 'restart'].includes(messageText.toLowerCase())) {
      console.log(`⏸️ [Human Takeover Active] Suppressing AI auto-reply for ${cleanPhone}`);
      return res.json({
        success: true,
        action: 'human_takeover_active',
        intent: 'human_takeover_active',
        patientId: patient?.id || null,
        response: null
      });
    }

    // 5. Route through full ConversationManager State Machine & AI Assistant
    const outboundReply = await ConversationManager.processIncomingMessage(hospitalId, cleanPhone, messageText);

    if (outboundReply && !skipSend) {
      await WhatsAppService.sendText(cleanPhone, outboundReply, {
        isAutoReply: true,
        hospitalId,
        patientId: patient?.id
      });
    }

    const intentInfo = AIService.detectIntent(messageText);

    return res.json({
      success: true,
      action: outboundReply ? 'reply_generated' : 'human_takeover_active',
      intent: intentInfo.intent,
      patientId: patient?.id || null,
      response: outboundReply || ''
    });
  } catch (err) {
    console.error('❌ Webhook Execution Error:', err);
    AlertService.notifyProblem({
      module: 'WhatsApp Webhook',
      location: 'webhook.controller.js -> handleWhatsAppWebhook',
      severity: 'ERROR',
      error: err,
      details: { sender: req.body?.phone || req.body?.from || 'unknown' },
      hospitalId: req.body?.hospital_id || 'hosp_techhanu_001',
      allowQueue: true
    }).catch(() => {});
    return res.status(500).json({
      success: false,
      error: { code: 'WEBHOOK_FAILED', message: err.message }
    });
  }
}

module.exports = {
  handleWhatsAppWebhook
};
