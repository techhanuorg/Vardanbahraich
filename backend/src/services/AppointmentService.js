const { query, run, get, all, syncMemoryCache, mockDb } = require('../db');
const PatientService = require('./PatientService');
const DoctorService = require('./DoctorService');
const WhatsAppService = require('./WhatsAppService');
const HospitalInfoService = require('./HospitalInfoService');
const TokenImageService = require('./TokenImageService');

// In-Memory Mutex Lock Queue per (doctorId + date) to guarantee atomic slot lock & token increment
const slotDateLocks = new Map();

async function acquireLock(lockKey) {
  let releaseLock;
  const currentLock = new Promise((resolve) => {
    releaseLock = resolve;
  });

  const previousLock = slotDateLocks.get(lockKey) || Promise.resolve();
  slotDateLocks.set(lockKey, previousLock.then(() => currentLock));

  await previousLock;
  return releaseLock;
}

/**
 * Format current timestamp strictly in Asia/Kolkata (+05:30)
 */
function getKolkataTimestampIso(dateObj = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(dateObj);
  const getPart = (t) => parts.find((p) => p.type === t)?.value || '00';
  return `${getPart('year')}-${getPart('month')}-${getPart('day')}T${getPart('hour')}:${getPart('minute')}:${getPart('second')}+05:30`;
}

/**
 * Normalize time strings ('10:00', '10:00 AM', '02:30 PM', '10:00:00') into canonical 'HH:MM:00'
 */
function normalizeTimeSlot(rawTime = '10:00:00') {
  const s = String(rawTime || '10:00:00').trim().toUpperCase();
  const ampmMatch = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/);
  if (ampmMatch) {
    let h = parseInt(ampmMatch[1], 10);
    const m = ampmMatch[2];
    const sec = ampmMatch[3] || '00';
    if (ampmMatch[4] === 'PM' && h < 12) h += 12;
    if (ampmMatch[4] === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${m}:${sec}`;
  }
  const hmsMatch = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (hmsMatch) {
    const h = String(parseInt(hmsMatch[1], 10)).padStart(2, '0');
    const m = hmsMatch[2];
    const sec = hmsMatch[3] || '00';
    return `${h}:${m}:${sec}`;
  }
  return '10:00:00';
}

class AppointmentService {
  /**
   * Extract integer token sequence from integer or formatted token string
   */
  parseTokenSeq(tokenVal) {
    if (typeof tokenVal === 'number' && !Number.isNaN(tokenVal)) return tokenVal;
    if (!tokenVal) return 0;
    const match = String(tokenVal).match(/\d+/);
    return match ? parseInt(match[0], 10) : 0;
  }

  /**
   * Generate time slots for a doctor on a specific IST date.
   * By default returns available slots; when includeBooked=true returns all slots with available:true/false.
   */
  async getAvailableSlots(hospitalId, doctorId, dateStr, { includeBooked = false, skipPastFilter = false } = {}) {
    const doctor = await DoctorService.getDoctorById(hospitalId, doctorId);
    if (!doctor) return [];

    const hours = doctor.available_hours || { start: '09:00', end: '22:00', slot_duration_mins: 30 };
    const duration = Math.max(10, Number(hours.slot_duration_mins || 30));

    const slots = [];
    const [startH, startM] = (hours.start || '09:00').split(':').map(Number);
    let [endH, endM] = (hours.end || '20:00').split(':').map(Number);

    if (endH > 22 || (endH === 22 && endM > 0)) {
      endH = 22;
      endM = 0;
    }

    const kolkataNow = HospitalInfoService.getKolkataCurrentDateInfo();
    const isToday = dateStr === kolkataNow.dateStr;
    const kolkataTime = HospitalInfoService.getKolkataCurrentTimeInfo();
    const minAllowedMinutes = isToday && !skipPastFilter ? kolkataTime.totalMinutes + 5 : 0;

    let curr = new Date(2026, 0, 1, startH, startM);
    const end = new Date(2026, 0, 1, endH, endM);

    let bookedSlots = [];
    try {
      const bookedRows = await all(
        `SELECT appointment_time FROM appointments
         WHERE hospital_id = ? AND doctor_id = ? AND appointment_date = ?
           AND LOWER(COALESCE(status, 'confirmed')) NOT IN ('cancelled', 'rejected')`,
        [hospitalId, doctorId, dateStr]
      );
      bookedSlots = bookedRows.map((a) => normalizeTimeSlot(a.appointment_time).substring(0, 5));
    } catch (e) {
      bookedSlots = mockDb.appointments
        .filter(
          (a) =>
            a.hospital_id === hospitalId &&
            a.doctor_id === doctorId &&
            a.appointment_date === dateStr &&
            !['cancelled', 'rejected'].includes(String(a.status || '').toLowerCase())
        )
        .map((a) => normalizeTimeSlot(a.appointment_time).substring(0, 5));
    }

    while (curr <= end) {
      const timeString = `${String(curr.getHours()).padStart(2, '0')}:${String(curr.getMinutes()).padStart(2, '0')}`;
      const hourNum = curr.getHours();
      const slotTotalMinutes = hourNum * 60 + curr.getMinutes();

      if (isToday && !skipPastFilter && slotTotalMinutes < minAllowedMinutes) {
        curr.setMinutes(curr.getMinutes() + duration);
        continue;
      }

      if (hourNum <= 22) {
        const isBooked = bookedSlots.includes(timeString);
        if (!isBooked || includeBooked) {
          slots.push({
            time: timeString + ':00',
            available: !isBooked,
            isBooked,
            formattedTime: curr.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
          });
        }
      }

      curr.setMinutes(curr.getMinutes() + duration);
    }

    return slots;
  }

  /**
   * Book Appointment with strict double-booking prevention (ALL sources),
   * IST midnight-reset per-doctor Token # generation inside transaction,
   * Family Member tracking, and auto PNG Token Slip WhatsApp delivery.
   */
  async bookAppointment(
    hospitalId,
    {
      patientId,
      patientName: directPatientName,
      patientPhone: directPatientPhone,
      patientRelation = 'Self',
      patientMemberName = '',
      age = null,
      gender = null,
      doctorId,
      appointmentDate,
      appointmentTime,
      notes = '',
      bookingSource = 'whatsapp',
      skipTokenImage = false,
      senderFn = null
    }
  ) {
    const targetDate = appointmentDate || HospitalInfoService.getKolkataCurrentDateInfo().dateStr;
    const normalizedTime = normalizeTimeSlot(appointmentTime || '10:00:00');
    const timePrefix = normalizedTime.substring(0, 5);

    // 1. Verify doctor exists
    let doctor = await DoctorService.getDoctorById(hospitalId, doctorId);
    if (!doctor) {
      const activeDocs = await DoctorService.listDoctors(hospitalId);
      if (activeDocs && activeDocs.length > 0) {
        doctor = activeDocs[0];
        doctorId = doctor.id;
      } else {
        throw { statusCode: 404, code: 'DOCTOR_NOT_FOUND', message: 'Selected doctor was not found' };
      }
    }

    // 2. Resolve Patient & Family Member info
    let patientName = String(patientMemberName || directPatientName || '').trim();
    let patientPhone = String(directPatientPhone || '').trim();
    let patientAge = age || null;
    let patientGender = gender || '';
    let resolvedPatientId = patientId;

    if (!resolvedPatientId && patientPhone) {
      const foundPat = await PatientService.findByPhone(hospitalId, patientPhone).catch(() => null);
      if (foundPat) {
        resolvedPatientId = foundPat.id;
        if (!patientName) patientName = foundPat.name;
        if (!patientAge && foundPat.age) patientAge = foundPat.age;
        if (!patientGender && foundPat.gender) patientGender = foundPat.gender;
      } else {
        const created = await PatientService.createPatient(hospitalId, {
          name: patientName || 'Valued Patient',
          phone: patientPhone,
          age: patientAge,
          gender: patientGender || null,
          relation: patientRelation || 'Self',
          source: bookingSource || 'direct'
        }).catch(() => null);
        resolvedPatientId = created?.patient?.id || 'pat_' + Date.now();
      }
    }

    if ((!patientName || !patientAge || !patientGender) && resolvedPatientId) {
      const patientProfile = await PatientService.getPatientProfile(hospitalId, resolvedPatientId);
      if (!patientName) patientName = patientProfile?.patient?.name || 'Valued Patient';
      if (!patientPhone) patientPhone = patientProfile?.patient?.phone || '';
      if (!patientAge && patientProfile?.patient?.age) patientAge = patientProfile.patient.age;
      if (!patientGender && patientProfile?.patient?.gender) patientGender = patientProfile.patient.gender;
    }
    if (!patientName) patientName = 'Valued Patient';
    if (!resolvedPatientId) resolvedPatientId = 'pat_' + Date.now();

    const cleanRelation = String(patientRelation || 'Self').trim() || 'Self';
    const memberDisplayName = String(patientMemberName || patientName).trim();

    if (patientPhone) {
      await PatientService.upsertFamilyMember(hospitalId, {
        phone: patientPhone,
        member_name: memberDisplayName,
        relation: cleanRelation,
        age: age || null,
        gender: gender || null
      }).catch(() => {});
    }

    // 3. Serialize booking for same (doctorId, targetDate) and wrap slot lock + token calc in SQLite transaction
    const releaseLock = await acquireLock(`${doctorId}_${targetDate}`);
    let nextTokenNum = 1;
    let txBegan = false;

    try {
      try {
        await run('BEGIN IMMEDIATE');
        txBegan = true;
      } catch (txErr) {
        txBegan = false;
      }

      // Strict double-booking check across BOTH frontend & WhatsApp
      const existing = await get(
        `SELECT id, token_number, patient_name, appointment_time FROM appointments
         WHERE doctor_id = ? AND appointment_date = ?
           AND substr(appointment_time, 1, 5) = ?
           AND LOWER(COALESCE(status, 'confirmed')) NOT IN ('cancelled', 'rejected')
         LIMIT 1`,
        [doctorId, targetDate, timePrefix]
      );

      if (existing) {
        if (txBegan) {
          await run('ROLLBACK').catch(() => {});
          txBegan = false;
        }
        let alternativeSlots = await this.getAvailableSlots(hospitalId, doctorId, targetDate);
        if (alternativeSlots.length === 0) {
          alternativeSlots = await this.getAvailableSlots(hospitalId, doctorId, targetDate, { skipPastFilter: true });
        }
        const err = new Error(
          `Slot ${normalizedTime.substring(0, 5)} with ${doctor.name} on ${targetDate} is already booked. Please choose an available slot.`
        );
        err.statusCode = 409;
        err.code = 'APPOINTMENT_SLOT_TAKEN';
        err.alternativeSlots = alternativeSlots.slice(0, 6);
        throw err;
      }

      // Compute atomic per-doctor + IST-date Token # inside transaction (resets at 12:00 AM IST naturally)
      const tokenRow = await get(
        `SELECT COALESCE(MAX(CAST(REPLACE(REPLACE(COALESCE(token_number, '0'), 'TOKEN #', ''), '#', '') AS INTEGER)), 0) + 1 AS next_token
         FROM appointments
         WHERE doctor_id = ? AND appointment_date = ?
           AND LOWER(COALESCE(status, 'confirmed')) NOT IN ('cancelled', 'rejected')`,
        [doctorId, targetDate]
      );
      nextTokenNum = Number(tokenRow?.next_token || 1);

      const appointmentCode = 'HSP-' + Math.floor(10000 + Math.random() * 90000);
      const appointmentId = 'apt_' + Date.now() + '_' + Math.floor(Math.random() * 1000);

      await run(
        `INSERT INTO appointments (
           id, hospital_id, appointment_code, token_number, patient_id, patient_name,
           doctor_id, doctor_name, department_id, appointment_date, appointment_time,
           status, queue_status, near_turn_alert_sent, feedback_requested,
           patient_relation, patient_member_name, booking_source, notes
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)`,
        [
          appointmentId,
          hospitalId,
          appointmentCode,
          nextTokenNum,
          resolvedPatientId,
          memberDisplayName,
          doctorId,
          doctor.name,
          doctor.department_id || 'dept_genmed',
          targetDate,
          normalizedTime,
          'confirmed',
          'waiting',
          cleanRelation,
          memberDisplayName,
          bookingSource,
          notes || 'Booked via Vardan Hospital System'
        ]
      );

      if (txBegan) {
        await run('COMMIT');
        txBegan = false;
      }
      syncMemoryCache('appointments');

      const newAppointment = {
        id: appointmentId,
        hospital_id: hospitalId,
        appointment_code: appointmentCode,
        token_number: nextTokenNum,
        patient_id: resolvedPatientId,
        patient_name: memberDisplayName,
        patient_phone: patientPhone,
        patient_relation: cleanRelation,
        patient_member_name: memberDisplayName,
        doctor_id: doctorId,
        doctor_name: doctor.name,
        department_id: doctor.department_id || 'dept_genmed',
        appointment_date: targetDate,
        appointment_time: normalizedTime,
        status: 'confirmed',
        queue_status: 'waiting',
        near_turn_alert_sent: 0,
        feedback_requested: 0,
        booking_source: bookingSource,
        notes: notes || 'Booked via Vardan Hospital System'
      };

      // 4. Generate & send PNG Token Slip on WhatsApp gracefully
      let tokenImageStatus = 'skipped';
      let tokenImageSent = false;
      if (!skipTokenImage && patientPhone) {
        try {
          const deptObj = mockDb.departments.find((dep) => dep.id === doctor.department_id);
          const deptName = deptObj?.name || doctor.specialization || 'General Medicine';
          const pngBuffer = await TokenImageService.generateTokenSlipPng({
            tokenNumber: nextTokenNum,
            appointmentCode,
            patientName: memberDisplayName,
            relation: cleanRelation,
            age: patientAge,
            gender: patientGender,
            phone: patientPhone,
            doctorName: doctor.name,
            department: deptName,
            appointmentDate: targetDate,
            appointmentTime: normalizedTime
          });

          const caption = `✅ *Appointment Confirmed - Vardan Hospital Bahraich*\n\n🎫 *TOKEN #${nextTokenNum}*\n👤 Patient: *${memberDisplayName}*${cleanRelation !== 'Self' ? ` (${cleanRelation})` : ''}\n👨‍⚕️ Doctor: *${doctor.name}*\n📅 Date: *${targetDate}* | Time: *${normalizedTime.substring(0, 5)}*\n\nKripya samay se 15 minute pehle hospital pahunchein.`;

          const waRes = typeof senderFn === 'function'
            ? await senderFn(patientPhone, pngBuffer, caption, newAppointment)
            : await WhatsAppService.sendImageMessage(patientPhone, pngBuffer, caption, {
                hospitalId,
                patientId: resolvedPatientId,
                source: 'token_slip'
              });

          tokenImageSent = Boolean(waRes?.success);
          tokenImageStatus = waRes?.status || (tokenImageSent ? 'sent' : 'queued');
        } catch (imgErr) {
          console.warn('[AppointmentService] Token PNG send warning (non-fatal):', imgErr.message);
          tokenImageStatus = 'queued';
        }
      }

      return {
        ...newAppointment,
        token_image_sent: tokenImageSent,
        token_image_status: tokenImageStatus
      };
    } catch (err) {
      if (txBegan) {
        await run('ROLLBACK').catch(() => {});
      }
      if (err && String(err.message || '').includes('UNIQUE constraint failed') && !err.statusCode) {
        let alternativeSlots = await this.getAvailableSlots(hospitalId, doctorId, targetDate);
        if (alternativeSlots.length === 0) {
          alternativeSlots = await this.getAvailableSlots(hospitalId, doctorId, targetDate, { skipPastFilter: true });
        }
        const conflictErr = new Error(
          `Slot ${normalizedTime.substring(0, 5)} with ${doctor.name} on ${targetDate} is already booked. Please choose another available slot.`
        );
        conflictErr.statusCode = 409;
        conflictErr.code = 'APPOINTMENT_SLOT_TAKEN';
        conflictErr.alternativeSlots = alternativeSlots.slice(0, 6);
        throw conflictErr;
      }
      throw err;
    } finally {
      if (typeof releaseLock === 'function') releaseLock();
    }
  }

  /**
   * Resend PNG Token Slip manually via WhatsApp for an existing appointment
   */
  async sendTokenSlipWhatsApp(hospitalId, appointmentId, overridePhone = '') {
    const apt = await get(
      `SELECT a.*, p.phone AS joined_phone, p.age AS joined_age, p.gender AS joined_gender
       FROM appointments a
       LEFT JOIN patients p ON a.patient_id = p.id
       WHERE a.hospital_id = ? AND a.id = ?`,
      [hospitalId, appointmentId]
    );
    if (!apt) {
      throw { statusCode: 404, code: 'APPOINTMENT_NOT_FOUND', message: 'Appointment not found' };
    }
    const phone =
      overridePhone ||
      apt.joined_phone ||
      apt.patient_phone ||
      apt.notes?.match(/[6-9]\d{9}/)?.[0] ||
      '';
    if (!phone) {
      throw { statusCode: 400, code: 'PHONE_MISSING', message: 'Patient WhatsApp number is not saved for this appointment' };
    }

    const doc = await DoctorService.getDoctorById(hospitalId, apt.doctor_id).catch(() => null);
    const deptObj = mockDb.departments.find((dep) => dep.id === (apt.department_id || doc?.department_id));
    const deptName = deptObj?.name || doc?.specialization || 'General Medicine';
    const tokenNum = this.parseTokenSeq(apt.token_number) || 1;
    const displayPatient = apt.patient_member_name || apt.patient_name || 'Valued Patient';
    const relation = apt.patient_relation || 'Self';

    const pngBuffer = await TokenImageService.generateTokenSlipPng({
      tokenNumber: tokenNum,
      appointmentCode: apt.appointment_code,
      patientName: displayPatient,
      relation,
      age: apt.joined_age || null,
      gender: apt.joined_gender || '',
      phone,
      doctorName: apt.doctor_name || doc?.name || 'Consultant Doctor',
      department: deptName,
      appointmentDate: apt.appointment_date,
      appointmentTime: apt.appointment_time
    });

    const caption = `🎫 *TOKEN #${tokenNum} - Vardan Hospital Bahraich*\n\n👤 Patient: *${displayPatient}*\n👨‍⚕️ Doctor: *${apt.doctor_name}*\n📅 Date: *${apt.appointment_date}* | Time: *${String(apt.appointment_time || '').substring(0, 5)}*\n\nKripya samay se 15 minute pehle hospital pahunchein.`;

    const res = await WhatsAppService.sendImageMessage(phone, pngBuffer, caption, {
      hospitalId,
      patientId: apt.patient_id,
      source: 'token_slip'
    });

    return {
      appointmentId: apt.id,
      tokenNumber: tokenNum,
      phone,
      ...res
    };
  }

  /**
   * List Appointments (joins patient phone & relation cleanly)
   */
  async listAppointments(hospitalId, { filter = 'all', doctorId = '', date = '' } = {}) {
    const kolkataInfo = HospitalInfoService.getKolkataCurrentDateInfo();
    const todayStr = kolkataInfo.dateStr;
    const tomorrowDate = new Date(kolkataInfo.timestamp.getTime() + 86400000);
    const tomorrowStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(tomorrowDate);

    try {
      let sql = `SELECT a.*, p.phone AS joined_phone
                 FROM appointments a
                 LEFT JOIN patients p ON a.patient_id = p.id
                 WHERE a.hospital_id = ?`;
      const params = [hospitalId];

      if (filter === 'today') {
        sql += ' AND a.appointment_date = ?';
        params.push(todayStr);
      } else if (filter === 'tomorrow') {
        sql += ' AND a.appointment_date = ?';
        params.push(tomorrowStr);
      }

      if (doctorId) {
        sql += ' AND a.doctor_id = ?';
        params.push(doctorId);
      }

      if (date) {
        sql += ' AND a.appointment_date = ?';
        params.push(date);
      }

      sql += ' ORDER BY a.appointment_date DESC, CAST(REPLACE(REPLACE(COALESCE(a.token_number, \'0\'), \'TOKEN #\', \'\'), \'#\', \'\') AS INTEGER) ASC, a.appointment_time ASC';
      const rows = await all(sql, params);
      return rows.map((r) => ({
        ...r,
        patient_phone: r.patient_phone || r.joined_phone || '',
        queue_status: r.queue_status || (r.status === 'completed' ? 'completed' : r.status === 'in_consultation' ? 'in_consultation' : r.status === 'cancelled' ? 'cancelled' : 'waiting')
      }));
    } catch (e) {
      let list = mockDb.appointments.filter((a) => a.hospital_id === hospitalId);
      if (filter === 'today') list = list.filter((a) => a.appointment_date === todayStr);
      else if (filter === 'tomorrow') list = list.filter((a) => a.appointment_date === tomorrowStr);
      if (doctorId) list = list.filter((a) => a.doctor_id === doctorId);
      if (date) list = list.filter((a) => a.appointment_date === date);
      return list;
    }
  }

  /**
   * Get Live Queue Status for a doctor on today's IST date
   */
  async getLiveQueueStatus(hospitalId, { doctorId = '', date = '' } = {}) {
    const targetDate = date || HospitalInfoService.getKolkataCurrentDateInfo().dateStr;
    const rows = await this.listAppointments(hospitalId, { doctorId, date: targetDate });
    const active = rows.filter((a) => !['cancelled', 'rejected'].includes(String(a.status || '').toLowerCase()));

    const sorted = [...active].sort((a, b) => this.parseTokenSeq(a.token_number) - this.parseTokenSeq(b.token_number));
    const currentAppointment = sorted.find((a) => (a.queue_status || a.status) === 'in_consultation') || null;
    const completed = sorted.filter((a) => (a.queue_status || a.status) === 'completed' || a.status === 'completed');
    const waiting = sorted.filter((a) => {
      const qs = a.queue_status || a.status || 'waiting';
      return qs === 'waiting' || qs === 'confirmed' || qs === 'pending';
    });

    const highestCompletedToken = completed.reduce((mx, a) => Math.max(mx, this.parseTokenSeq(a.token_number)), 0);
    const currentToken = currentAppointment
      ? this.parseTokenSeq(currentAppointment.token_number)
      : highestCompletedToken;

    const avgMinsPerPatient = 5;
    const waitingWithEta = waiting.map((a, idx) => {
      const tNum = this.parseTokenSeq(a.token_number);
      const ahead = currentToken > 0 ? Math.max(1, tNum - currentToken) : idx + 1;
      return {
        ...a,
        token_seq: tNum,
        tokens_ahead: ahead,
        estimated_wait_mins: ahead * avgMinsPerPatient
      };
    });

    return {
      date: targetDate,
      doctorId: doctorId || 'all',
      currentToken,
      currentAppointment,
      waitingCount: waitingWithEta.length,
      completedCount: completed.length,
      waitingList: waitingWithEta,
      completedList: completed,
      avgMinsPerPatient
    };
  }

  /**
   * Automatically notify patients whose token is EXACTLY 2 tokens ahead of currentTokenNum
   */
  async triggerNearTurnAlerts(hospitalId, doctorId, dateStr, currentTokenNum, options = {}) {
    if (!currentTokenNum || currentTokenNum <= 0) return { sent: 0 };
    const targetTokenNum = currentTokenNum + 2;

    const candidates = await all(
      `SELECT a.*, p.phone AS joined_phone, p.consent_status
       FROM appointments a
       LEFT JOIN patients p ON a.patient_id = p.id
       WHERE a.hospital_id = ? AND a.doctor_id = ? AND a.appointment_date = ?
         AND COALESCE(a.queue_status, 'waiting') = 'waiting'
         AND LOWER(COALESCE(a.status, 'confirmed')) NOT IN ('cancelled', 'rejected', 'completed')
         AND COALESCE(a.near_turn_alert_sent, 0) = 0`,
      [hospitalId, doctorId, dateStr]
    );

    let sent = 0;
    for (const apt of candidates) {
      const patientToken = this.parseTokenSeq(apt.token_number);
      if (patientToken !== targetTokenNum) continue;

      const phone = apt.joined_phone || apt.patient_phone || apt.notes?.match(/[6-9]\d{9}/)?.[0] || '';
      if (!phone) continue;

      const optedOut = apt.consent_status === 'opted_out' || (await PatientService.isOptedOut(hospitalId, phone));
      if (optedOut) continue;

      const displayName = apt.patient_member_name || apt.patient_name || 'Patient';
      const alertText = `Namaste ${displayName} ji, abhi Token #${currentTokenNum} chal raha hai aur aapka Token #${patientToken} hai. Kripya waiting area mein aa jayein, aapka number jaldi aane wala hai.`;

      try {
        if (typeof options.senderFn === 'function') {
          await options.senderFn(phone, alertText, apt);
        } else {
          await WhatsAppService.sendText(phone, alertText, {
            hospitalId,
            patientId: apt.patient_id,
            isAutoReply: false,
            respectOptOut: true
          });
        }
        await run(`UPDATE appointments SET near_turn_alert_sent = 1 WHERE id = ?`, [apt.id]);
        sent++;
      } catch (e) {
        console.warn('[NearTurnAlert Warning]', e.message);
      }
    }
    syncMemoryCache('appointments');
    return { sent, targetTokenNum };
  }

  /**
   * Call Next Patient into consultation (marks previous in_consultation completed) & sends 2-tokens-away alert
   */
  async nextQueuePatient(hospitalId, appointmentId, options = {}) {
    const apt = await get(`SELECT * FROM appointments WHERE hospital_id = ? AND id = ?`, [hospitalId, appointmentId]);
    if (!apt) {
      throw { statusCode: 404, code: 'APPOINTMENT_NOT_FOUND', message: 'Appointment not found' };
    }

    const completedAtIst = getKolkataTimestampIso();
    await run(
      `UPDATE appointments
       SET queue_status = 'completed', status = 'completed', completed_at = COALESCE(completed_at, ?)
       WHERE hospital_id = ? AND doctor_id = ? AND appointment_date = ? AND queue_status = 'in_consultation' AND id != ?`,
      [completedAtIst, hospitalId, apt.doctor_id, apt.appointment_date, appointmentId]
    );

    await run(
      `UPDATE appointments SET queue_status = 'in_consultation', status = 'in_consultation' WHERE hospital_id = ? AND id = ?`,
      [hospitalId, appointmentId]
    );
    syncMemoryCache('appointments');

    const currentTokenNum = this.parseTokenSeq(apt.token_number);
    const alertResult = await this.triggerNearTurnAlerts(hospitalId, apt.doctor_id, apt.appointment_date, currentTokenNum, options);
    const updated = await get(`SELECT * FROM appointments WHERE id = ?`, [appointmentId]);

    return { appointment: updated, currentToken: currentTokenNum, nearTurnAlert: alertResult };
  }

  /**
   * Complete an appointment cleanly (saves IST completed_at) & triggers near-turn alerts
   */
  async completeQueueAppointment(hospitalId, appointmentId, options = {}) {
    const apt = await get(`SELECT * FROM appointments WHERE hospital_id = ? AND id = ?`, [hospitalId, appointmentId]);
    if (!apt) {
      throw { statusCode: 404, code: 'APPOINTMENT_NOT_FOUND', message: 'Appointment not found' };
    }

    const completedAtIst = options.completedAt || getKolkataTimestampIso();
    await run(
      `UPDATE appointments SET queue_status = 'completed', status = 'completed', completed_at = ? WHERE hospital_id = ? AND id = ?`,
      [completedAtIst, hospitalId, appointmentId]
    );
    syncMemoryCache('appointments');

    const currentTokenNum = this.parseTokenSeq(apt.token_number);
    const alertResult = await this.triggerNearTurnAlerts(hospitalId, apt.doctor_id, apt.appointment_date, currentTokenNum, options);

    if (!options.skipFollowup) {
      try {
        const FollowupService = require('./FollowupService');
        const patient = await get('SELECT * FROM patients WHERE id = ?', [apt.patient_id]);
        await FollowupService.requestPrescriptionFollowup(hospitalId, {
          patientId: apt.patient_id,
          doctorId: apt.doctor_id,
          appointmentId: apt.id,
          phone: patient ? patient.phone : null
        });
      } catch (err) {}
    }

    const updated = await get(`SELECT * FROM appointments WHERE id = ?`, [appointmentId]);
    return { appointment: updated, currentToken: currentTokenNum, nearTurnAlert: alertResult };
  }

  /**
   * Update Appointment Status (confirmed, in_consultation, completed, cancelled, rescheduled)
   */
  async updateStatus(hospitalId, appointmentId, status, cancelReason = '') {
    try {
      const normalized = String(status || '').toLowerCase();
      if (normalized === 'in_consultation') {
        const res = await this.nextQueuePatient(hospitalId, appointmentId);
        return res.appointment;
      }
      if (normalized === 'completed') {
        const res = await this.completeQueueAppointment(hospitalId, appointmentId);
        return res.appointment;
      }

      const nextQueueStatus = normalized === 'cancelled' || normalized === 'rejected' ? 'cancelled' : normalized === 'skipped' ? 'skipped' : 'waiting';
      await run(
        `UPDATE appointments SET status = ?, queue_status = ?, cancel_reason = ? WHERE hospital_id = ? AND id = ?`,
        [status, nextQueueStatus, cancelReason || null, hospitalId, appointmentId]
      );
      syncMemoryCache('appointments');
      return await get('SELECT * FROM appointments WHERE hospital_id = ? AND id = ?', [hospitalId, appointmentId]);
    } catch (e) {
      console.error('[AppointmentService.updateStatus SQLite Error]', e);
      return null;
    }
  }
}

module.exports = new AppointmentService();
module.exports.getKolkataTimestampIso = getKolkataTimestampIso;
module.exports.normalizeTimeSlot = normalizeTimeSlot;
