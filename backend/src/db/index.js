const { Pool } = require('pg');
const dotenv = require('dotenv');
dotenv.config();

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/techhanu_hospital';

let pool;
let isPgConnected = false;

// Vardan Hospital In-Memory Data Store
const mockDb = {
  hospitals: [
    {
      id: 'hosp_techhanu_001',
      name: 'Vardan Hospital',
      code: 'VARDAN_BAHRAICH',
      phone: '+919812345678',
      email: 'admin@vardanhospital.com',
      address: 'RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich, UP - 271801',
      status: 'active',
      settings: { auto_reminder_hours: [24, 2], language_default: 'hi' },
      created_at: new Date()
    }
  ],
  users: [
    {
      id: 'usr_super_admin',
      hospital_id: 'hosp_techhanu_001',
      name: 'Vardan System Admin',
      email: 'superadmin@techhanu.com',
      phone: '+919800000000',
      password_hash: '$2a$10$wE9K/v4d71e.O6N23s.XQ.Z5R0a6R8m/8Qe8Z7nN71xP2qZ6hP.C2', // HospitalAdmin@2026
      role: 'SUPER_ADMIN',
      status: 'active'
    },
    {
      id: 'usr_hosp_admin',
      hospital_id: 'hosp_techhanu_001',
      name: 'Vardan Hospital Administrator',
      email: 'admin@techhanuhospital.com',
      phone: '+919812345678',
      password_hash: '$2a$10$wE9K/v4d71e.O6N23s.XQ.Z5R0a6R8m/8Qe8Z7nN71xP2qZ6hP.C2', // HospitalAdmin@2026
      role: 'HOSPITAL_ADMIN',
      status: 'active'
    }
  ],
  departments: [
    { id: 'dept_genmed', hospital_id: 'hosp_techhanu_001', name: 'General Medicine', description: 'Primary Care & General Physician', head_doctor_name: 'Dr. Amit Sharma' },
    { id: 'dept_neuro', hospital_id: 'hosp_techhanu_001', name: 'Neurology (Visiting Super-Specialists)', description: 'Brain & Nerve Care Camps', head_doctor_name: 'Dr. Neha Verma' },
    { id: 'dept_pedia', hospital_id: 'hosp_techhanu_001', name: 'Pediatrics', description: 'Child Care & Vaccinations', head_doctor_name: 'Dr. Priya Gupta' }
  ],
  doctors: [
    {
      id: 'doc_amit_sharma',
      hospital_id: 'hosp_techhanu_001',
      department_id: 'dept_genmed',
      name: 'Dr. Amit Sharma',
      photo_url: '',
      specialization: 'General Physician & General Medicine Specialist',
      qualification: 'MBBS, MD (General Medicine)',
      experience_years: 12,
      languages: ['Hindi', 'English'],
      consultation_fee: 400,
      bio: 'Expert general physician catering to primary healthcare, fever, diabetes, hypertension, and emergency care.',
      available_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      available_hours: { start: '09:00', end: '20:00', slot_duration_mins: 20 },
      status: 'active'
    },
    {
      id: 'doc_neha_verma',
      hospital_id: 'hosp_techhanu_001',
      department_id: 'dept_neuro',
      name: 'Dr. Neha Verma',
      photo_url: '',
      specialization: 'Visiting Senior Neurologist',
      qualification: 'MBBS, MD, DM (Neurology)',
      experience_years: 15,
      languages: ['Hindi', 'English'],
      consultation_fee: 1000,
      bio: 'Senior visiting neurologist leading dedicated neurology consultation camps at Vardan Hospital.',
      available_days: ['Saturday', 'Sunday'],
      available_hours: { start: '10:00', end: '16:00', slot_duration_mins: 30 },
      status: 'active'
    },
    {
      id: 'doc_raj_kumar',
      hospital_id: 'hosp_techhanu_001',
      department_id: 'dept_genmed',
      name: 'Dr. Raj Kumar',
      photo_url: '',
      specialization: 'General Physician & Emergency Medical Officer',
      qualification: 'MBBS',
      experience_years: 10,
      languages: ['Hindi', 'English'],
      consultation_fee: 300,
      bio: '24x7 Emergency and General Physician at Vardan Hospital Bahraich.',
      available_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      available_hours: { start: '00:00', end: '23:59', slot_duration_mins: 15 },
      status: 'active'
    }
  ],
  patients: [
    {
      id: 'pat_ramesh_kumar',
      hospital_id: 'hosp_techhanu_001',
      patient_code: 'PAT-10001',
      name: 'Ramesh Kumar',
      phone: '919876543210',
      alternate_phone: '',
      age: 42,
      gender: 'male',
      preferred_language: 'hi',
      address: 'Nazir Pura',
      city: 'Bahraich',
      source: 'whatsapp',
      consent_status: 'opted_in',
      notes: 'General Physician Checkup',
      created_at: new Date()
    },
    {
      id: 'pat_sunita_devi',
      hospital_id: 'hosp_techhanu_001',
      patient_code: 'PAT-10002',
      name: 'Sunita Devi',
      phone: '919823456789',
      alternate_phone: '',
      age: 38,
      gender: 'female',
      preferred_language: 'hinglish',
      address: 'RTO Office Road',
      city: 'Bahraich',
      source: 'whatsapp',
      consent_status: 'opted_in',
      notes: 'Neurology Consultation Camp registration',
      created_at: new Date()
    }
  ],
  appointments: [
    {
      id: 'apt_1001',
      hospital_id: 'hosp_techhanu_001',
      appointment_code: 'VRD-10482',
      patient_id: 'pat_ramesh_kumar',
      patient_name: 'Ramesh Kumar',
      doctor_id: 'doc_amit_sharma',
      doctor_name: 'Dr. Amit Sharma',
      department_id: 'dept_genmed',
      appointment_date: new Date().toISOString().split('T')[0],
      appointment_time: '09:30:00',
      status: 'confirmed',
      booking_source: 'whatsapp',
      notes: 'General Checkup at Vardan Hospital',
      created_at: new Date()
    }
  ],
  followups: [
    {
      id: 'fol_2001',
      hospital_id: 'hosp_techhanu_001',
      patient_id: 'pat_ramesh_kumar',
      patient_name: 'Ramesh Kumar',
      doctor_id: 'doc_amit_sharma',
      doctor_name: 'Dr. Amit Sharma',
      appointment_id: 'apt_1001',
      start_date: new Date(Date.now() - 5 * 86400000).toISOString().split('T')[0],
      duration_days: 7,
      followup_date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
      status: 'scheduled',
      reason: 'Medication Course & BP Review',
      created_at: new Date()
    }
  ],
  message_templates: [],
  messages: [],
  campaigns: [],
  campaign_recipients: [],
  imports: [],
  google_connections: [],
  whatsapp_sessions: [],
  human_handoffs: [],
  audit_logs: [],
  webhook_events: new Set()
};

try {
  pool = new Pool({ connectionString, connectionTimeoutMillis: 3000 });
  pool.query('SELECT NOW()', (err, res) => {
    if (err) {
      console.warn('⚠️ PostgreSQL connection unavailable. Using Vardan Hospital In-Memory Store.');
      isPgConnected = false;
    } else {
      console.log('✅ PostgreSQL connected successfully:', res.rows[0].now);
      isPgConnected = true;
    }
  });
} catch (e) {
  isPgConnected = false;
}

async function query(text, params = []) {
  if (isPgConnected && pool) {
    try { return await pool.query(text, params); } catch (err) { throw err; }
  }
  return { rows: [], rowCount: 0 };
}

async function transaction(callback) {
  if (isPgConnected && pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } else {
    return await callback({ query: async (text, params) => mockDb });
  }
}

module.exports = {
  query,
  transaction,
  isPgConnected: () => isPgConnected,
  mockDb
};
