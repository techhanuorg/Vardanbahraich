const { query, run, get, all, syncMemoryCache, syncTable, safeJsonParse, mockDb } = require('../db');

function normalizeCsvField(val) {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (Array.isArray(val)) {
    return val.map((v) => String(v || '').trim()).filter(Boolean).join(', ') || null;
  }
  const s = String(val).trim();
  return s || null;
}

class DoctorService {
  async listDoctors(hospitalId, { departmentId = '', status = 'active' } = {}) {
    try {
      let sql = 'SELECT * FROM doctors WHERE hospital_id = ?';
      const params = [hospitalId || 'hosp_techhanu_001'];

      if (status) {
        sql += ' AND status = ?';
        params.push(status);
      }
      if (departmentId) {
        sql += ' AND department_id = ?';
        params.push(departmentId);
      }

      sql += ' ORDER BY name ASC';
      let rows = await all(sql, params);

      // If no doctors found with strict filter, fallback to default hospital
      if ((!rows || rows.length === 0) && hospitalId !== 'hosp_techhanu_001') {
        rows = await all('SELECT * FROM doctors WHERE hospital_id = ?' + (status ? ' AND status = ?' : ''), status ? ['hosp_techhanu_001', status] : ['hosp_techhanu_001']);
      }

      if (rows && rows.length > 0) {
        return rows.map((doc) => ({
          ...doc,
          languages: safeJsonParse(doc.languages, ['Hindi', 'English']),
          available_days: safeJsonParse(doc.available_days, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
          available_hours: safeJsonParse(doc.available_hours, { start: '09:00', end: '20:00', slot_duration_mins: 20 })
        }));
      }
    } catch (err) {
      console.warn('[DoctorService.listDoctors SQLite Error]', err.message);
    }

    // Fallback to in-memory cache
    let docs = mockDb.doctors.filter((d) => d.hospital_id === (hospitalId || 'hosp_techhanu_001'));
    if (status) docs = docs.filter((d) => d.status === status);
    if (departmentId) docs = docs.filter((d) => d.department_id === departmentId);
    return docs;
  }

  async getDoctorById(hospitalId, doctorId) {
    try {
      const doc = await get('SELECT * FROM doctors WHERE (hospital_id = ? OR hospital_id = ?) AND id = ?', [hospitalId || 'hosp_techhanu_001', 'hosp_techhanu_001', doctorId]);
      if (doc) {
        return {
          ...doc,
          languages: safeJsonParse(doc.languages, ['Hindi', 'English']),
          available_days: safeJsonParse(doc.available_days, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
          available_hours: safeJsonParse(doc.available_hours, { start: '09:00', end: '20:00', slot_duration_mins: 20 })
        };
      }
    } catch (err) {
      console.warn('[DoctorService.getDoctorById SQLite Error]', err.message);
    }

    return mockDb.doctors.find((d) => (d.hospital_id === hospitalId || d.hospital_id === 'hosp_techhanu_001') && d.id === doctorId);
  }

  async createDoctor(hospitalId, doctorData) {
    const newDocId = 'doc_' + Date.now();
    const languages = JSON.stringify(doctorData.languages || ['Hindi', 'English']);
    const available_days = JSON.stringify(doctorData.available_days || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
    const available_hours = JSON.stringify(doctorData.available_hours || { start: '09:00', end: '20:00', slot_duration_mins: 20 });
    const fee = parseFloat(doctorData.consultation_fee || 400);
    const exp = parseInt(doctorData.experience_years || 5, 10);
    const photo = doctorData.photo_url || '/doctors/dr_avatar_medicine.svg';
    const expertise_summary = doctorData.expertise_summary !== undefined ? (String(doctorData.expertise_summary || '').trim() || null) : null;
    const specialization_tags = normalizeCsvField(doctorData.specialization_tags) ?? null;
    const services_offered = normalizeCsvField(doctorData.services_offered) ?? null;

    let deptId = doctorData.department_id;
    if (!deptId && doctorData.department) {
      const dLower = String(doctorData.department).toLowerCase();
      if (dLower.includes('neuro')) deptId = 'dept_neuro';
      else if (dLower.includes('ped') || dLower.includes('child')) deptId = 'dept_pedia';
      else if (dLower.includes('emerg') || dLower.includes('trauma')) deptId = 'dept_emergency';
      else deptId = 'dept_genmed';
    }
    if (!deptId) deptId = 'dept_genmed';

    const hId = hospitalId || 'hosp_techhanu_001';

    try {
      await run(
        `INSERT INTO doctors (id, hospital_id, department_id, name, photo_url, specialization, qualification, experience_years, languages, consultation_fee, bio, available_days, available_hours, expertise_summary, specialization_tags, services_offered, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newDocId,
          hId,
          deptId,
          doctorData.name,
          photo,
          doctorData.specialization || 'General Specialist',
          doctorData.qualification || 'MBBS',
          exp,
          languages,
          fee,
          doctorData.bio || '',
          available_days,
          available_hours,
          expertise_summary,
          specialization_tags,
          services_offered,
          doctorData.status || 'active'
        ]
      );
      // Clear manual_clears.doctors flag if staff manually adds a doctor
      try {
        const hRow = await get('SELECT settings FROM hospitals WHERE id = ?', [hId]);
        const s = safeJsonParse(hRow?.settings, {});
        if (s?.manual_clears?.doctors) {
          s.manual_clears.doctors = false;
          await run('UPDATE hospitals SET settings = ? WHERE id = ?', [JSON.stringify(s), hId]);
        }
      } catch (e) {}
      syncTable('doctors');
    } catch (err) {
      console.error('[DoctorService.createDoctor SQLite Insert Error]', err);
    }

    const saved = await this.getDoctorById(hId, newDocId);
    if (saved) return saved;

    return {
      id: newDocId,
      hospital_id: hId,
      department_id: deptId,
      name: doctorData.name,
      photo_url: photo,
      specialization: doctorData.specialization || 'General Specialist',
      qualification: doctorData.qualification || 'MBBS',
      experience_years: exp,
      languages: doctorData.languages || ['Hindi', 'English'],
      consultation_fee: fee,
      bio: doctorData.bio || '',
      available_days: doctorData.available_days || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      available_hours: doctorData.available_hours || { start: '09:00', end: '20:00', slot_duration_mins: 20 },
      expertise_summary,
      specialization_tags,
      services_offered,
      status: doctorData.status || 'active'
    };
  }

  async updateDoctor(hospitalId, doctorId, updateData) {
    try {
      const existing = await this.getDoctorById(hospitalId, doctorId);
      if (!existing) return null;

      const name = updateData.name !== undefined ? updateData.name : existing.name;
      const deptId = updateData.department_id !== undefined ? updateData.department_id : existing.department_id;
      const photo = updateData.photo_url !== undefined ? updateData.photo_url : existing.photo_url;
      const spec = updateData.specialization !== undefined ? updateData.specialization : existing.specialization;
      const qual = updateData.qualification !== undefined ? updateData.qualification : existing.qualification;
      const exp = updateData.experience_years !== undefined ? parseInt(updateData.experience_years, 10) : existing.experience_years;
      const fee = updateData.consultation_fee !== undefined ? parseFloat(updateData.consultation_fee) : existing.consultation_fee;
      const bio = updateData.bio !== undefined ? updateData.bio : existing.bio;
      const status = updateData.status !== undefined ? updateData.status : existing.status;
      const expertise_summary = updateData.expertise_summary !== undefined
        ? (String(updateData.expertise_summary || '').trim() || null)
        : (existing.expertise_summary ?? null);
      const specialization_tags = updateData.specialization_tags !== undefined
        ? normalizeCsvField(updateData.specialization_tags)
        : (existing.specialization_tags ?? null);
      const services_offered = updateData.services_offered !== undefined
        ? normalizeCsvField(updateData.services_offered)
        : (existing.services_offered ?? null);

      const languages = updateData.languages !== undefined ? JSON.stringify(updateData.languages) : JSON.stringify(existing.languages);
      const days = updateData.available_days !== undefined ? JSON.stringify(updateData.available_days) : JSON.stringify(existing.available_days);
      const hours = updateData.available_hours !== undefined ? JSON.stringify(updateData.available_hours) : JSON.stringify(existing.available_hours);

      await run(
        `UPDATE doctors 
         SET name = ?, department_id = ?, photo_url = ?, specialization = ?, qualification = ?, experience_years = ?, languages = ?, consultation_fee = ?, bio = ?, available_days = ?, available_hours = ?, expertise_summary = ?, specialization_tags = ?, services_offered = ?, status = ?
         WHERE hospital_id = ? AND id = ?`,
        [name, deptId, photo, spec, qual, exp, languages, fee, bio, days, hours, expertise_summary, specialization_tags, services_offered, status, hospitalId, doctorId]
      );
      syncTable('doctors');
      return {
        ...existing,
        name,
        department_id: deptId,
        photo_url: photo,
        specialization: spec,
        qualification: qual,
        experience_years: exp,
        consultation_fee: fee,
        bio,
        expertise_summary,
        specialization_tags,
        services_offered,
        status,
        languages: updateData.languages !== undefined ? updateData.languages : existing.languages,
        available_days: updateData.available_days !== undefined ? updateData.available_days : existing.available_days,
        available_hours: updateData.available_hours !== undefined ? updateData.available_hours : existing.available_hours
      };
    } catch (err) {
      console.error('[DoctorService.updateDoctor SQLite Error]', err);
      return null;
    }
  }

  async toggleDoctorStatus(hospitalId, doctorId, newStatus) {
    return await this.updateDoctor(hospitalId, doctorId, { status: newStatus });
  }

  async deleteDoctor(hospitalId, doctorId) {
    try {
      const res = await run('DELETE FROM doctors WHERE hospital_id = ? AND id = ?', [hospitalId, doctorId]);
      // If admin manually deleted remaining doctors, persist flag so bootstrap won't auto-reseed them
      const rem = await get('SELECT count(*) as cnt FROM doctors WHERE hospital_id = ?', [hospitalId]).catch(() => null);
      if (rem && Number(rem.cnt) === 0) {
        try {
          const hRow = await get('SELECT settings FROM hospitals WHERE id = ?', [hospitalId]);
          const s = safeJsonParse(hRow?.settings, {});
          s.manual_clears = { ...(s.manual_clears || {}), doctors: true };
          await run('UPDATE hospitals SET settings = ? WHERE id = ?', [JSON.stringify(s), hospitalId]);
        } catch (e) {}
      }
      syncTable('doctors');
      return res.changes > 0;
    } catch (err) {
      console.error('[DoctorService.deleteDoctor SQLite Error]', err);
      return false;
    }
  }

}

module.exports = new DoctorService();
