const { mockDb } = require('../db');
const WhatsAppService = require('./WhatsAppService');

class ReminderScheduler {
  constructor() {
    this.intervalId = null;
  }

  /**
   * Start Cron Scheduler for Appointment Reminders
   */
  start(intervalMs = 3600000) { // Every 1 hour
    console.log('⏰ [ReminderScheduler] Starting Appointment Reminder Scheduler...');
    // Run immediately once on server boot
    this.checkAndSendReminders('hosp_techhanu_001');

    // Run periodically
    this.intervalId = setInterval(() => {
      this.checkAndSendReminders('hosp_techhanu_001');
    }, intervalMs);
  }

  /**
   * Stop Scheduler
   */
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      console.log('⏰ [ReminderScheduler] Stopped Reminder Scheduler.');
    }
  }

  /**
   * Check Appointments Scheduled for Tomorrow & Send Reminders without duplicates
   */
  async checkAndSendReminders(hospitalId) {
    const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split('T')[0];

    const pendingAppointments = mockDb.appointments.filter(a => 
      a.hospital_id === hospitalId &&
      a.appointment_date === tomorrowStr &&
      a.status === 'confirmed' &&
      !a.reminder_sent
    );

    if (pendingAppointments.length === 0) {
      console.log(`⏰ [ReminderScheduler] No pending reminders for date: ${tomorrowStr}`);
      return;
    }

    console.log(`⏰ [ReminderScheduler] Found ${pendingAppointments.length} appointments for tomorrow (${tomorrowStr}). Sending reminders...`);

    for (const apt of pendingAppointments) {
      const patient = mockDb.patients.find(p => p.id === apt.patient_id || p.phone.includes(apt.patient_id.replace('pat_', '')));
      const phone = patient ? patient.phone : (apt.patient_phone || '');

      if (phone) {
        const text = `Namaste ${apt.patient_name} ji,\n\naapki **Vardan Hospital** me **${apt.doctor_name}** ke saath appointment kal **${apt.appointment_time.substring(0, 5)}** par hai.\n\nCode: *${apt.appointment_code}*\n📍 Address: RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich\n\nAgar appointment confirm/change karna hai to reply karein.`;

        console.log(`⏰ [ReminderScheduler] Sending reminder -> ${phone} (Apt: ${apt.appointment_code})`);
        await WhatsAppService.sendText(phone, text);

        apt.reminder_sent = true;
        apt.reminder_sent_at = new Date().toISOString();
      }
    }
  }
}

module.exports = new ReminderScheduler();
