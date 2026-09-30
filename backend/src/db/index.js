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
  faqs: [
    {
      id: 'faq_101',
      hospital_id: 'hosp_techhanu_001',
      question: 'Vardan Hospital kahan hai / Address kya hai?',
      answer: '📍 Vardan Hospital, RTO Office Road, Adnan Complex ke paas, Nazir Pura, Bahraich, Uttar Pradesh (Pin: 271801).\n📞 Helpline: +91 98123 45678',
      category: 'Location',
      keywords: 'address, location, kahan, rto, rasta, map, pata, location batao',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_102',
      hospital_id: 'hosp_techhanu_001',
      question: 'Hospital ke khulne ka samay / Timings kya hai?',
      answer: '⏰ Vardan Hospital 24 Ghante Khula rehta hai (24x7 Emergency Services).\nGeneral Medicine OPD Mon-Sat (09:00 AM - 08:00 PM) tak chalti hai.',
      category: 'Timings',
      keywords: 'timing, open, samay, time, 24x7, emergency, kab khula, kab tak open hai',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_103',
      hospital_id: 'hosp_techhanu_001',
      question: 'Doctor ki fees kitni hai?',
      answer: '💵 General Physician Consultation Fee: ₹400 | Emergency Doctor Fee: ₹300 | Visiting Senior Neurologist Camp Fee: ₹1000.',
      category: 'Fees',
      keywords: 'fee, fees, kitna lagega, paise, consultation, charge, kitne paise',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_104',
      hospital_id: 'hosp_techhanu_001',
      question: 'Dawa dukan / Pharmacy suvidha hai kya?',
      answer: '💊 Haan, Vardan Hospital ke andar 24x7 In-House Chemist Shop (Dawa Dukan) uplabdh hai jahan sabhi certified dawaiyaan milti hain.',
      category: 'Services',
      keywords: 'dawa, medicine, chemist, pharmacy, medical store, tablet, syrup',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_105',
      hospital_id: 'hosp_techhanu_001',
      question: '24x7 Emergency helpline aur suvidha kya hai?',
      answer: '🚨 Vardan Hospital mein 24 Hours Emergency medical care uplabdh hai.\n📞 Emergency Line: +91 98123 45678',
      category: 'Emergency',
      keywords: 'emergency, accident, ambulance, helpline, serious, khoon, chest pain',
      status: 'active',
      created_at: new Date()
    }
  ],
  patients: [],
  appointments: [],
  followups: [],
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
