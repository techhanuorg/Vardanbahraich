const { mockDb, run, all, syncMemoryCache } = require('../db');
const WhatsAppService = require('./WhatsAppService');
const HospitalInfoService = require('./HospitalInfoService');
const PatientService = require('./PatientService');

class ReminderScheduler {
  constructor() {
    this.intervalId = null;
  }

  /**
   * Start Cron Scheduler for Appointment Reminders
   */
  start(intervalMs = 3600000) { // Every 1 hour
    console.log('⏰ [ReminderScheduler] Starting Appointment Reminder Scheduler...');
    if (process.env.NODE_ENV !== 'test') {
      const runSafely = () => {
        this.checkAndSendReminders('hosp_techhanu_001').catch((err) => {
          console.error('❌ [ReminderScheduler Cron Error]', err.message);
          try {
            const AlertService = require('./AlertService');
            AlertService.notifyProblem({
              module: 'Reminder Scheduler',
              location: 'ReminderScheduler.js -> checkAndSendReminders',
              severity: 'ERROR',
              error: err,
              allowQueue: true
            }).catch(() => {});
          } catch (e) {}
        });
        try {
          const BackupService = require('./BackupService');
          BackupService.runDailyNightBackupIfDue('hosp_techhanu_001').catch(() => {});
        } catch (bkErr) {}
      };
      runSafely();
      this.intervalId = setInterval(runSafely, intervalMs);
      if (typeof this.intervalId.unref === 'function') {
        this.intervalId.unref();
      }
    }
  }

  /**
   * Stop Scheduler
   */
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      console.log('⏰ [ReminderScheduler] Stopped Reminder Scheduler.');
    }
  }

  /**
   * Get Tomorrow YYYY-MM-DD in Asia/Kolkata timezone
   */
  getKolkataTomorrowDateStr() {
    const kolkata = HospitalInfoService.getKolkataCurrentDateInfo();
    const tomorrow = new Date(kolkata.timestamp.getTime() + 86400000);
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(tomorrow);
  }

  /**
   * Check Appointments Scheduled for Tomorrow & Send Reminders without duplicates
   */
  async checkAndSendReminders(hospitalId = 'hosp_techhanu_001', options = {}) {
    const tomorrowStr = options.targetDateStr || this.getKolkataTomorrowDateStr();
    const minDelayMs = Number(options.minDelayMs ?? 2000);
    const maxDelayMs = Number(options.maxDelayMs ?? 4500);
    const batchSize = Number(options.batchSize ?? 5);
    const batchPauseMs = Number(options.batchPauseMs ?? 60000);

    let pendingAppointments = [];
    try {
      pendingAppointments = await all(
        `SELECT a.*, p.phone as resolved_patient_phone, p.consent_status as patient_consent
         FROM appointments a
         LEFT JOIN patients p ON a.patient_id = p.id
         WHERE a.hospital_id = ?
           AND a.appointment_date = ?
           AND a.status IN ('confirmed', 'scheduled')
           AND (a.reminder_sent IS NULL OR a.reminder_sent = 0)
         ORDER BY a.appointment_time ASC`,
        [hospitalId, tomorrowStr]
      );
    } catch (e) {
      pendingAppointments = mockDb.appointments.filter(
        (a) =>
          a.hospital_id === hospitalId &&
          a.appointment_date === tomorrowStr &&
          (a.status === 'confirmed' || a.status === 'scheduled') &&
          !a.reminder_sent
      );
    }

    if (pendingAppointments.length === 0) {
      console.log(`⏰ [ReminderScheduler] No pending reminders for IST date: ${tomorrowStr}`);
      return { processed: 0, sent: 0, deferred: 0, optedOut: 0, date: tomorrowStr };
    }

    console.log(`⏰ [ReminderScheduler Anti-Ban] Found ${pendingAppointments.length} appointments for tomorrow (${tomorrowStr}).`);

    let sentCount = 0;
    let deferredCount = 0;
    let optedOutCount = 0;

    for (let i = 0; i < pendingAppointments.length; i++) {
      const apt = pendingAppointments[i];
      const patient = mockDb.patients.find(
        (p) => p.id === apt.patient_id || (p.phone && apt.patient_id && p.phone.includes(apt.patient_id.replace('pat_', '')))
      );
      const phone = apt.resolved_patient_phone || patient?.phone || apt.patient_phone || '';
      if (!phone) continue;

      const optedOut = apt.patient_consent === 'opted_out' || (await PatientService.isOptedOut(hospitalId, phone));
      if (optedOut) {
        optedOutCount++;
        continue;
      }

      const quota = await WhatsAppService.getDailyQuotaStatus(hospitalId, options.dailyCap);
      if (quota.remaining <= 0) {
        deferredCount = pendingAppointments.length - i;
        console.warn(`⚠️ [ReminderScheduler] Daily WA cap (${quota.dailyCap}) reached. Deferring ${deferredCount} reminders.`);
        break;
      }

      const timeStr = String(apt.appointment_time || '10:00').substring(0, 5);
      const text = `Namaste ${apt.patient_name || 'ji'},\n\nAapki *Vardan Hospital Bahraich* me *${apt.doctor_name || 'Doctor'}* ke saath appointment kal *${timeStr}* par hai.\n\nCode: *${apt.appointment_code}*\n📍 Address: RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich\n\nAgar samay badalna ho to reply karein. Updates band karne ke liye STOP likhein.`;

      const sendRes = options.senderFn
        ? await options.senderFn(phone, text, apt)
        : await WhatsAppService.sendText(phone, text, {
            isReminder: true,
            hospitalId,
            respectOptOut: true,
            dailyCap: options.dailyCap
          });

      if (sendRes?.status === 'quota_exceeded') {
        deferredCount = pendingAppointments.length - i;
        break;
      }

      if (sendRes?.success || sendRes?.status === 'sent' || sendRes?.status === 'queued') {
        const nowIso = new Date().toISOString();
        try {
          await run(
            `UPDATE appointments SET reminder_sent = 1, reminder_sent_at = ? WHERE id = ? AND hospital_id = ?`,
            [nowIso, apt.id, hospitalId]
          );
        } catch (err) {}

        const memApt = mockDb.appointments.find((a) => a.id === apt.id);
        if (memApt) {
          memApt.reminder_sent = 1;
          memApt.reminder_sent_at = nowIso;
        }
        sentCount++;
      }

      if (sentCount > 0 && i < pendingAppointments.length - 1) {
        if (sentCount % batchSize === 0 && batchPauseMs > 0) {
          await new Promise((r) => setTimeout(r, batchPauseMs));
        } else if (maxDelayMs > 0) {
          const jitter = Math.floor(Math.random() * Math.max(1, maxDelayMs - minDelayMs + 1)) + minDelayMs;
          await new Promise((r) => setTimeout(r, jitter));
        }
      }
    }

    syncMemoryCache('appointments');
    return {
      processed: pendingAppointments.length,
      sent: sentCount,
      deferred: deferredCount,
      optedOut: optedOutCount,
      date: tomorrowStr
    };
  }
}

module.exports = new ReminderScheduler();
