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
    const address = patientData.address !== undefined && patientData.address !== null ? patientData.address : 'Bahraich';
    const city = patientData.city !== undefined && patientData.city !== null ? patientData.city : 'Bahraich';
    const source = patientData.source || 'whatsapp';
    const consent = patientData.consent_status || 'opted_in';
    const notes = patientData.notes || '';

    try {
      await run(
        `INSERT INTO patients (id, hospital_id, patient_code, name, phone, alternate_phone, age, gender, preferred_language, address, city, source, consent_status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [patientId, hospitalId, patientCode, name, normalizedPhone, altPhone, age, gender, lang, address, city, source, consent, notes]
      );

      const created = await get('SELECT * FROM patients WHERE id = ?', [patientId]);
      if (created && !mockDb.patients.some((p) => p.id === created.id)) {
        mockDb.patients.unshift(created);
      }
      await this.recordConsentLog(hospitalId, {
        patientId: created?.id || patientId,
        patientName: name,
        phone: normalizedPhone,
        consentStatus: consent,
        action: consent === 'opted_out' ? 'OPT_OUT' : 'OPT_IN',
        source,
        reason: 'Patient registration consent'
      });
      syncMemoryCache('patients');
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

  async recordConsentLog(hospitalId, { patientId = null, patientName = '', phone = '', consentStatus = 'opted_in', action = 'OPT_IN', source = 'whatsapp', reason = '' }) {
    const id = 'cns_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const nowIso = new Date().toISOString();
    try {
      await run(
        `INSERT INTO consent_logs (id, hospital_id, patient_id, patient_name, phone, consent_status, action, source, reason, recorded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, hospitalId, patientId, patientName || 'Patient', phone, consentStatus, action, source, reason, nowIso]
      );
      syncMemoryCache('consent_logs');
    } catch (e) {}
    return { id, hospital_id: hospitalId, patient_id: patientId, patient_name: patientName, phone, consent_status: consentStatus, action, source, reason, recorded_at: nowIso };
  }

  async setConsentStatus(hospitalId, rawPhone, consentStatusOrOpts = 'opted_out', source = 'whatsapp', reason = '') {
    let consentStatus = consentStatusOrOpts;
    let src = source;
    let rsn = reason;
    if (consentStatusOrOpts && typeof consentStatusOrOpts === 'object') {
      consentStatus = consentStatusOrOpts.consentStatus || (consentStatusOrOpts.optOut ? 'opted_out' : 'opted_in');
      src = consentStatusOrOpts.source || source;
      rsn = consentStatusOrOpts.reason || reason;
    }
    const norm = normalizePhoneNumber(rawPhone);
    const searchPhone = norm.valid ? norm.normalized : String(rawPhone || '').replace(/[^\d]/g, '');
    const last10 = searchPhone.slice(-10);
    const nowIso = new Date().toISOString();
    const optOutAt = consentStatus === 'opted_out' ? nowIso : null;

    if (!last10 || last10.length < 10) return { updated: 0 };

    let updated = 0;
    let matchedPatient = null;
    try {
      const candidates = await all(
        `SELECT id, name, phone FROM patients WHERE hospital_id = ? AND (phone = ? OR phone = ? OR phone LIKE ?) LIMIT 10`,
        [hospitalId, searchPhone, '+' + searchPhone, `%${last10}`]
      );
      for (const row of candidates) {
        const pNorm = normalizePhoneNumber(row.phone);
        const pDigits = pNorm.valid ? pNorm.normalized : String(row.phone || '').replace(/[^\d]/g, '');
        if (pDigits.slice(-10) === last10) {
          matchedPatient = row;
          await run(
            `UPDATE patients SET consent_status = ?, wa_opt_out_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND hospital_id = ?`,
            [consentStatus, optOutAt, row.id, hospitalId]
          );
          updated++;
        }
      }

      await this.recordConsentLog(hospitalId, {
        patientId: matchedPatient?.id || null,
        patientName: matchedPatient?.name || 'WhatsApp Contact',
        phone: searchPhone,
        consentStatus,
        action: consentStatus === 'opted_out' ? 'STOP_OPT_OUT' : 'START_OPT_IN',
        source: src,
        reason: rsn || (consentStatus === 'opted_out' ? 'Patient sent STOP opt-out' : 'Patient opted in via START')
      });

      if (consentStatus === 'opted_out') {
        const allPending = await all(
          `SELECT id, phone FROM campaign_recipients WHERE hospital_id = ? AND status IN ('pending', 'deferred')`,
          [hospitalId]
        );
        for (const cr of allPending) {
          const crDigits = String(cr.phone || '').replace(/[^\d]/g, '');
          if (crDigits.slice(-10) === last10) {
            await run(
              `UPDATE campaign_recipients SET status = 'opted_out', last_error = 'Patient sent STOP opt-out' WHERE id = ?`,
              [cr.id]
            );
          }
        }
      }

      syncMemoryCache('patients');
      syncMemoryCache('campaign_recipients');
      const { scheduleSavePersistentBackup } = require('../db/persistent_backup');
      scheduleSavePersistentBackup();
    } catch (e) {
      console.warn('[PatientService.setConsentStatus Error]', e.message);
    }

    for (const p of mockDb.patients) {
      if (p.hospital_id === hospitalId) {
        const pDigits = String(p.phone || '').replace(/[^\d]/g, '');
        if (pDigits.slice(-10) === last10) {
          p.consent_status = consentStatus;
          p.wa_opt_out_at = optOutAt;
        }
      }
    }

    return { updated, consent_status: consentStatus, phone: searchPhone };
  }

  async isOptedOut(hospitalId, rawPhone) {
    const norm = normalizePhoneNumber(rawPhone);
    const searchPhone = norm.valid ? norm.normalized : String(rawPhone || '').replace(/[^\d]/g, '');
    const last10 = searchPhone.slice(-10);
    if (!last10 || last10.length < 10) return false;

    try {
      const candidates = await all(
        `SELECT phone, consent_status FROM patients WHERE hospital_id = ? AND consent_status = 'opted_out'`,
        [hospitalId]
      );
      if (candidates.some((p) => String(p.phone || '').replace(/[^\d]/g, '').slice(-10) === last10)) {
        return true;
      }
    } catch (e) {}

    return mockDb.patients.some(
      (p) =>
        p.hospital_id === hospitalId &&
        p.consent_status === 'opted_out' &&
        String(p.phone || '').replace(/[^\d]/g, '').slice(-10) === last10
    );
  }

  async deletePatient(hospitalId, patientId) {
    try {
      await run('DELETE FROM patients WHERE hospital_id = ? AND (id = ? OR patient_code = ?)', [hospitalId, patientId, patientId]);
      syncMemoryCache('patients');
      const { savePersistentBackup } = require('../db/persistent_backup');
      await savePersistentBackup();
      return true;
    } catch (e) {
      console.warn('[PatientService.deletePatient Error]', e.message);
      return false;
    }
  }

  /**
   * List all saved family members linked to a WhatsApp phone number (plus primary Self record)
   */
  async listFamilyMembersByPhone(hospitalId, rawPhone) {
    const norm = normalizePhoneNumber(rawPhone);
    const searchPhone = norm.valid ? norm.normalized : String(rawPhone || '').replace(/[^\d]/g, '');
    const last10 = searchPhone.slice(-10);
    if (!last10 || last10.length < 6) return [];

    let savedMembers = [];
    try {
      const rows = await all(
        `SELECT * FROM family_members WHERE hospital_id = ? ORDER BY created_at ASC`,
        [hospitalId]
      );
      savedMembers = rows.filter((m) => String(m.phone || '').replace(/[^\d]/g, '').slice(-10) === last10);
    } catch (e) {
      savedMembers = (mockDb.family_members || []).filter(
        (m) => m.hospital_id === hospitalId && String(m.phone || '').replace(/[^\d]/g, '').slice(-10) === last10
      );
    }

    const primary = await this.findByPhone(hospitalId, searchPhone).catch(() => null);
    if (
      primary &&
      primary.name &&
      !['WhatsApp User', 'Valued Patient', 'Unknown Patient'].includes(primary.name) &&
      !savedMembers.some((m) => m.member_name.toLowerCase() === primary.name.toLowerCase())
    ) {
      savedMembers.unshift({
        id: 'self_' + primary.id,
        hospital_id: hospitalId,
        phone: searchPhone,
        member_name: primary.name,
        relation: 'Self',
        age: primary.age || null,
        gender: primary.gender || null,
        is_primary_patient: true
      });
    }

    return savedMembers;
  }

  /**
   * Add or update a family member under a WhatsApp phone number
   */
  async upsertFamilyMember(hospitalId, { phone, member_name, relation = 'Self', age = null, gender = null }) {
    const norm = normalizePhoneNumber(phone);
    const cleanPhone = norm.valid ? norm.normalized : String(phone || '').replace(/[^\d]/g, '');
    const cleanName = String(member_name || '').trim();
    const cleanRelation = String(relation || 'Self').trim() || 'Self';
    if (!cleanPhone || !cleanName) return null;

    const last10 = cleanPhone.slice(-10);
    try {
      const existingRows = await all(
        `SELECT * FROM family_members WHERE hospital_id = ?`,
        [hospitalId]
      );
      const match = existingRows.find(
        (m) =>
          String(m.phone || '').replace(/[^\d]/g, '').slice(-10) === last10 &&
          m.member_name.toLowerCase() === cleanName.toLowerCase()
      );
      if (match) {
        const nextAge = age !== null && age !== undefined ? parseInt(age, 10) : match.age;
        const nextGender = gender || match.gender;
        await run(
          `UPDATE family_members SET relation = ?, age = ?, gender = ?, phone = ? WHERE id = ?`,
          [cleanRelation, nextAge, nextGender, cleanPhone, match.id]
        );
        syncMemoryCache('family_members');
        return { ...match, relation: cleanRelation, age: nextAge, gender: nextGender, phone: cleanPhone };
      }

      const id = 'fam_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const numAge = age !== null && age !== undefined ? parseInt(age, 10) : null;
      await run(
        `INSERT INTO family_members (id, hospital_id, phone, member_name, relation, age, gender)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, hospitalId, cleanPhone, cleanName, cleanRelation, Number.isNaN(numAge) ? null : numAge, gender || null]
      );
      syncMemoryCache('family_members');
      const { scheduleSavePersistentBackup } = require('../db/persistent_backup');
      scheduleSavePersistentBackup();
      return { id, hospital_id: hospitalId, phone: cleanPhone, member_name: cleanName, relation: cleanRelation, age: numAge, gender: gender || null };
    } catch (e) {
      console.warn('[PatientService.upsertFamilyMember Error]', e.message);
      return null;
    }
  }
}

module.exports = new PatientService();
