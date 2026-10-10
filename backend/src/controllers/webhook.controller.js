const WhatsAppService = require('../services/WhatsAppService');
const ConversationManager = require('../services/ConversationManager');
const PatientService = require('../services/PatientService');
const { mockDb } = require('../db');

/**
 * Handle Inbound WhatsApp Webhook Event from OpenWA / n8n
 */
async function handleWhatsAppWebhook(req, res) {
  try {
    const payload = req.body;
    const senderPhone = payload.phone || payload.sender_phone || payload.from;
    const messageText = (payload.text || payload.content || payload.body || '').trim();
    const hospitalId = payload.hospital_id || req.headers['x-hospital-id'] || process.env.DEFAULT_HOSPITAL_ID || 'hosp_techhanu_001';

    console.log(`📩 [Inbound Webhook Received] Phone: ${senderPhone} | Text: "${messageText}"`);

    if (!senderPhone || !messageText) {
      return res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'Missing phone or text' } });
    }

    // 1. Log inbound message in database
    const msgId = 'msg_' + Date.now();
    mockDb.messages.unshift({
      id: msgId,
      hospital_id: hospitalId,
      patient_id: 'pat_' + senderPhone.replace(/[^\d]/g, ''),
      direction: 'inbound',
      sender_phone: senderPhone,
      content: messageText,
      status: 'received',
      created_at: new Date()
    });

    // 2. Delegate to authoritative Multi-Turn Conversation & NLU Engine
    const outboundReply = await ConversationManager.processIncomingMessage(hospitalId, senderPhone, messageText);

    // 3. Dispatch outbound WhatsApp response if bot reply was generated (not muted by human handoff)
    if (outboundReply) {
      await WhatsAppService.sendText(senderPhone, outboundReply);

      // Log outbound message
      mockDb.messages.unshift({
        id: 'msg_out_' + Date.now(),
        hospital_id: hospitalId,
        patient_id: 'pat_' + senderPhone.replace(/[^\d]/g, ''),
        direction: 'outbound',
        recipient_phone: senderPhone,
        content: outboundReply,
        status: 'sent',
        created_at: new Date()
      });
    }

    res.json({
      success: true,
      action: outboundReply ? 'reply_sent' : 'human_takeover_muted',
      phone: senderPhone,
      response: outboundReply
    });

  } catch (err) {
    console.error('❌ Webhook Execution Error:', err);
    res.status(500).json({ success: false, error: { code: 'WEBHOOK_FAILED', message: err.message } });
  }
}

module.exports = {
  handleWhatsAppWebhook
};
