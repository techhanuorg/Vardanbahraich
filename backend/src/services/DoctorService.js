const { query, mockDb, sqlite } = require('../db');

class DoctorService {
  async listDoctors(hospitalId, { departmentId = '', status = '' } = {}) {
    let docs = mockDb.doctors.filter(d => d.hospital_id === hospitalId);
    if (status) docs = docs.filter(d => d.status === status);
    if (departmentId) docs = docs.filter(d => d.department_id === departmentId);
    return docs;
  }

  async getDoctorById(hospitalId, doctorId) {
    return mockDb.doctors.find(d => d.hospital_id === hospitalId && d.id === doctorId);
  }

  async createDoctor(hospitalId, doctorData) {
    if (!doctorData || !doctorData.name || typeof doctorData.name !== 'string' || !doctorData.name.trim()) {
      throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Doctor name is required' };
    }

    const cleanName = doctorData.name.trim();
    const newDoc = {
      id: 'doc_' + Date.now(),
      hospital_id: hospitalId,
      department_id: doctorData.department_id || 'dept_genmed',
      name: cleanName,
      photo_url: doctorData.photo_url || 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=400&auto=format&fit=crop&q=80',
      specialization: doctorData.specialization || 'General Specialist',
      qualification: doctorData.qualification || 'MBBS',
      experience_years: parseInt(doctorData.experience_years || 5, 10),
      languages: doctorData.languages || ['Hindi', 'English'],
      consultation_fee: parseFloat(doctorData.consultation_fee || 500),
      bio: doctorData.bio || '',
      available_days: doctorData.available_days || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      available_hours: doctorData.available_hours || { start: '09:00', end: '17:00', slot_duration_mins: 30 },
      status: doctorData.status || 'active',
      created_at: new Date(),
      updated_at: new Date()
    };

    mockDb.doctors.unshift(newDoc);
    if (sqlite && sqlite.syncDoctor) {
      await sqlite.syncDoctor(newDoc);
    }
    return newDoc;
  }

  async updateDoctor(hospitalId, doctorId, updateData) {
    const docIndex = mockDb.doctors.findIndex(d => d.hospital_id === hospitalId && d.id === doctorId);
    if (docIndex === -1) return null;

    mockDb.doctors[docIndex] = {
      ...mockDb.doctors[docIndex],
      ...updateData,
      updated_at: new Date()
    };

    if (sqlite && sqlite.syncDoctorUpdate) {
      await sqlite.syncDoctorUpdate(doctorId, updateData);
    }

    return mockDb.doctors[docIndex];
  }

  async toggleDoctorStatus(hospitalId, doctorId, newStatus) {
    return await this.updateDoctor(hospitalId, doctorId, { status: newStatus });
  }

  async deleteDoctor(hospitalId, doctorId) {
    const initialLen = mockDb.doctors.length;
    mockDb.doctors = mockDb.doctors.filter(d => !(d.hospital_id === hospitalId && d.id === doctorId));
    if (sqlite && sqlite.syncDoctorDelete) {
      await sqlite.syncDoctorDelete(doctorId);
    }
    return mockDb.doctors.length < initialLen;
  }
}

module.exports = new DoctorService();
