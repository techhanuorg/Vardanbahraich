const { mockDb, run, get, all, syncMemoryCache } = require('../db');
const WhatsAppService = require('./WhatsAppService');
const HospitalInfoService = require('./HospitalInfoService');
const DoctorService = require('./DoctorService');

class FollowupService {
  /**
   * Schedule medication course / prescription follow-up (Manual Reception or Automated System)
   */
  async scheduleFollowup(hospitalId, {
    patientId = null,
    patientName: directPatientName = null,
    patientPhone: directPatientPhone = null,
    doctorId = null,
    appointmentId = null,
    durationDays = 7,
    followupDate = null,
    startDate = null,
    reason = 'Doctor Visit Prescription Review',
    notes = '',
    sendWhatsAppRequest = false
  }) {
    const kolkataInfo = HospitalInfoService.getKolkataCurrentDateInfo();
    const todayStr = kolkataInfo.dateStr;

    let targetFollowupDateStr = followupDate;

    if (!targetFollowupDateStr) {
      const start = startDate ? new Date(startDate) : new Date();
      const duration = parseInt(durationDays, 10) || 7;
      const target = new Date(start.getTime() + (duration * 86400000));
      targetFollowupDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(target);
    }

    let resolvedPatientId = patientId;
    let resolvedPatientName = directPatientName;
    let resolvedPatientPhone = directPatientPhone ? String(directPatientPhone).replace(/[^\d]/g, '') : '';

    // 1. Resolve Patient
    if (resolvedPatientId) {
      try {
        const pRow = await get('SELECT * FROM patients WHERE id = ? AND hospital_id = ?', [resolvedPatientId, hospitalId]);
        if (pRow) {
          resolvedPatientName = pRow.name;
          resolvedPatientPhone = pRow.phone || resolvedPatientPhone;
        }
      } catch (e) {}
      if (!resolvedPatientName) {
        const memP = mockDb.patients.find(p => p.hospital_id === hospitalId && p.id === resolvedPatientId);
        if (memP) {
          resolvedPatientName = memP.name;
          resolvedPatientPhone = memP.phone || resolvedPatientPhone;
        }
      }
    } else if (resolvedPatientName) {
      // Manual creation without existing patientId
      try {
        const PatientService = require('./PatientService');
        const createdP = await PatientService.createPatient(hospitalId, {
          name: resolvedPatientName.trim(),
          phone: resolvedPatientPhone || '',
          age: 30,
          gender: 'Male',
          source: 'manual_followup'
        });
        if (createdP?.patient?.id) {
          resolvedPatientId = createdP.patient.id;
        }
      } catch (pe) {
        resolvedPatientId = 'pat_' + Date.now();
      }
    }

    if (!resolvedPatientId) resolvedPatientId = 'pat_' + Date.now();
    if (!resolvedPatientName) resolvedPatientName = 'Valued Patient';

    // 2. Resolve Doctor
    let resolvedDoctorId = doctorId || 'doc_naseeb_ali';
    let resolvedDoctorName = 'Dr. Naseeb Ali';
    try {
      const liveDocs = await DoctorService.listDoctors(hospitalId, {});
      const doc = liveDocs.find(d => d.id === doctorId) || liveDocs[0];
      if (doc) {
        resolvedDoctorId = doc.id;
        resolvedDoctorName = doc.name;
      }
    } catch (e) {
      const memDoc = mockDb.doctors.find(d => d.id === doctorId) || mockDb.doctors[0];
      if (memDoc) {
        resolvedDoctorId = memDoc.id;
        resolvedDoctorName = memDoc.name;
      }
    }

    const followupId = 'fol_' + Date.now() + Math.floor(Math.random() * 100);
    const newFollowup = {
      id: followupId,
      hospital_id: hospitalId,
      patient_id: resolvedPatientId,
      patient_name: resolvedPatientName,
      phone: resolvedPatientPhone,
      doctor_id: resolvedDoctorId,
      doctor_name: resolvedDoctorName,
      appointment_id: appointmentId,
      start_date: todayStr,
      duration_days: parseInt(durationDays, 10) || 7,
      scheduled_date: targetFollowupDateStr,
      followup_date: targetFollowupDateStr,
      status: 'scheduled',
      reason: reason || 'Prescription Review',
      notes: notes || `Configured for follow-up on ${targetFollowupDateStr}`,
      created_at: new Date().toISOString()
    };

    // 3. Persist in SQLite
    try {
      await run(
        `INSERT INTO followups (id, hospital_id, patient_id, patient_name, phone, doctor_id, appointment_id, scheduled_date, start_date, duration_days, followup_date, status, reason, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [
          newFollowup.id,
          hospitalId,
          newFollowup.patient_id,
          newFollowup.patient_name,
          newFollowup.phone || '',
          newFollowup.doctor_id,
          newFollowup.appointment_id || null,
          targetFollowupDateStr,
          newFollowup.start_date,
          newFollowup.duration_days,
          newFollowup.followup_date,
          newFollowup.status,
          newFollowup.reason,
          newFollowup.notes
        ]
      );
    } catch (dbErr) {
      console.warn('[FollowupService.scheduleFollowup DB error]', dbErr.message);
    }

    mockDb.followups.unshift(newFollowup);
    syncMemoryCache();

    // 4. Trigger WhatsApp Prescription / Follow-up Request if requested
    if (sendWhatsAppRequest && resolvedPatientPhone) {
      await this.requestPrescriptionFollowup(hospitalId, {
        patientId: resolvedPatientId,
        doctorId: resolvedDoctorId,
        appointmentId,
        phone: resolvedPatientPhone
      });
    }

    return newFollowup;
  }

  /**
   * Update existing follow-up (Date, Status, Notes)
   */
  async updateFollowup(hospitalId, followupId, { followupDate, status, notes, reason }) {
    try {
      await run(
        `UPDATE followups 
         SET followup_date = COALESCE(?, followup_date), 
             status = COALESCE(?, status), 
             notes = COALESCE(?, notes), 
             reason = COALESCE(?, reason) 
         WHERE id = ? AND hospital_id = ?`,
        [followupDate || null, status || null, notes || null, reason || null, followupId, hospitalId]
      );
    } catch (dbErr) {
      console.warn('[FollowupService.updateFollowup DB Error]', dbErr.message);
    }

    const followup = mockDb.followups.find(f => f.hospital_id === hospitalId && f.id === followupId);
    if (followup) {
      if (followupDate) followup.followup_date = followupDate;
      if (status) followup.status = status;
      if (notes) followup.notes = notes;
      if (reason) followup.reason = reason;
      followup.updated_at = new Date();
    }
    syncMemoryCache();

    return followup || { id: followupId, status, followup_date: followupDate };
  }

  /**
   * Automated WhatsApp Prescription & Follow-up Request (Triggered after visit)
   */
  async requestPrescriptionFollowup(hospitalId, { patientId, doctorId = null, appointmentId = null, phone = null }) {
    let targetPhone = phone;
    let patientName = 'Patient';

    try {
      const pRow = await get('SELECT * FROM patients WHERE id = ? OR phone = ?', [patientId, phone]);
      if (pRow) {
        targetPhone = targetPhone || pRow.phone;
        patientName = pRow.name;
      }
    } catch (e) {}

    if (!targetPhone) {
      const memP = mockDb.patients.find(p => p.id === patientId || p.phone === phone);
      if (memP) {
        targetPhone = memP.phone;
        patientName = memP.name;
      }
    }

    if (!targetPhone) return null;

    let doctorName = 'Dr. Naseeb Ali';
    try {
      const dRow = await get('SELECT name FROM doctors WHERE id = ?', [doctorId]);
      if (dRow) doctorName = dRow.name;
    } catch (e) {}

    const text = `🏥 *Vardan Hospital Bahraich - Doctor Visit Completed*

Namaste ${patientName} ji! Vardan Hospital mein aapke visit ke liye dhanyawad.

📋 Kripya doctor dwara diye gaye *Parcha / Prescription* ki photo ya follow-up tarikh (e.g. "7 din baad", "10 Oct") yahan reply karein.

Hum aapka Follow-up Schedule register kar denge taaki aapko sahi samay par reminder mil sake.`;

    try {
      await WhatsAppService.sendText(targetPhone, text);
    } catch (wpErr) {
      console.warn('[WhatsApp Prescription Request Error]', wpErr.message);
    }

    // Update or insert prescription_requested record in SQLite and memory
    let existingFollowup = null;
    try {
      existingFollowup = await get(
        `SELECT * FROM followups WHERE (patient_id = ? OR phone = ?) AND hospital_id = ? AND status IN ('scheduled', 'prescription_requested') LIMIT 1`,
        [patientId, targetPhone, hospitalId]
      );
      if (existingFollowup) {
        await run(
          `UPDATE followups SET status = 'prescription_requested', notes = 'WhatsApp Prescription Request Sent' WHERE id = ?`,
          [existingFollowup.id]
        );
      } else {
        const folId = 'fol_' + Date.now() + Math.floor(Math.random() * 100);
        const todayStr = HospitalInfoService.getKolkataCurrentDateInfo().dateStr;
        await run(
          `INSERT INTO followups (id, hospital_id, patient_id, patient_name, phone, doctor_id, appointment_id, scheduled_date, start_date, duration_days, followup_date, status, reason, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 7, ?, 'prescription_requested', 'WhatsApp Prescription Request', 'WhatsApp Prescription Request Sent', datetime('now'))`,
          [folId, hospitalId, patientId, patientName, targetPhone, doctorId || 'doc_naseeb_ali', appointmentId || null, todayStr, todayStr, todayStr]
        );
        existingFollowup = {
          id: folId,
          hospital_id: hospitalId,
          patient_id: patientId,
          patient_name: patientName,
          phone: targetPhone,
          doctor_id: doctorId || 'doc_naseeb_ali',
          doctor_name: doctorName,
          appointment_id: appointmentId || null,
          scheduled_date: todayStr,
          start_date: todayStr,
          duration_days: 7,
          followup_date: todayStr,
          status: 'prescription_requested',
          reason: 'WhatsApp Prescription Request',
          notes: 'WhatsApp Prescription Request Sent',
          created_at: new Date().toISOString()
        };
      }
    } catch (e) {
      console.warn('[FollowupService.requestPrescriptionFollowup DB Warning]', e.message);
    }

    let memFollowup = mockDb.followups.find(
      (f) => f.hospital_id === hospitalId && (f.patient_id === patientId || f.phone === targetPhone) && (f.status === 'scheduled' || f.status === 'prescription_requested')
    );
    if (memFollowup) {
      memFollowup.status = 'prescription_requested';
      memFollowup.notes = 'WhatsApp Prescription Request Sent';
      memFollowup.updated_at = new Date();
    } else if (existingFollowup) {
      mockDb.followups.unshift(existingFollowup);
    }
    syncMemoryCache('followups');

    return existingFollowup || memFollowup || { patient_id: patientId, phone: targetPhone, status: 'prescription_requested' };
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
    let patient = null;
    try {
      patient = await get('SELECT * FROM patients WHERE hospital_id = ? AND phone = ?', [hospitalId, cleanPhone]);
    } catch (e) {}
    if (!patient) {
      patient = mockDb.patients.find(
        p => p.hospital_id === hospitalId && (p.phone === cleanPhone || p.phone === '91' + cleanPhone || p.phone === '+' + cleanPhone)
      );
    }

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

    // Find last appointment or first active doctor for doctor info
    let doctorId = 'doc_naseeb_ali';
    let doctorName = 'Dr. Naseeb Ali';
    try {
      const lastApt = await get('SELECT doctor_id, doctor_name FROM appointments WHERE hospital_id = ? AND (patient_id = ? OR notes LIKE ?) ORDER BY appointment_date DESC LIMIT 1', [hospitalId, patient?.id || '', `%${cleanPhone}%`]);
      if (lastApt) {
        doctorId = lastApt.doctor_id;
        doctorName = lastApt.doctor_name;
      } else {
        const firstDoc = await get('SELECT id, name FROM doctors WHERE hospital_id = ? AND status = ? LIMIT 1', [hospitalId, 'active']);
        if (firstDoc) {
          doctorId = firstDoc.id;
          doctorName = firstDoc.name;
        }
      }
    } catch (e) {}

    const followupId = 'fol_' + Date.now() + Math.floor(Math.random() * 100);
    const followup = {
      id: followupId,
      hospital_id: hospitalId,
      patient_id: patient ? patient.id : 'pat_' + cleanPhone,
      patient_name: patient ? patient.name : 'Patient',
      phone: cleanPhone,
      doctor_id: doctorId,
      doctor_name: doctorName,
      start_date: todayStr,
      duration_days: durationDays,
      followup_date: targetDateStr,
      status: 'scheduled',
      reason: 'Prescription Follow-up',
      notes: `Prescription reply received: "${rawText.substring(0, 100)}". Scheduled for ${durationDays} days.`,
      created_at: new Date().toISOString()
    };

    try {
      await run(
        `INSERT INTO followups (id, hospital_id, patient_id, patient_name, phone, doctor_id, scheduled_date, start_date, duration_days, followup_date, status, reason, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [followup.id, hospitalId, followup.patient_id, followup.patient_name, cleanPhone, doctorId, targetDateStr, todayStr, durationDays, targetDateStr, 'scheduled', followup.reason, followup.notes]
      );
    } catch (dbErr) {
      console.warn('[FollowupService.processPrescriptionReply DB error]', dbErr.message);
    }

    mockDb.followups.unshift({ ...followup, scheduled_date: targetDateStr });
    syncMemoryCache('followups');

    return `✅ *Follow-up Schedule Registered*

Namaste ${patient ? patient.name : 'ji'}, aapka Prescription aur Follow-up Schedule *${targetDateStr}* (${durationDays} din baad) ke liye register kar diya gaya hai.

👨‍⚕️ Doctor: *${doctorName}*
📅 Scheduled Follow-up Date: *${targetDateStr}*

Vardan Hospital team aapko follow-up date se 1 din pehle automated WhatsApp reminder bhej degi. Swasth rahein! 🏥`;
  }

  /**
   * List Follow-ups by status & date filter (SQLite backed)
   */
  async listFollowups(hospitalId, { status = '', dateFilter = 'all' } = {}) {
    let list = [];
    try {
      let sql = `
        SELECT f.*, 
               COALESCE(f.patient_name, p.name, 'Patient') as patient_name,
               COALESCE(f.phone, p.phone, '') as patient_phone,
               COALESCE(d.name, 'Dr. Naseeb Ali') as doctor_name
        FROM followups f
        LEFT JOIN patients p ON f.patient_id = p.id
        LEFT JOIN doctors d ON f.doctor_id = d.id
        WHERE f.hospital_id = ?
      `;
      const params = [hospitalId];
      if (status) {
        sql += ' AND f.status = ?';
        params.push(status);
      }
      sql += ' ORDER BY f.followup_date ASC, f.created_at DESC';
      list = await all(sql, params);
    } catch (e) {
      console.warn('[FollowupService.listFollowups SQLite Error]', e.message);
      list = mockDb.followups.filter(f => f.hospital_id === hospitalId);
    }

    if (!list || list.length === 0) {
      list = mockDb.followups.filter(f => f.hospital_id === hospitalId);
    }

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
   * Trigger Follow-up reminder via WhatsApp
   */
  async triggerReminder(hospitalId, followupId) {
    let followup = null;
    try {
      followup = await get(
        `SELECT f.*, 
                COALESCE(f.patient_name, p.name, 'Patient') as patient_name,
                COALESCE(f.phone, p.phone, '') as patient_phone
         FROM followups f 
         LEFT JOIN patients p ON f.patient_id = p.id 
         WHERE f.id = ? AND f.hospital_id = ?`,
        [followupId, hospitalId]
      );
    } catch (e) {}

    if (!followup) {
      followup = mockDb.followups.find(f => f.hospital_id === hospitalId && f.id === followupId);
    }
    if (!followup) return null;

    const targetPhone = followup.phone || followup.patient_phone;
    const name = followup.patient_name || 'Patient';

    if (targetPhone) {
      const text = `🏥 *Vardan Hospital Bahraich - Follow-up Reminder*

Namaste ${name} ji,

Aapka doctor follow-up checkup kal *${followup.followup_date}* ko scheduled hai.

Kripya doctor consultation ke liye apna samay confirm karein:
1. Appointment Book Karein
2. Baad Mein
3. Hospital Staff Se Baat Karein

(Aap *1* reply karke turant appointment slot book kar sakte hain)`;

      try {
        await WhatsAppService.sendText(targetPhone, text);
      } catch (err) {
        console.warn('[FollowupService.triggerReminder WhatsApp Error]', err.message);
      }
    }

    try {
      await run(`UPDATE followups SET status = 'reminded' WHERE id = ? AND hospital_id = ?`, [followupId, hospitalId]);
    } catch (e) {}

    const mem = mockDb.followups.find(f => f.id === followupId);
    if (mem) {
      mem.status = 'reminded';
      mem.last_reminder_sent_at = new Date();
    }
    syncMemoryCache();

    return followup;
  }
}

module.exports = new FollowupService();
