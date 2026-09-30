const WhatsAppService = require('../services/WhatsAppService');
const AIService = require('../services/AIService');
const PatientService = require('../services/PatientService');
const AppointmentService = require('../services/AppointmentService');
const HandoffService = require('../services/HandoffService');
const DoctorService = require('../services/DoctorService');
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

    // 1. Register or Fetch Patient Profile
    let patient = await PatientService.findByPhone(hospitalId, senderPhone);
    if (!patient) {
      // Auto-extract patient data from message text using AI Service
      const extracted = AIService.extractPatientData(messageText);
      const newPatientRes = await PatientService.createPatient(hospitalId, {
        name: extracted.extracted.name !== 'Unknown Patient' ? extracted.extracted.name : 'WhatsApp User',
        phone: senderPhone,
        age: extracted.extracted.age,
        gender: extracted.extracted.gender,
        source: 'whatsapp'
      });
      patient = newPatientRes.patient;
    }

    // Log message in database
    const msgId = 'msg_' + Date.now();
    mockDb.messages.unshift({
      id: msgId,
      hospital_id: hospitalId,
      patient_id: patient.id,
      direction: 'inbound',
      sender_phone: senderPhone,
      content: messageText,
      status: 'received',
      created_at: new Date()
    });

    // 2. Check if Human Takeover is active for this patient
    const activeHandoff = mockDb.human_handoffs.find(h => h.hospital_id === hospitalId && h.patient_id === patient.id && h.status !== 'resolved');
    if (activeHandoff) {
      console.log(`⏸️ [Human Takeover Active] Suppressing AI auto-reply for patient ${patient.name}`);
      return res.json({
        success: true,
        action: 'human_takeover_active',
        response: 'AI response suppressed due to active human staff takeover.'
      });
    }

    // 3. Detect Intent & Language
    const intentRes = AIService.detectIntent(messageText);
    const userLanguage = AIService.detectLanguage(messageText);

    let outboundReply = '';
    let actionTaken = 'general_reply';

    // 4. Handle Human Escalation / Medical Emergency
    if (intentRes.requiresHandoff) {
      await HandoffService.triggerHandoff(hospitalId, {
        patientId: patient.id,
        phone: senderPhone,
        reason: intentRes.intent === 'emergency_medical' ? 'Medical Emergency Language Detected' : 'Patient Requested Staff'
      });
      outboundReply = AIService.generateLowLiteracyReply(intentRes.intent, {}, userLanguage);
      actionTaken = 'human_handoff_triggered';
    } 
    // 5. Handle Doctor Info Intent
    else if (intentRes.intent === 'doctor_info') {
      outboundReply = AIService.generateLowLiteracyReply('doctor_info', {}, userLanguage);
      actionTaken = 'sent_doctor_info';
    } 
    // 6. Handle Appointment Booking Flow
    else if (intentRes.intent === 'appointment_booking' || messageText === '1') {
      const doctors = await DoctorService.listDoctors(hospitalId);
      const doc1 = doctors[0] || { id: 'doc_amit_sharma', name: 'Dr. Amit Sharma' };
      const todayStr = new Date().toISOString().split('T')[0];

      // Auto-book sample slot preview for seamless demo loop
      const apt = await AppointmentService.bookAppointment(hospitalId, {
        patientId: patient.id,
        doctorId: doc1.id,
        appointmentDate: todayStr,
        appointmentTime: '10:30:00',
        bookingSource: 'whatsapp'
      });

      outboundReply = `✅ *Appointment Confirmed*\n\nDoctor: ${apt.doctor_name}\nDate: ${apt.appointment_date}\nTime: ${apt.appointment_time}\nAppointment ID: *${apt.appointment_code}*\n\nTechhanu Hospital aane ke liye dhanyawad.`;
      actionTaken = 'appointment_booked';
    } 
    // 7. General Inquiry Fallback
    else {
      outboundReply = AIService.generateLowLiteracyReply('general_inquiry', {}, userLanguage);
    }

    // 8. Send WhatsApp Outbound Response via OpenWA Gateway
    await WhatsAppService.sendText(senderPhone, outboundReply);

    // Log outbound message
    mockDb.messages.unshift({
      id: 'msg_out_' + Date.now(),
      hospital_id: hospitalId,
      patient_id: patient.id,
      direction: 'outbound',
      recipient_phone: senderPhone,
      content: outboundReply,
      status: 'sent',
      created_at: new Date()
    });

    res.json({
      success: true,
      action: actionTaken,
      intent: intentRes.intent,
      patientId: patient.id,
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
