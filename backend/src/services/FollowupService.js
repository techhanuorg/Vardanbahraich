const { mockDb } = require('../db');
const WhatsAppService = require('./WhatsAppService');

class FollowupService {
  /**
   * Schedule medication course follow-up
   */
  async scheduleFollowup(hospitalId, { patientId, doctorId, appointmentId = null, durationDays = 10, startDate = null, reason = 'Medication Course Complete' }) {
    const start = startDate ? new Date(startDate) : new Date();
    const duration = parseInt(durationDays, 10);

    const followupDate = new Date(start);
    followupDate.setDate(followupDate.getDate() + duration);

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
      start_date: start.toISOString().split('T')[0],
      duration_days: duration,
      followup_date: followupDate.toISOString().split('T')[0],
      status: 'scheduled',
      reason,
      notes: `Configured for ${duration} days course`,
      created_at: new Date(),
      updated_at: new Date()
    };

    mockDb.followups.unshift(newFollowup);
    return newFollowup;
  }

  /**
   * List Follow-ups by status & date filter
   */
  async listFollowups(hospitalId, { status = '', dateFilter = 'all' } = {}) {
    let list = mockDb.followups.filter(f => f.hospital_id === hospitalId);

    const todayStr = new Date().toISOString().split('T')[0];
    const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split('T')[0];

    if (dateFilter === 'today') {
      list = list.filter(f => f.followup_date === todayStr);
    } else if (dateFilter === 'tomorrow') {
      list = list.filter(f => f.followup_date === tomorrowStr);
    } else if (dateFilter === 'upcoming') {
      list = list.filter(f => f.followup_date >= todayStr && f.status === 'scheduled');
    }

    if (status) {
      list = list.filter(f => f.status === status);
    }

    return list;
  }

  /**
   * Manually or automatically trigger Follow-up reminder
   */
  async triggerReminder(hospitalId, followupId) {
    const followup = mockDb.followups.find(f => f.hospital_id === hospitalId && f.id === followupId);
    if (!followup) return null;

    const patient = mockDb.patients.find(p => p.id === followup.patient_id);
    if (patient && patient.phone) {
      const text = `Namaste ${patient.name} ji.\n\nAapki dawa ka course kal poora ho raha hai.\nDoctor se follow-up ke liye appointment lena chahenge?\n\n1. Appointment Book Karein\n2. Baad Mein\n3. Staff Se Baat Karein`;
      await WhatsAppService.sendText(patient.phone, text);
    }

    followup.status = 'reminded';
    followup.last_reminder_sent_at = new Date();
    followup.updated_at = new Date();

    return followup;
  }
}

module.exports = new FollowupService();
