const { query, run, get, all, syncMemoryCache, mockDb } = require('../db');
const { normalizePhoneNumber } = require('../utils/phoneNormalizer');

class PatientService {
  /**
   * Find patient by Phone within hospital tenant scope
   */
  async findByPhone(hospitalId, rawPhone) {
    const norm = normalizePhoneNumber(rawPhone);
    const searchPhone = norm.valid ? norm.normalized : rawPhone;

    try {
      const row = await get(
        'SELECT * FROM patients WHERE hospital_id = ? AND (phone = ? OR alternate_phone = ? OR phone = ? OR alternate_phone = ?) LIMIT 1',
        [hospitalId, searchPhone, searchPhone, '+' + searchPhone, '+' + searchPhone]
      );
      if (row) return row;
    } catch (e) {
      console.warn('[PatientService.findByPhone SQLite Error]', e.message);
    }

    // In-memory fallback
    return mockDb.patients.find(
      p => p.hospital_id === hospitalId &&
      (p.phone === searchPhone || p.phone === norm.normalized || p.phone === '+' + searchPhone)
    );
  }

  /**
   * Detect potential duplicates
   */
  async detectDuplicates(hospitalId, { phone, name }) {
    const norm = normalizePhoneNumber(phone);
    const searchPhone = norm.valid ? norm.normalized : phone;

    const existingByPhone = await this.findByPhone(hospitalId, searchPhone);
    if (existingByPhone) {
      return { isDuplicate: true, reason: 'Phone number already registered', existingPatient: existingByPhone };
    }

    if (name && name.length > 3) {
      try {
        const matchName = await get(
          'SELECT * FROM patients WHERE hospital_id = ? AND LOWER(name) = LOWER(?) LIMIT 1',
          [hospitalId, name.trim()]
        );
        if (matchName) {
          return { isDuplicate: true, reason: 'Matching patient name found', existingPatient: matchName };
        }
      } catch (e) {}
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

    const patientId = 'pat_' + Date.now() + Math.floor(Math.random() * 1000);
    const patientCode = 'PAT-' + Math.floor(10000 + Math.random() * 90000);
    const name = patientData.name || 'Valued Patient';
    const altPhone = patientData.alternate_phone || '';
    const age = patientData.age ? parseInt(patientData.age, 10) : null;
    const dob = patientData.date_of_birth || null;
    const gender = patientData.gender || 'unknown';
    const lang = patientData.preferred_language || 'hi';
    const address = patientData.address || 'Bahraich';
    const city = patientData.city || 'Bahraich';
    const source = patientData.source || 'whatsapp';
    const consent = patientData.consent_status || 'opted_in';
    const notes = patientData.notes || '';

    try {
      await run(
        `INSERT INTO patients (id, hospital_id, patient_code, name, phone, alternate_phone, age, gender, preferred_language, address, city, source, consent_status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [patientId, hospitalId, patientCode, name, normalizedPhone, altPhone, age, gender, lang, address, city, source, consent, notes]
      );
      syncMemoryCache();

      const created = await get('SELECT * FROM patients WHERE id = ?', [patientId]);
      try {
        const GoogleSheetsService = require('./GoogleSheetsService');
        GoogleSheetsService.syncPatient(created).catch(() => {});
        const { scheduleSavePersistentBackup } = require('../db/persistent_backup');
        scheduleSavePersistentBackup();
      } catch (bkErr) {}
      return { created: true, isDuplicate: false, patient: created };
    } catch (e) {
      console.error('[PatientService.createPatient SQLite Error]', e.message);
    }

    const fallbackPatient = {
      id: patientId,
      hospital_id: hospitalId,
      patient_code: patientCode,
      name,
      phone: normalizedPhone,
      alternate_phone: altPhone,
      age,
      date_of_birth: dob,
      gender,
      preferred_language: lang,
      address,
      city,
      source,
      consent_status: consent,
      notes,
      created_at: new Date().toISOString()
    };
    mockDb.patients.unshift(fallbackPatient);
    return { created: true, isDuplicate: false, patient: fallbackPatient };
  }

  /**
   * List Patients with filters & search
   */
  async listPatients(hospitalId, { search = '', gender = '', page = 1, limit = 50 } = {}) {
    try {
      let sql = 'SELECT * FROM patients WHERE hospital_id = ?';
      const params = [hospitalId];

      if (search) {
        sql += ' AND (LOWER(name) LIKE ? OR phone LIKE ? OR LOWER(patient_code) LIKE ?)';
        const q = `%${search.toLowerCase()}%`;
        params.push(q, q, q);
      }

      if (gender) {
        sql += ' AND gender = ?';
        params.push(gender);
      }

      sql += ' ORDER BY created_at DESC';
      const allRows = await all(sql, params);
      const total = allRows.length;
      const startIndex = (page - 1) * limit;
      const paginated = allRows.slice(startIndex, startIndex + limit);

      return {
        patients: paginated,
        total,
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        totalPages: Math.ceil(total / limit)
      };
    } catch (e) {
      console.warn('[PatientService.listPatients SQLite Error]', e.message);
      let list = mockDb.patients.filter(p => p.hospital_id === hospitalId);
      if (search) {
        const q = search.toLowerCase();
        list = list.filter(p => p.name.toLowerCase().includes(q) || p.phone.includes(q) || p.patient_code.toLowerCase().includes(q));
      }
      if (gender) list = list.filter(p => p.gender === gender);
      return {
        patients: list.slice((page - 1) * limit, page * limit),
        total: list.length,
        page,
        limit,
        totalPages: Math.ceil(list.length / limit)
      };
    }
  }

  /**
   * Get Full Patient Profile with History
   */
  async getPatientProfile(hospitalId, patientId) {
    try {
      const patient = await get(
        'SELECT * FROM patients WHERE hospital_id = ? AND (id = ? OR patient_code = ?)',
        [hospitalId, patientId, patientId]
      );
      if (!patient) return null;

      const appointments = await all(
        'SELECT * FROM appointments WHERE hospital_id = ? AND (patient_id = ? OR patient_id = ?) ORDER BY appointment_date DESC, appointment_time DESC',
        [hospitalId, patient.id, patient.patient_code]
      );

      const followups = await all(
        'SELECT * FROM followups WHERE hospital_id = ? AND (patient_id = ? OR patient_id = ?) ORDER BY created_at DESC',
        [hospitalId, patient.id, patient.patient_code]
      );

      return {
        patient,
        appointments,
        followups,
        timeline: [
          ...appointments.map(a => ({ type: 'appointment', title: `Appointment (${a.status})`, date: a.created_at, details: `Doctor: ${a.doctor_name}` })),
          ...followups.map(f => ({ type: 'followup', title: `Follow-up ${f.duration_days} Days`, date: f.created_at, details: `Status: ${f.status}` }))
        ].sort((a, b) => new Date(b.date) - new Date(a.date))
      };
    } catch (e) {
      console.warn('[PatientService.getPatientProfile SQLite Error]', e.message);
      const patient = mockDb.patients.find(p => p.hospital_id === hospitalId && (p.id === patientId || p.patient_code === patientId));
      if (!patient) return null;
      return { patient, appointments: [], followups: [], timeline: [] };
    }
  }

  async deletePatient(hospitalId, patientId) {
    try {
      await run('DELETE FROM patients WHERE hospital_id = ? AND (id = ? OR patient_code = ?)', [hospitalId, patientId, patientId]);
      syncMemoryCache();
      const { savePersistentBackup } = require('../db/persistent_backup');
      await savePersistentBackup();
      return true;
    } catch (e) {
      console.warn('[PatientService.deletePatient Error]', e.message);
      return false;
    }
  }
}

module.exports = new PatientService();
