const { query, mockDb } = require('../db');
const { normalizePhoneNumber } = require('../utils/phoneNormalizer');

class PatientService {
  /**
   * Find patient by Phone within hospital tenant scope
   */
  async findByPhone(hospitalId, rawPhone) {
    const norm = normalizePhoneNumber(rawPhone);
    const searchPhone = norm.valid ? norm.normalized : rawPhone;

    const sql = `SELECT * FROM patients WHERE hospital_id = $1 AND (phone = $2 OR alternate_phone = $2) LIMIT 1`;
    const res = await query(sql, [hospitalId, searchPhone]);

    if (res.rows && res.rows.length > 0) {
      return res.rows[0];
    }

    // In-memory fallback
    return mockDb.patients.find(p => p.hospital_id === hospitalId && (p.phone === searchPhone || p.phone === norm.normalized));
  }

  /**
   * Detect potential duplicates
   */
  async detectDuplicates(hospitalId, { phone, name, date_of_birth }) {
    const norm = normalizePhoneNumber(phone);
    const searchPhone = norm.valid ? norm.normalized : phone;

    const existingByPhone = await this.findByPhone(hospitalId, searchPhone);
    if (existingByPhone) {
      return { isDuplicate: true, reason: 'Phone number already registered', existingPatient: existingByPhone };
    }

    if (name && name.length > 3) {
      const matchName = mockDb.patients.find(p => p.hospital_id === hospitalId && p.name.toLowerCase() === name.toLowerCase());
      if (matchName) {
        return { isDuplicate: true, reason: 'Matching patient name found', existingPatient: matchName };
      }
    }

    return { isDuplicate: false };
  }

  /**
   * Register or Create New Patient
   */
  async createPatient(hospitalId, patientData) {
    const norm = normalizePhoneNumber(patientData.phone);
    const normalizedPhone = norm.valid ? norm.normalized : patientData.phone;

    // Check duplicate
    const dupCheck = await this.detectDuplicates(hospitalId, { phone: normalizedPhone, name: patientData.name });
    if (dupCheck.isDuplicate) {
      return { created: false, isDuplicate: true, patient: dupCheck.existingPatient };
    }

    const patientCode = 'PAT-' + Math.floor(10000 + Math.random() * 90000);
    const newPatient = {
      id: 'pat_' + Date.now() + Math.floor(Math.random() * 1000),
      hospital_id: hospitalId,
      patient_code: patientCode,
      name: patientData.name || 'New Patient',
      phone: normalizedPhone,
      alternate_phone: patientData.alternate_phone || '',
      age: patientData.age ? parseInt(patientData.age, 10) : null,
      date_of_birth: patientData.date_of_birth || null,
      gender: patientData.gender || 'unknown',
      preferred_language: patientData.preferred_language || 'hi',
      address: patientData.address || '',
      city: patientData.city || '',
      source: patientData.source || 'whatsapp',
      consent_status: patientData.consent_status || 'opted_in',
      notes: patientData.notes || '',
      created_at: new Date(),
      updated_at: new Date()
    };

    try {
      const sql = `
        INSERT INTO patients (id, hospital_id, patient_code, name, phone, alternate_phone, age, date_of_birth, gender, preferred_language, address, city, source, consent_status, notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        RETURNING *
      `;
      const res = await query(sql, [
        newPatient.id, hospitalId, newPatient.patient_code, newPatient.name, newPatient.phone,
        newPatient.alternate_phone, newPatient.age, newPatient.date_of_birth, newPatient.gender,
        newPatient.preferred_language, newPatient.address, newPatient.city, newPatient.source,
        newPatient.consent_status, newPatient.notes
      ]);

      if (res.rows && res.rows.length > 0) {
        mockDb.patients.unshift(res.rows[0]);
        return { created: true, isDuplicate: false, patient: res.rows[0] };
      }
    } catch (e) {
      console.warn('DB Insert warning, falling back to mockDb:', e.message);
    }

    mockDb.patients.unshift(newPatient);
    const { sqlite } = require('../db');
    if (sqlite && sqlite.syncPatient) {
      await sqlite.syncPatient(newPatient);
    }
    return { created: true, isDuplicate: false, patient: newPatient };
  }

  /**
   * List Patients with filters & search
   */
  async listPatients(hospitalId, { search = '', gender = '', doctorId = '', page = 1, limit = 50 }) {
    let list = mockDb.patients.filter(p => p.hospital_id === hospitalId);

    if (search) {
      const q = search.toLowerCase();
      list = list.filter(p => p.name.toLowerCase().includes(q) || p.phone.includes(q) || p.patient_code.toLowerCase().includes(q));
    }

    if (gender) {
      list = list.filter(p => p.gender === gender);
    }

    const total = list.length;
    const startIndex = (page - 1) * limit;
    const paginated = list.slice(startIndex, startIndex + limit);

    return {
      patients: paginated,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    };
  }

  /**
   * Get Full Patient Profile with History
   */
  async getPatientProfile(hospitalId, patientId) {
    const patient = mockDb.patients.find(p => p.hospital_id === hospitalId && (p.id === patientId || p.patient_code === patientId));
    if (!patient) return null;

    const appointments = mockDb.appointments.filter(a => a.hospital_id === hospitalId && a.patient_id === patient.id);
    const followups = mockDb.followups.filter(f => f.hospital_id === hospitalId && f.patient_id === patient.id);
    const messages = mockDb.messages.filter(m => m.hospital_id === hospitalId && m.patient_id === patient.id);

    return {
      patient,
      appointments,
      followups,
      messages,
      timeline: [
        ...appointments.map(a => ({ type: 'appointment', title: `Appointment (${a.status})`, date: a.created_at, details: `Doctor: ${a.doctor_name}` })),
        ...followups.map(f => ({ type: 'followup', title: `Follow-up ${f.duration_days} Days`, date: f.created_at, details: `Status: ${f.status}` }))
      ].sort((a, b) => new Date(b.date) - new Date(a.date))
    };
  }
}

module.exports = new PatientService();
