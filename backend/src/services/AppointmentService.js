const { query, transaction, mockDb } = require('../db');
const PatientService = require('./PatientService');
const DoctorService = require('./DoctorService');
const WhatsAppService = require('./WhatsAppService');
const HospitalInfoService = require('./HospitalInfoService');

// In-Memory Mutex Lock Queue per token_date to guarantee atomic token increment
const dateTokenLocks = new Map();

async function acquireDateLock(dateStr) {
  let releaseLock;
  const currentLock = new Promise(resolve => {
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
    if (doctor.status === 'on_leave' || doctor.status === 'leave' || doctor.status === 'inactive') {
      return [];
    }

    const hours = doctor.available_hours || { start: '09:00', end: '22:00', slot_duration_mins: 30 };
    const duration = hours.slot_duration_mins || 30;

    const slots = [];
    const [startH, startM] = hours.start.split(':').map(Number);
    let [endH, endM] = hours.end.split(':').map(Number);

    // Max 10:00 PM (22:00) cutoff rule
    if (endH > 22 || (endH === 22 && endM > 0)) {
      endH = 22;
      endM = 0;
    }

    let curr = new Date(2026, 0, 1, startH, startM);
    const end = new Date(2026, 0, 1, endH, endM);

    const bookedSlots = mockDb.appointments
      .filter(a => a.hospital_id === hospitalId && a.doctor_id === doctorId && a.appointment_date === dateStr && a.status !== 'cancelled')
      .map(a => a.appointment_time.substring(0, 5));

    while (curr <= end) {
      const timeString = curr.toTimeString().substring(0, 5);
      const hourNum = curr.getHours();
      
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
  async bookAppointment(hospitalId, { patientId, doctorId, appointmentDate, appointmentTime, notes = '', bookingSource = 'whatsapp' }) {
    // Determine target appointmentDate in Asia/Kolkata timezone if not provided
    const targetDate = appointmentDate || HospitalInfoService.getKolkataCurrentDateInfo().dateStr;

    // 1. Verify doctor exists and is active (Strict Guardrail: Doctors on leave cannot be booked)
    const doctor = await DoctorService.getDoctorById(hospitalId, doctorId);
    if (!doctor) {
      throw { statusCode: 404, code: 'DOCTOR_NOT_FOUND', message: 'Selected doctor was not found' };
    }
    if (doctor.status === 'on_leave' || doctor.status === 'leave') {
      throw { statusCode: 400, code: 'DOCTOR_ON_LEAVE', message: `Dr. ${doctor.name} abhi leave (chhutti) par hain. Unki appointment book nahi ho sakti.` };
    }
    if (doctor.status === 'inactive') {
      throw { statusCode: 400, code: 'DOCTOR_INACTIVE', message: `Dr. ${doctor.name} filhal available nahi hain.` };
    }

    // 2. Perform Double Booking Pre-check
    const isDoubleBooked = mockDb.appointments.some(
      a => a.hospital_id === hospitalId &&
           a.doctor_id === doctorId &&
           a.appointment_date === targetDate &&
           a.appointment_time.substring(0, 5) === appointmentTime.substring(0, 5) &&
           a.status !== 'cancelled'
    );

    if (isDoubleBooked) {
      throw {
        statusCode: 409,
        code: 'APPOINTMENT_SLOT_TAKEN',
        message: 'This appointment slot is no longer available. Please select another time slot.'
      };
    }

    // 3. Find Patient Name
    const patientProfile = await PatientService.getPatientProfile(hospitalId, patientId);
    const patientName = patientProfile?.patient?.name || 'Valued Patient';
    const patientPhone = patientProfile?.patient?.phone || '';

    // 4. ATOMIC TOKEN NUMBER GENERATION & DOUBLE BOOKING LOCK PER DATE
    // Acquire mutex lock for targetDate to prevent concurrent duplicate token numbers & double bookings
    const releaseLock = await acquireDateLock(targetDate);

    let nextTokenSeq = 1;
    try {
      // Re-verify slot availability under mutex lock to eliminate concurrent double-booking race condition
      const slotTakenUnderLock = mockDb.appointments.some(
        a => a.hospital_id === hospitalId &&
             a.doctor_id === doctorId &&
             a.appointment_date === targetDate &&
             a.appointment_time.substring(0, 5) === appointmentTime.substring(0, 5) &&
             a.status !== 'cancelled'
      );
      if (slotTakenUnderLock) {
        throw {
          statusCode: 409,
          code: 'APPOINTMENT_SLOT_TAKEN',
          message: 'This appointment slot was just booked. Please select another time slot.'
        };
      }

      const sameDateAppointments = mockDb.appointments.filter(
        a => a.hospital_id === hospitalId && a.appointment_date === targetDate && a.status !== 'cancelled'
      );

      let maxSeq = 0;
      for (const apt of sameDateAppointments) {
        const seq = apt.token_seq || this.parseTokenSeq(apt.token_number);
        if (seq > maxSeq) maxSeq = seq;
      }
      nextTokenSeq = maxSeq + 1;

      const appointmentCode = 'HSP-' + Math.floor(10000 + Math.random() * 90000);
      const appointmentId = 'apt_' + Date.now() + Math.floor(Math.random() * 100);
      const tokenNumberStr = `#${nextTokenSeq}`;

      const newAppointment = {
        id: appointmentId,
        hospital_id: hospitalId,
        appointment_code: appointmentCode,
        token_seq: nextTokenSeq,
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
        notes: notes || 'Booked via Vardan Hospital System',
        created_at: new Date(),
        updated_at: new Date()
      };

      mockDb.appointments.unshift(newAppointment);

      const { sqlite } = require('../db');
      if (sqlite && sqlite.syncAppointment) {
        await sqlite.syncAppointment(newAppointment);
      }

      // 5. Trigger WhatsApp Confirmation Message ONLY for non-WhatsApp bookings
      if (patientPhone && bookingSource !== 'whatsapp') {
        const confirmText = `✅ *Appointment Confirmed*\n\nToken No: ${tokenNumberStr}\nDoctor: ${doctor.name}\nDate: ${targetDate}\nTime: ${appointmentTime}\n\nVardan Hospital aane ke liye dhanyawad.`;
        await WhatsAppService.sendText(patientPhone, confirmText);
      }

      return newAppointment;
    } finally {
      // Always release mutex lock
      if (typeof releaseLock === 'function') releaseLock();
    }
  }

  /**
   * List Appointments
   */
  async listAppointments(hospitalId, { filter = 'all', doctorId = '', date = '' } = {}) {
    let list = mockDb.appointments.filter(a => a.hospital_id === hospitalId);

    const kolkataInfo = HospitalInfoService.getKolkataCurrentDateInfo();
    const todayStr = kolkataInfo.dateStr;

    // Tomorrow in Asia/Kolkata
    const tomorrowDate = new Date(kolkataInfo.timestamp.getTime() + 86400000);
    const tomorrowStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(tomorrowDate);

    if (filter === 'today') {
      list = list.filter(a => a.appointment_date === todayStr);
    } else if (filter === 'tomorrow') {
      list = list.filter(a => a.appointment_date === tomorrowStr);
    }

    if (doctorId) {
      list = list.filter(a => a.doctor_id === doctorId);
    }

    if (date) {
      list = list.filter(a => a.appointment_date === date);
    }

    return list;
  }

  /**
   * Update Appointment Status (confirmed, completed, cancelled, rescheduled)
   */
  async updateStatus(hospitalId, appointmentId, status, cancelReason = '') {
    const apt = mockDb.appointments.find(a => a.hospital_id === hospitalId && a.id === appointmentId);
    if (!apt) return null;

    apt.status = status;
    apt.updated_at = new Date();
    if (cancelReason) apt.cancel_reason = cancelReason;

    const { sqlite } = require('../db');
    if (sqlite && sqlite.syncAppointmentStatus) {
      await sqlite.syncAppointmentStatus(appointmentId, status, cancelReason);
    }

    // Trigger WhatsApp Prescription & Follow-up auto-request on Visit Completion
    if (status === 'completed') {
      try {
        const FollowupService = require('./FollowupService');
        const patient = mockDb.patients.find(p => p.id === apt.patient_id);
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
  }
}

module.exports = new AppointmentService();
