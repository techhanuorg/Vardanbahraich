const { Pool } = require('pg');
const dotenv = require('dotenv');
dotenv.config();

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/techhanu_hospital';

let pool;
let isPgConnected = false;

// Vardan Hospital In-Memory Data Store (Single Source of Truth)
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
      keywords: 'timing, open, samay, time, 24x7, emergency, kab khula, kab tak open hai, khulta',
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
    },
    {
      id: 'faq_106',
      hospital_id: 'hosp_techhanu_001',
      question: 'Neurology Camp kab lagta hai aur Senior Doctor kab aate hain?',
      answer: '🧠 Visiting Senior Neurologist Dr. Neha Verma dwara Vardan Hospital Bahraich mein Har Saturday aur Sunday ko Special Neurology Camp aayojit kiya jata hai (Timing: 10:00 AM se 04:00 PM).\nConsultation Fee: ₹1000. Prior booking ke liye WhatsApp par 1 dabaayein.',
      category: 'Timings',
      keywords: 'neuro, neurologist, brain, dimag, camp, saturday, sunday, neha verma, camp kab hai',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_107',
      hospital_id: 'hosp_techhanu_001',
      question: 'Blood Test, Pathology Lab aur Digital X-Ray ki suvidha hai kya?',
      answer: '🔬 Haan, Vardan Hospital mein In-House Pathology Lab aur Digital X-Ray unit 24 Ghante uplabdh hai. CBC, LFT, KFT, ECG aur Routine Blood Tests ki report samay par di jaati hai.',
      category: 'Services',
      keywords: 'blood test, pathology, lab, x-ray, ecg, test, khun ki janch, report',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_108',
      hospital_id: 'hosp_techhanu_001',
      question: 'Ambulance ki suvidha uplabdh hai kya?',
      answer: '🚑 Haan, Vardan Hospital Bahraich mein 24x7 Patient Transport aur Emergency Ambulance service uplabdh hai.\n📞 Emergency Helpline: +91 98123 45678',
      category: 'Emergency',
      keywords: 'ambulance, gadi, transport, emergency vehicle, rto road',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_109',
      hospital_id: 'hosp_techhanu_001',
      question: 'Ayushman Card ya Health Insurance chalta hai kya?',
      answer: '💳 Vardan Hospital mein cashless TPA Insurance aur Ayushman Bharat registration desk uplabdh hai. Kripya apna Ayushman Card / Health Card aur Aadhaar Card reception par dikhayein.',
      category: 'Fees',
      keywords: 'ayushman, card, insurance, free, cashless, tpa, policy, sarkari card',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_110',
      hospital_id: 'hosp_techhanu_001',
      question: 'Parking aur Wheelchair ki suvidha hai kya?',
      answer: '♿ Haan, Vardan Hospital campus mein spacious Car & Bike Parking aur Senior Citizens & Patients ke liye Wheelchair & Ramp facility uplabdh hai.',
      category: 'Services',
      keywords: 'parking, wheelchair, ramp, car, bike, gadi parking, stretcher',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_111',
      hospital_id: 'hosp_techhanu_001',
      question: 'Patient se milne ka samay (Visiting Hours) kya hai?',
      answer: '🕰️ Patient Visiting Hours: Subah 11:00 AM se 01:00 PM tak aur Shaam 05:00 PM se 07:00 PM tak. Infection control ke liye ek samay par kewal 2 attendant/visitor hi allowed hain.',
      category: 'Timings',
      keywords: 'visiting, milna, visitor, samay, attendant, patient se milna',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_112',
      hospital_id: 'hosp_techhanu_001',
      question: 'Dr. Amit Sharma General Physician ki OPD timings kya hain?',
      answer: '👨‍⚕️ Dr. Amit Sharma (General Physician & General Medicine) ki OPD Monday se Saturday subah 09:00 AM se shaam 08:00 PM tak khuli rehti hai. Consultation Fee: ₹400.',
      category: 'Timings',
      keywords: 'amit sharma, opd, general medicine, physician, dr amit',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_113',
      hospital_id: 'hosp_techhanu_001',
      question: 'Appointment kaise book karein / Procedure kya hai?',
      answer: '📱 Appointment book karne ke liye WhatsApp par 1 reply karein ya reception hotline +91 98123 45678 par call karein. Aapko instant daily token number aur confirm slot mil jayega.',
      category: 'General',
      keywords: 'appointment, book, kaise, tarika, slot, token, parchi',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_114',
      hospital_id: 'hosp_techhanu_001',
      question: 'ICU aur Patient Admission suvidha hai kya?',
      answer: '🏥 Haan, Vardan Hospital Bahraich mein Fully Equipped ICU (Intensive Care Unit), General Ward, Semi-Private aur Private Deluxe Rooms ki 24x7 admission facility uplabdh hai.',
      category: 'Services',
      keywords: 'icu, admission, bharti, ward, room, bed, admit',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_115',
      hospital_id: 'hosp_techhanu_001',
      question: 'Child Specialist / Bachho ke doctor kab milenge?',
      answer: '👶 Dr. Priya Gupta (Pediatrics & Child Specialist) Vardan Hospital mein Monday se Saturday (10:00 AM - 05:00 PM) tak uplabdh rehte hain. Vaccination & Newborn care available.',
      category: 'Timings',
      keywords: 'child, bachha, pediatric, priya gupta, vaccine, teeka, newborn',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_116',
      hospital_id: 'hosp_techhanu_001',
      question: 'Emergency Doctor Dr. Raj Kumar ki timing kya hai?',
      answer: '🚨 Dr. Raj Kumar (General Physician & Emergency Medical Officer) Vardan Hospital emergency unit mein 24 Ghante (24x7) uplabdh rehte hain. Fee: ₹300.',
      category: 'Emergency',
      keywords: 'raj kumar, raj, emergency doctor, raat me doctor, 24x7 doctor',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_117',
      hospital_id: 'hosp_techhanu_001',
      question: 'Report WhatsApp par mil sakti hai kya?',
      answer: '📄 Haan, Pathology Lab aur X-Ray test reports ready hone par patient ke registered WhatsApp number par PDF format mein bhej di jaati hain.',
      category: 'Services',
      keywords: 'report, pdf, whatsapp, online report, result',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_118',
      hospital_id: 'hosp_techhanu_001',
      question: 'Payment ke liye UPI, PhonePe, Paytm ya Card chalta hai kya?',
      answer: '💳 Haan, Vardan Hospital reception par Cash ke elawa UPI (GPay, PhonePe, Paytm), Debit Card aur Credit Card accept kiye jaate hain.',
      category: 'Fees',
      keywords: 'payment, upi, phonepe, gpay, paytm, card, cash, paise',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_119',
      hospital_id: 'hosp_techhanu_001',
      question: 'Sunday ko kaun se doctor milenge?',
      answer: '🗓️ Sunday ko Vardan Hospital mein 24x7 Emergency Care & Emergency Doctor available rehte hain. Iske elawa Visiting Senior Neurologist Dr. Neha Verma Camp (10 AM - 4 PM) lagta hai.',
      category: 'Timings',
      keywords: 'sunday, itwar, ravivar, chutti, sunday open',
      status: 'active',
      created_at: new Date()
    },
    {
      id: 'faq_120',
      hospital_id: 'hosp_techhanu_001',
      question: 'Appointment cancel ya reschedule kaise karein?',
      answer: '🔄 Appointment reschedule ya cancel karne ke liye WhatsApp par "reset" likhein ya Reception Helpline +91 98123 45678 par call karke bataayein.',
      category: 'General',
      keywords: 'cancel, reschedule, date badlo, time badlo, radd',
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
  suggested_faqs: [],
  webhook_events: new Set(),
  wards: [],
  beds: [],
  emergency_cases: [],
  bills: [],
  payments: [],
  lab_tests: [],
  lab_orders: [],
  radiology_orders: [],
  expenses: [],
  staff: []
};

const sqlite = require('./sqlite');

// Automatically initialize SQLite Schema and hydrate mockDb on startup
const initPromise = (async function initSqliteStore() {
  try {
    await sqlite.initSchema();
    const loaded = await sqlite.loadAllData();
    if (loaded) {
      if (loaded.hospitals?.length) mockDb.hospitals = loaded.hospitals;
      if (loaded.users?.length) mockDb.users = loaded.users;
      if (loaded.departments?.length) mockDb.departments = loaded.departments;
      if (loaded.doctors?.length) mockDb.doctors = loaded.doctors;
      if (loaded.patients?.length) mockDb.patients = loaded.patients;
      if (loaded.appointments?.length) mockDb.appointments = loaded.appointments;
      if (loaded.wards?.length) mockDb.wards = loaded.wards;
      if (loaded.beds?.length) mockDb.beds = loaded.beds;
      if (loaded.emergency_cases?.length) mockDb.emergency_cases = loaded.emergency_cases;
      if (loaded.bills?.length) mockDb.bills = loaded.bills;
      if (loaded.payments?.length) mockDb.payments = loaded.payments;
      if (loaded.lab_tests?.length) mockDb.lab_tests = loaded.lab_tests;
      if (loaded.lab_orders?.length) mockDb.lab_orders = loaded.lab_orders;
      if (loaded.radiology_orders?.length) mockDb.radiology_orders = loaded.radiology_orders;
      if (loaded.expenses?.length) mockDb.expenses = loaded.expenses;
      if (loaded.staff?.length) mockDb.staff = loaded.staff;
      if (loaded.faqs?.length) mockDb.faqs = loaded.faqs;
      if (loaded.followups?.length) mockDb.followups = loaded.followups;
      if (loaded.human_handoffs?.length) mockDb.human_handoffs = loaded.human_handoffs;
      if (loaded.messages?.length) mockDb.messages = loaded.messages;
      console.log(`💾 [Persistence Engine] mockDb successfully hydrated with SQLite persistent storage (${mockDb.doctors.length} doctors, ${mockDb.beds.length} beds, ${mockDb.patients.length} patients).`);
    }
  } catch (err) {
    console.warn('⚠️ SQLite storage init error:', err.message);
  }
})();

try {
  pool = new Pool({ connectionString, connectionTimeoutMillis: 3000 });
  pool.query('SELECT NOW()', (err, res) => {
    if (err) {
      console.warn('⚠️ PostgreSQL connection unavailable. Using Vardan Hospital SQLite & In-Memory Store.');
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
  mockDb,
  sqlite,
  initPromise
};

