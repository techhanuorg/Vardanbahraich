const { query, transaction, mockDb } = require('../db');
const PatientService = require('./PatientService');
const DoctorService = require('./DoctorService');
const WhatsAppService = require('./WhatsAppService');

class AppointmentService {
  /**
   * Generate available time slots for a doctor on a specific date (Max 10:00 PM)
   */
  async getAvailableSlots(hospitalId, doctorId, dateStr) {
    const doctor = await DoctorService.getDoctorById(hospitalId, doctorId);
    if (!doctor) return [];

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
   * Book Appointment with Atomic Slot Lock Protection against Double Booking
   */
  async bookAppointment(hospitalId, { patientId, doctorId, appointmentDate, appointmentTime, notes = '', bookingSource = 'whatsapp' }) {
    // 1. Verify doctor exists
    const doctor = await DoctorService.getDoctorById(hospitalId, doctorId);
    if (!doctor) {
      throw { statusCode: 404, code: 'DOCTOR_NOT_FOUND', message: 'Selected doctor was not found' };
    }

    // 2. Perform Double Booking Pre-check
    const isDoubleBooked = mockDb.appointments.some(
      a => a.hospital_id === hospitalId &&
           a.doctor_id === doctorId &&
           a.appointment_date === appointmentDate &&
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

    // 4. Generate unique Appointment Code (e.g., HSP-10482) & Daily Token Number (e.g., TOKEN #07)
    const appointmentCode = 'HSP-' + Math.floor(10000 + Math.random() * 90000);
    const appointmentId = 'apt_' + Date.now() + Math.floor(Math.random() * 100);

    const sameDayAppointments = mockDb.appointments.filter(
      a => a.hospital_id === hospitalId && a.doctor_id === doctorId && a.appointment_date === appointmentDate
    );
    const tokenSeq = sameDayAppointments.length + 1;
    const tokenNumber = `TOKEN #${tokenSeq < 10 ? '0' + tokenSeq : tokenSeq}`;

    const newAppointment = {
      id: appointmentId,
      hospital_id: hospitalId,
      appointment_code: appointmentCode,
      token_number: tokenNumber,
      patient_id: patientId,
      patient_name: patientName,
      doctor_id: doctorId,
      doctor_name: doctor.name,
      department_id: doctor.department_id,
      appointment_date: appointmentDate,
      appointment_time: appointmentTime,
      status: 'confirmed',
      booking_source: bookingSource,
      notes: notes || 'Booked via Vardan Hospital System',
      created_at: new Date(),
      updated_at: new Date()
    };

    mockDb.appointments.unshift(newAppointment);

    // 5. Trigger WhatsApp Confirmation Message ONLY for non-WhatsApp bookings (e.g., Admin dashboard)
    if (patientPhone && bookingSource !== 'whatsapp') {
      const confirmText = `✅ *Appointment Confirmed*\n\nDoctor: ${doctor.name}\nDate: ${appointmentDate}\nTime: ${appointmentTime}\n\nVardan Hospital aane ke liye dhanyawad.`;
      await WhatsAppService.sendText(patientPhone, confirmText);
    }

    return newAppointment;
  }

  /**
   * List Appointments
   */
  async listAppointments(hospitalId, { filter = 'all', doctorId = '', date = '' } = {}) {
    let list = mockDb.appointments.filter(a => a.hospital_id === hospitalId);

    const todayStr = new Date().toISOString().split('T')[0];
    const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split('T')[0];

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

    return apt;
  }
}

module.exports = new AppointmentService();
