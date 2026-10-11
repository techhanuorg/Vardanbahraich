const { query, run, get, all, syncMemoryCache, mockDb } = require('../db');
const PatientService = require('./PatientService');
const DoctorService = require('./DoctorService');
const WhatsAppService = require('./WhatsAppService');
const HospitalInfoService = require('./HospitalInfoService');

// In-Memory Mutex Lock Queue per token_date to guarantee atomic token increment
const dateTokenLocks = new Map();

async function acquireDateLock(dateStr) {
  let releaseLock;
  const currentLock = new Promise((resolve) => {
    releaseLock = resolve;
  });

  const previousLock = dateTokenLocks.get(dateStr) || Promise.resolve();
  dateTokenLocks.set(dateStr, previousLock.then(() => currentLock));

  await previousLock;
  return releaseLock;
}

class AppointmentService {
  /**
   * Helper to format token string as `#1`, `#2`... as well as `TOKEN #01` for legacy compatibility
   */
  formatTokenNumber(seq) {
    const padded = seq < 10 ? '0' + seq : seq;
    return `#${seq} (TOKEN #${padded})`;
  }

  /**
   * Extract numeric token sequence from token string (e.g. "#3 (TOKEN #03)" -> 3, "TOKEN #05" -> 5, "#2" -> 2)
   */
  parseTokenSeq(tokenStr) {
    if (!tokenStr) return 0;
    const match = String(tokenStr).match(/\d+/);
    return match ? parseInt(match[0], 10) : 0;
  }

  /**
   * Generate available time slots for a doctor on a specific date (Max 10:00 PM)
   */
  async getAvailableSlots(hospitalId, doctorId, dateStr) {
    const doctor = await DoctorService.getDoctorById(hospitalId, doctorId);
    if (!doctor) return [];

    const hours = doctor.available_hours || { start: '09:00', end: '22:00', slot_duration_mins: 30 };
    const duration = hours.slot_duration_mins || 30;

    const slots = [];
    const [startH, startM] = (hours.start || '09:00').split(':').map(Number);
    let [endH, endM] = (hours.end || '20:00').split(':').map(Number);

    // Max 10:00 PM (22:00) cutoff rule
    if (endH > 22 || (endH === 22 && endM > 0)) {
      endH = 22;
      endM = 0;
    }

    // Check if target date is today in Asia/Kolkata
    const kolkataNow = HospitalInfoService.getKolkataCurrentDateInfo();
    const isToday = (dateStr === kolkataNow.dateStr);
    const kolkataTime = HospitalInfoService.getKolkataCurrentTimeInfo();
    // 5-minute buffer: slot must be in the future
    const minAllowedMinutes = isToday ? (kolkataTime.totalMinutes + 5) : 0;

    let curr = new Date(2026, 0, 1, startH, startM);
    const end = new Date(2026, 0, 1, endH, endM);

    // Fetch booked slots from SQLite
    let bookedSlots = [];
    try {
      const bookedRows = await all(
        `SELECT appointment_time FROM appointments 
         WHERE hospital_id = ? AND doctor_id = ? AND appointment_date = ? AND status != 'cancelled'`,
        [hospitalId, doctorId, dateStr]
      );
      bookedSlots = bookedRows.map((a) => a.appointment_time.substring(0, 5));
    } catch (e) {
      console.warn('[AppointmentService.getAvailableSlots SQLite Error]', e.message);
      bookedSlots = mockDb.appointments
        .filter((a) => a.hospital_id === hospitalId && a.doctor_id === doctorId && a.appointment_date === dateStr && a.status !== 'cancelled')
        .map((a) => a.appointment_time.substring(0, 5));
    }

    while (curr <= end) {
      const timeString = curr.toTimeString().substring(0, 5);
      const hourNum = curr.getHours();
      const [slotH, slotM] = timeString.split(':').map(Number);
      const slotTotalMinutes = slotH * 60 + slotM;

      // Filter: If booking for today, NEVER offer slots that have already passed!
      if (isToday && slotTotalMinutes < minAllowedMinutes) {
        curr.setMinutes(curr.getMinutes() + duration);
        continue;
      }

      // Strict rule: up to 10:00 PM (22:00) max
      if (hourNum <= 22) {
        const isBooked = bookedSlots.includes(timeString);
        if (!isBooked) {
          slots.push({
            time: timeString + ':00',
            available: true,
            formattedTime: curr.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
          });
        }
      }

      curr.setMinutes(curr.getMinutes() + duration);
    }

    return slots;
  }

  /**
   * Book Appointment with Atomic Token Generator & Double Booking Protection
   * Timezone: Asia/Kolkata for token_date & midnight reset logic
   */
  async bookAppointment(hospitalId, { patientId, patientName: directPatientName, patientPhone: directPatientPhone, doctorId, appointmentDate, appointmentTime, notes = '', bookingSource = 'whatsapp' }) {
    // Determine target appointmentDate in Asia/Kolkata timezone if not provided
    const targetDate = appointmentDate || HospitalInfoService.getKolkataCurrentDateInfo().dateStr;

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

    // 2. Perform Double Booking Pre-check in SQLite (only for whatsapp automated bookings)
    if (bookingSource === 'whatsapp') {
      const timePrefix = (appointmentTime || '10:00:00').substring(0, 5);
      try {
        const existing = await get(
          `SELECT id FROM appointments 
           WHERE hospital_id = ? AND doctor_id = ? AND appointment_date = ? AND substr(appointment_time, 1, 5) = ? AND status != 'cancelled' LIMIT 1`,
          [hospitalId, doctorId, targetDate, timePrefix]
        );
        if (existing) {
          throw {
            statusCode: 409,
            code: 'APPOINTMENT_SLOT_TAKEN',
            message: 'This appointment slot is no longer available. Please select another time slot.'
          };
        }
      } catch (e) {
        if (e.statusCode === 409) throw e;
      }
    }

    // 3. Find Patient Name
    let patientName = directPatientName;
    let patientPhone = directPatientPhone;
    if (!patientName) {
      const patientProfile = await PatientService.getPatientProfile(hospitalId, patientId);
      patientName = patientProfile?.patient?.name || 'Valued Patient';
      if (!patientPhone) patientPhone = patientProfile?.patient?.phone || '';
    }

    // 4. ATOMIC TOKEN NUMBER GENERATION PER DATE (Daily Reset)
    const releaseLock = await acquireDateLock(targetDate);

    let nextTokenSeq = 1;
    try {
      try {
        const sameDateRows = await all(
          `SELECT token_number FROM appointments 
           WHERE hospital_id = ? AND appointment_date = ? AND status != 'cancelled'`,
          [hospitalId, targetDate]
        );

        let maxSeq = 0;
        for (const row of sameDateRows) {
          const seq = this.parseTokenSeq(row.token_number);
          if (seq > maxSeq) maxSeq = seq;
        }
        nextTokenSeq = maxSeq + 1;
      } catch (e) {
        const sameDateAppointments = mockDb.appointments.filter(
          (a) => a.hospital_id === hospitalId && a.appointment_date === targetDate && a.status !== 'cancelled'
        );
        let maxSeq = 0;
        for (const apt of sameDateAppointments) {
          const seq = apt.token_seq || this.parseTokenSeq(apt.token_number);
          if (seq > maxSeq) maxSeq = seq;
        }
        nextTokenSeq = maxSeq + 1;
      }

      const appointmentCode = 'HSP-' + Math.floor(10000 + Math.random() * 90000);
      const appointmentId = 'apt_' + Date.now() + Math.floor(Math.random() * 100);
      const tokenNumberStr = `#${nextTokenSeq}`;

      const newAppointment = {
        id: appointmentId,
        hospital_id: hospitalId,
        appointment_code: appointmentCode,
        token_number: tokenNumberStr,
        patient_id: patientId,
        patient_name: patientName,
        doctor_id: doctorId,
        doctor_name: doctor.name,
        department_id: doctor.department_id,
        appointment_date: targetDate,
        appointment_time: appointmentTime,
        status: 'confirmed',
        booking_source: bookingSource,
        notes: notes || 'Booked via Vardan Hospital System'
      };

      try {
        await run(
          `INSERT INTO appointments (id, hospital_id, appointment_code, token_number, patient_id, patient_name, doctor_id, doctor_name, department_id, appointment_date, appointment_time, status, booking_source, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            appointmentId,
            hospitalId,
            appointmentCode,
            tokenNumberStr,
            patientId,
            patientName,
            doctorId,
            doctor.name,
            doctor.department_id || 'dept_genmed',
            targetDate,
            appointmentTime,
            'confirmed',
            bookingSource,
            notes || 'Booked via Vardan Hospital System'
          ]
        );
        syncMemoryCache();
      } catch (err) {
        console.error('[AppointmentService.bookAppointment SQLite Insert Error]', err);
      }

      // 5. Trigger WhatsApp Confirmation Message ONLY for non-WhatsApp bookings
      if (patientPhone && bookingSource !== 'whatsapp') {
        const confirmText = `✅ *Appointment Confirmed*\n\nToken No: ${tokenNumberStr}\nDoctor: ${doctor.name}\nDate: ${targetDate}\nTime: ${appointmentTime}\n\nVardan Hospital aane ke liye dhanyawad.`;
        await WhatsAppService.sendText(patientPhone, confirmText);
      }

      return newAppointment;
    } finally {
      if (typeof releaseLock === 'function') releaseLock();
    }
  }

  /**
   * List Appointments
   */
  async listAppointments(hospitalId, { filter = 'all', doctorId = '', date = '' } = {}) {
    const kolkataInfo = HospitalInfoService.getKolkataCurrentDateInfo();
    const todayStr = kolkataInfo.dateStr;
    const tomorrowDate = new Date(kolkataInfo.timestamp.getTime() + 86400000);
    const tomorrowStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(tomorrowDate);

    try {
      let sql = 'SELECT * FROM appointments WHERE hospital_id = ?';
      const params = [hospitalId];

      if (filter === 'today') {
        sql += ' AND appointment_date = ?';
        params.push(todayStr);
      } else if (filter === 'tomorrow') {
        sql += ' AND appointment_date = ?';
        params.push(tomorrowStr);
      }

      if (doctorId) {
        sql += ' AND doctor_id = ?';
        params.push(doctorId);
      }

      if (date) {
        sql += ' AND appointment_date = ?';
        params.push(date);
      }

      sql += ' ORDER BY appointment_date DESC, appointment_time ASC';
      const rows = await all(sql, params);
      return rows;
    } catch (e) {
      console.warn('[AppointmentService.listAppointments SQLite Error]', e.message);
      let list = mockDb.appointments.filter((a) => a.hospital_id === hospitalId);
      if (filter === 'today') list = list.filter((a) => a.appointment_date === todayStr);
      else if (filter === 'tomorrow') list = list.filter((a) => a.appointment_date === tomorrowStr);
      if (doctorId) list = list.filter((a) => a.doctor_id === doctorId);
      if (date) list = list.filter((a) => a.appointment_date === date);
      return list;
    }
  }

  /**
   * Update Appointment Status (confirmed, completed, cancelled, rescheduled)
   */
  async updateStatus(hospitalId, appointmentId, status, cancelReason = '') {
    try {
      await run(
        `UPDATE appointments SET status = ?, cancel_reason = ? WHERE hospital_id = ? AND id = ?`,
        [status, cancelReason || null, hospitalId, appointmentId]
      );
      syncMemoryCache();

      const apt = await get('SELECT * FROM appointments WHERE hospital_id = ? AND id = ?', [hospitalId, appointmentId]);

      // Trigger WhatsApp Prescription & Follow-up auto-request on Visit Completion
      if (status === 'completed' && apt) {
        try {
          const FollowupService = require('./FollowupService');
          const patient = await get('SELECT * FROM patients WHERE id = ?', [apt.patient_id]);
          const phone = patient ? patient.phone : null;
          await FollowupService.requestPrescriptionFollowup(hospitalId, {
            patientId: apt.patient_id,
            doctorId: apt.doctor_id,
            appointmentId: apt.id,
            phone
          });
        } catch (err) {
          console.warn('Failed to trigger auto prescription followup request:', err.message);
        }
      }

      return apt;
    } catch (e) {
      console.error('[AppointmentService.updateStatus SQLite Error]', e);
      const apt = mockDb.appointments.find((a) => a.hospital_id === hospitalId && a.id === appointmentId);
      if (!apt) return null;
      apt.status = status;
      if (cancelReason) apt.cancel_reason = cancelReason;
      return apt;
    }
  }
}

module.exports = new AppointmentService();
