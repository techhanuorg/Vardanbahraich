const { mockDb } = require('../db');
const WhatsAppService = require('./WhatsAppService');
const HospitalInfoService = require('./HospitalInfoService');

class FollowupService {
  /**
   * Schedule medication course / prescription follow-up (Manual Reception or System)
   */
  async scheduleFollowup(hospitalId, { patientId, doctorId, appointmentId = null, durationDays = 7, followupDate = null, startDate = null, reason = 'Prescription / Medication Follow-up', notes = '', sendWhatsAppRequest = false }) {
    const kolkataInfo = HospitalInfoService.getKolkataCurrentDateInfo();
    const todayStr = kolkataInfo.dateStr;

    let targetFollowupDateStr = followupDate;

    if (!targetFollowupDateStr) {
      const start = startDate ? new Date(startDate) : new Date();
      const duration = parseInt(durationDays, 10) || 7;
      const target = new Date(start.getTime() + (duration * 86400000));
      targetFollowupDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(target);
    }

    const patient = mockDb.patients.find(p => p.hospital_id === hospitalId && p.id === patientId);
    const doctor = mockDb.doctors.find(d => d.hospital_id === hospitalId && d.id === doctorId);

    const newFollowup = {
      id: 'fol_' + Date.now() + Math.floor(Math.random() * 100),
      hospital_id: hospitalId,
      patient_id: patientId,
      patient_name: patient ? patient.name : 'Patient',
      doctor_id: doctorId,
      doctor_name: doctor ? doctor.name : 'Doctor',
      appointment_id: appointmentId,
      start_date: todayStr,
      duration_days: parseInt(durationDays, 10) || 7,
      followup_date: targetFollowupDateStr,
      status: 'scheduled',
      reason,
      notes: notes || `Configured for follow-up on ${targetFollowupDateStr}`,
      created_at: new Date(),
      updated_at: new Date()
    };

    mockDb.followups.unshift(newFollowup);

    // Trigger WhatsApp Prescription Request if requested
    if (sendWhatsAppRequest && patient && patient.phone) {
      await this.requestPrescriptionFollowup(hospitalId, {
        patientId: patient.id,
        doctorId: doctorId,
        appointmentId,
        phone: patient.phone
      });
    }

    return newFollowup;
  }

  /**
   * Update existing follow-up (Date, Status, Notes)
   */
  async updateFollowup(hospitalId, followupId, { followupDate, status, notes, reason }) {
    const followup = mockDb.followups.find(f => f.hospital_id === hospitalId && f.id === followupId);
    if (!followup) throw new Error('Follow-up record not found');

    if (followupDate) followup.followup_date = followupDate;
    if (status) followup.status = status;
    if (notes) followup.notes = notes;
    if (reason) followup.reason = reason;
    followup.updated_at = new Date();

    return followup;
  }

  /**
   * Automated WhatsApp Prescription & Follow-up Request (Triggered after visit)
   */
  async requestPrescriptionFollowup(hospitalId, { patientId, doctorId = null, appointmentId = null, phone = null }) {
    const patient = mockDb.patients.find(p => p.id === patientId || p.phone === phone);
    const targetPhone = phone || (patient ? patient.phone : null);
    if (!targetPhone) return null;

    const doctor = doctorId ? mockDb.doctors.find(d => d.id === doctorId) : mockDb.doctors[0];
    const patientName = patient ? patient.name : 'Patient';

    const text = `🏥 *Vardan Hospital Bahraich - Doctor Visit Completed*

Namaste ${patientName} ji! Vardan Hospital mein aapke visit ke liye dhanyawad.

📋 Kripya doctor dwara diye gaye *Parcha / Prescription* ki photo ya follow-up tarikh (e.g. "7 din baad", "10 Oct") yahan reply karein.

Hum aapka Follow-up Schedule register kar denge taaki aapko sahi samay par reminder mil sake.`;

    await WhatsAppService.sendText(targetPhone, text);

    // Track pending prescription request status
    let existingFollowup = mockDb.followups.find(f => f.patient_id === (patient ? patient.id : patientId) && f.status === 'scheduled');
    if (!existingFollowup) {
      existingFollowup = {
        id: 'fol_' + Date.now() + Math.floor(Math.random() * 100),
        hospital_id: hospitalId,
        patient_id: patient ? patient.id : patientId,
        patient_name: patientName,
        doctor_id: doctor ? doctor.id : 'doc_001',
        doctor_name: doctor ? doctor.name : 'Dr. Amit Sharma',
        appointment_id: appointmentId,
        start_date: HospitalInfoService.getKolkataCurrentDateInfo().dateStr,
        duration_days: 7,
        followup_date: HospitalInfoService.getKolkataCurrentDateInfo().dateStr,
        status: 'prescription_requested',
        reason: 'Prescription Requested via WhatsApp',
        notes: 'Waiting for patient prescription/date reply',
        created_at: new Date(),
        updated_at: new Date()
      };
      mockDb.followups.unshift(existingFollowup);
    } else {
      existingFollowup.status = 'prescription_requested';
      existingFollowup.notes = 'WhatsApp Prescription Request Sent';
      existingFollowup.updated_at = new Date();
    }

    return existingFollowup;
  }

  /**
   * Parse natural language follow-up duration (days) from Hinglish/English reply
   */
  parseFollowupDuration(text = '') {
    const input = text.toLowerCase();
    
    // Days pattern: e.g. "7 din", "7 days", "10 din baad", "15 days", "3 din"
    const daysMatch = input.match(/(\d{1,3})\s*(?:din|days|day|d)/);
    if (daysMatch) {
      return parseInt(daysMatch[1], 10);
    }

    // Weeks pattern: e.g. "1 hafta", "1 week", "2 hafte", "2 weeks"
    const weeksMatch = input.match(/(\d{1,2})\s*(?:hafta|hafte|week|weeks|wk|wks)/);
    if (weeksMatch) {
      return parseInt(weeksMatch[1], 10) * 7;
    }

    // Months pattern: e.g. "1 month", "1 mahina", "2 mahine"
    const monthMatch = input.match(/(\d{1,2})\s*(?:month|months|mahina|mahine|mo)/);
    if (monthMatch) {
      return parseInt(monthMatch[1], 10) * 30;
    }

    // Standalone number pattern e.g. "7", "10", "15"
    const standaloneNum = input.match(/\b(\d{1,2})\b/);
    if (standaloneNum) {
      const val = parseInt(standaloneNum[1], 10);
      if (val >= 1 && val <= 60) return val;
    }

    // Default duration: 7 days
    return 7;
  }

  /**
   * Process patient reply to prescription request
   */
  async processPrescriptionReply(hospitalId, senderPhone, rawText = '') {
    const cleanPhone = String(senderPhone).replace(/[^\d]/g, '');
    const patient = mockDb.patients.find(
      p => p.hospital_id === hospitalId && (p.phone === cleanPhone || p.phone === '91' + cleanPhone || p.phone === '+' + cleanPhone)
    );

    const durationDays = this.parseFollowupDuration(rawText);
    const kolkataInfo = HospitalInfoService.getKolkataCurrentDateInfo();
    const todayStr = kolkataInfo.dateStr;

    const startDate = new Date();
    const targetDate = new Date(startDate.getTime() + (durationDays * 86400000));
    
    const targetDateStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(targetDate);

    // Find last appointment for doctor info
    const lastApt = mockDb.appointments.find(
      a => a.hospital_id === hospitalId && (a.patient_id === patient?.id || (patient?.phone && a.notes.includes(patient.phone)))
    );
    const doctorId = lastApt ? lastApt.doctor_id : (mockDb.doctors[0]?.id || 'doc_001');
    const doctorName = lastApt ? lastApt.doctor_name : (mockDb.doctors[0]?.name || 'Dr. Amit Sharma');

    // Update existing prescription_requested record or create new scheduled followup
    let followup = mockDb.followups.find(
      f => f.hospital_id === hospitalId && (f.patient_id === patient?.id || f.patient_id === 'pat_' + cleanPhone) && f.status === 'prescription_requested'
    );

    if (followup) {
      followup.followup_date = targetDateStr;
      followup.duration_days = durationDays;
      followup.status = 'scheduled';
      followup.notes = `Prescription reply received: "${rawText.substring(0, 100)}". Scheduled for ${durationDays} days.`;
      followup.updated_at = new Date();
    } else {
      followup = {
        id: 'fol_' + Date.now() + Math.floor(Math.random() * 100),
        hospital_id: hospitalId,
        patient_id: patient ? patient.id : 'pat_' + cleanPhone,
        patient_name: patient ? patient.name : 'Patient',
        doctor_id: doctorId,
        doctor_name: doctorName,
        appointment_id: lastApt ? lastApt.id : null,
        start_date: todayStr,
        duration_days: durationDays,
        followup_date: targetDateStr,
        status: 'scheduled',
        reason: 'Prescription Follow-up',
        notes: `Prescription reply received: "${rawText.substring(0, 100)}". Scheduled for ${durationDays} days.`,
        created_at: new Date(),
        updated_at: new Date()
      };
      mockDb.followups.unshift(followup);
    }

    return `✅ *Follow-up Schedule Registered*

Namaste ${patient ? patient.name : 'ji'}, aapka Prescription aur Follow-up Schedule *${targetDateStr}* (${durationDays} din baad) ke liye register kar diya gaya hai.

👨‍⚕️ Doctor: *${doctorName}*
📅 Scheduled Follow-up Date: *${targetDateStr}*

Vardan Hospital team aapko follow-up date se 1 din pehle automated WhatsApp reminder bhej degi. Swasth rahein! 🏥`;
  }

  /**
   * List Follow-ups by status & date filter
   */
  async listFollowups(hospitalId, { status = '', dateFilter = 'all' } = {}) {
    let list = mockDb.followups.filter(f => f.hospital_id === hospitalId);

    const todayStr = HospitalInfoService.getKolkataCurrentDateInfo().dateStr;
    const tomorrowDate = new Date(Date.now() + 86400000);
    const tomorrowStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(tomorrowDate);

    if (dateFilter === 'today') {
      list = list.filter(f => f.followup_date === todayStr);
    } else if (dateFilter === 'tomorrow') {
      list = list.filter(f => f.followup_date === tomorrowStr);
    } else if (dateFilter === 'upcoming') {
      list = list.filter(f => f.followup_date >= todayStr && (f.status === 'scheduled' || f.status === 'prescription_requested'));
    }

    if (status) {
      list = list.filter(f => f.status === status);
    }

    return list;
  }

  /**
   * Trigger Follow-up reminder
   */
  async triggerReminder(hospitalId, followupId) {
    const followup = mockDb.followups.find(f => f.hospital_id === hospitalId && f.id === followupId);
    if (!followup) return null;

    const patient = mockDb.patients.find(p => p.id === followup.patient_id);
    if (patient && patient.phone) {
      const text = `Namaste ${patient.name} ji.\n\nAapki dawa ka course / follow-up date kal *${followup.followup_date}* ko hai.\nDoctor se follow-up consultation ke liye appointment book karein?\n\n1. Appointment Book Karein\n2. Baad Mein\n3. Staff Se Baat Karein`;
      await WhatsAppService.sendText(patient.phone, text);
    }

    followup.status = 'reminded';
    followup.last_reminder_sent_at = new Date();
    followup.updated_at = new Date();

    return followup;
  }
}

module.exports = new FollowupService();
