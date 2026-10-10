const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();

const DB_DIR = path.resolve(__dirname, '../../../database');
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

const DB_PATH = path.join(DB_DIR, 'vardan_hospital.db');

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error('❌ Failed to open SQLite database:', err.message);
  } else {
    console.log(`✅ SQLite Persistent Database opened at: ${DB_PATH}`);
  }
});

// Helper functions for async/await queries
function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

async function initSchema() {
  await run(`PRAGMA foreign_keys = ON;`);

  // 1. HOSPITALS
  await run(`CREATE TABLE IF NOT EXISTS hospitals (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT UNIQUE NOT NULL,
    phone TEXT,
    email TEXT,
    address TEXT,
    status TEXT DEFAULT 'active',
    settings TEXT DEFAULT '{}',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // 2. USERS
  await run(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    status TEXT DEFAULT 'active',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // 3. DEPARTMENTS
  await run(`CREATE TABLE IF NOT EXISTS departments (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    name TEXT NOT NULL,
    description TEXT,
    head_doctor_name TEXT,
    status TEXT DEFAULT 'active'
  )`);

  // 4. DOCTORS
  await run(`CREATE TABLE IF NOT EXISTS doctors (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    department_id TEXT,
    name TEXT NOT NULL,
    photo_url TEXT,
    specialization TEXT NOT NULL,
    qualification TEXT,
    experience_years INTEGER DEFAULT 0,
    languages TEXT DEFAULT '["Hindi","English"]',
    consultation_fee REAL DEFAULT 0,
    bio TEXT,
    available_days TEXT DEFAULT '["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"]',
    available_hours TEXT DEFAULT '{"start":"09:00","end":"20:00","slot_duration_mins":20}',
    status TEXT DEFAULT 'active',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // 5. PATIENTS
  await run(`CREATE TABLE IF NOT EXISTS patients (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    patient_code TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    alternate_phone TEXT,
    age INTEGER,
    gender TEXT,
    preferred_language TEXT DEFAULT 'hi',
    address TEXT,
    city TEXT DEFAULT 'Bahraich',
    source TEXT DEFAULT 'whatsapp',
    consent_status TEXT DEFAULT 'opted_in',
    notes TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // 6. APPOINTMENTS
  await run(`CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    appointment_code TEXT NOT NULL,
    token_number TEXT,
    patient_id TEXT,
    patient_name TEXT,
    doctor_id TEXT,
    doctor_name TEXT,
    department_id TEXT,
    appointment_date TEXT NOT NULL,
    appointment_time TEXT NOT NULL,
    status TEXT DEFAULT 'confirmed',
    booking_source TEXT DEFAULT 'whatsapp',
    notes TEXT,
    cancel_reason TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // 7. WARDS
  await run(`CREATE TABLE IF NOT EXISTS wards (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    total_beds INTEGER DEFAULT 0,
    occupied_beds INTEGER DEFAULT 0,
    charge_per_day REAL DEFAULT 0
  )`);

  // 8. BEDS
  await run(`CREATE TABLE IF NOT EXISTS beds (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    ward_id TEXT,
    ward_name TEXT,
    bed_number TEXT NOT NULL,
    status TEXT DEFAULT 'available',
    patient_id TEXT,
    patient_name TEXT,
    patient_phone TEXT,
    allocated_at TEXT,
    expected_discharge TEXT,
    notes TEXT
  )`);

  // 9. BED ALLOCATIONS (Audit & history)
  await run(`CREATE TABLE IF NOT EXISTS bed_allocations (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    bed_id TEXT,
    ward_id TEXT,
    patient_id TEXT,
    patient_name TEXT,
    allocated_at TEXT,
    discharged_at TEXT,
    status TEXT DEFAULT 'active',
    notes TEXT
  )`);

  // 10. EMERGENCY CASES
  await run(`CREATE TABLE IF NOT EXISTS emergency_cases (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    case_code TEXT NOT NULL,
    patient_name TEXT NOT NULL,
    phone TEXT,
    age INTEGER,
    gender TEXT,
    triage_priority TEXT DEFAULT 'Severe',
    symptoms TEXT,
    attending_doctor TEXT,
    vitals TEXT,
    status TEXT DEFAULT 'Under Treatment',
    arrived_at TEXT DEFAULT CURRENT_TIMESTAMP,
    discharged_at TEXT,
    notes TEXT
  )`);

  // 11. BILLS & INVOICES
  await run(`CREATE TABLE IF NOT EXISTS bills (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    bill_no TEXT NOT NULL,
    patient_id TEXT,
    patient_name TEXT NOT NULL,
    patient_phone TEXT,
    bill_type TEXT DEFAULT 'OPD Consultation',
    total_amount REAL DEFAULT 0,
    discount_amount REAL DEFAULT 0,
    paid_amount REAL DEFAULT 0,
    balance_amount REAL DEFAULT 0,
    payment_status TEXT DEFAULT 'unpaid',
    payment_mode TEXT DEFAULT 'Cash',
    items_json TEXT DEFAULT '[]',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // 12. PAYMENTS
  await run(`CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    bill_id TEXT,
    amount REAL DEFAULT 0,
    payment_mode TEXT DEFAULT 'Cash',
    reference_no TEXT,
    notes TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // 13. LAB TESTS CATALOGUE
  await run(`CREATE TABLE IF NOT EXISTS lab_tests (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT DEFAULT 'Pathology',
    price REAL DEFAULT 0,
    turnaround_hours INTEGER DEFAULT 4,
    sample_type TEXT DEFAULT 'Blood'
  )`);

  // 14. LAB ORDERS
  await run(`CREATE TABLE IF NOT EXISTS lab_orders (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    order_no TEXT NOT NULL,
    patient_id TEXT,
    patient_name TEXT NOT NULL,
    patient_phone TEXT,
    test_id TEXT,
    test_name TEXT NOT NULL,
    doctor_name TEXT,
    status TEXT DEFAULT 'Sample Collected',
    result_summary TEXT,
    ordered_at TEXT DEFAULT CURRENT_TIMESTAMP,
    completed_at TEXT
  )`);

  // 15. RADIOLOGY ORDERS (Digital X-Ray / ECG)
  await run(`CREATE TABLE IF NOT EXISTS radiology_orders (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    order_no TEXT NOT NULL,
    patient_id TEXT,
    patient_name TEXT NOT NULL,
    patient_phone TEXT,
    scan_type TEXT NOT NULL,
    doctor_name TEXT,
    status TEXT DEFAULT 'Completed',
    findings TEXT,
    ordered_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // 16. EXPENSES (Hospital Operations - Zero Pharmacy)
  await run(`CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    expense_no TEXT NOT NULL,
    category TEXT NOT NULL,
    amount REAL DEFAULT 0,
    description TEXT,
    payment_mode TEXT DEFAULT 'Cash',
    expense_date TEXT DEFAULT CURRENT_TIMESTAMP,
    approved_by TEXT DEFAULT 'Hospital Admin',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // 17. STAFF DIRECTORY
  await run(`CREATE TABLE IF NOT EXISTS staff (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    staff_code TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    department TEXT,
    phone TEXT,
    shift TEXT DEFAULT 'Day Shift (09:00 AM - 05:00 PM)',
    status TEXT DEFAULT 'Active',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // 18. FAQS
  await run(`CREATE TABLE IF NOT EXISTS faqs (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    category TEXT DEFAULT 'General',
    keywords TEXT,
    status TEXT DEFAULT 'active',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // 19. FOLLOWUPS
  await run(`CREATE TABLE IF NOT EXISTS followups (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    patient_id TEXT,
    patient_name TEXT,
    phone TEXT,
    doctor_id TEXT,
    appointment_id TEXT,
    start_date TEXT,
    duration_days INTEGER DEFAULT 3,
    followup_date TEXT,
    status TEXT DEFAULT 'scheduled',
    reason TEXT DEFAULT 'Post-Consultation Routine Checkup',
    notes TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // 20. HUMAN HANDOFFS
  await run(`CREATE TABLE IF NOT EXISTS human_handoffs (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    phone TEXT NOT NULL,
    patient_name TEXT,
    reason TEXT,
    status TEXT DEFAULT 'active',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    resolved_at TEXT
  )`);

  // 21. MESSAGES
  await run(`CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    sender_phone TEXT,
    recipient_phone TEXT,
    direction TEXT DEFAULT 'inbound',
    message_type TEXT DEFAULT 'text',
    content TEXT,
    status TEXT DEFAULT 'sent',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // 22. AUDIT LOGS
  await run(`CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    hospital_id TEXT,
    user_id TEXT,
    action TEXT NOT NULL,
    resource TEXT,
    resource_id TEXT,
    details TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  console.log('✅ SQLite Schema Initialized successfully.');
  await seedInitialData();
}

async function seedInitialData() {
  const hosp = await get(`SELECT id FROM hospitals WHERE id = 'hosp_techhanu_001'`);
  if (!hosp) {
    console.log('🌱 Seeding authoritative Vardan Hospital data into SQLite...');

    // Hospital
    await run(`INSERT INTO hospitals (id, name, code, phone, email, address, status, settings) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
      'hosp_techhanu_001',
      'Vardan Hospital',
      'VARDAN_BAHRAICH',
      '+919812345678',
      'admin@vardanhospital.com',
      'RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich, UP - 271801',
      'active',
      JSON.stringify({ auto_reminder_hours: [24, 2], language_default: 'hi', emergency_phone: '+919812345678' })
    ]);

    // Users
    await run(`INSERT INTO users (id, hospital_id, name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?, ?, ?)`, [
      'usr_super_admin', 'hosp_techhanu_001', 'Vardan System Admin', 'superadmin@techhanu.com', '+919800000000',
      '$2a$10$wE9K/v4d71e.O6N23s.XQ.Z5R0a6R8m/8Qe8Z7nN71xP2qZ6hP.C2', 'SUPER_ADMIN'
    ]);
    await run(`INSERT INTO users (id, hospital_id, name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?, ?, ?)`, [
      'usr_hosp_admin', 'hosp_techhanu_001', 'Vardan Hospital Administrator', 'admin@techhanuhospital.com', '+919812345678',
      '$2a$10$wE9K/v4d71e.O6N23s.XQ.Z5R0a6R8m/8Qe8Z7nN71xP2qZ6hP.C2', 'HOSPITAL_ADMIN'
    ]);

    // Departments
    await run(`INSERT INTO departments (id, hospital_id, name, description, head_doctor_name) VALUES (?, ?, ?, ?, ?)`, [
      'dept_genmed', 'hosp_techhanu_001', 'General Medicine', 'Primary Care, Fever & General Physician OPD', 'Dr. Amit Sharma'
    ]);
    await run(`INSERT INTO departments (id, hospital_id, name, description, head_doctor_name) VALUES (?, ?, ?, ?, ?)`, [
      'dept_neuro', 'hosp_techhanu_001', 'Neurology', 'Brain & Nerve Care Visiting Specialist Camps', 'Dr. Neha Verma'
    ]);
    await run(`INSERT INTO departments (id, hospital_id, name, description, head_doctor_name) VALUES (?, ?, ?, ?, ?)`, [
      'dept_emergency', 'hosp_techhanu_001', 'Emergency Care', '24x7 Critical Care & Accident Response', 'Dr. Raj Kumar'
    ]);
    await run(`INSERT INTO departments (id, hospital_id, name, description, head_doctor_name) VALUES (?, ?, ?, ?, ?)`, [
      'dept_pedia', 'hosp_techhanu_001', 'Pediatrics', 'Child Health, Newborn Care & Immunization', 'Dr. Priya Gupta'
    ]);

    // Doctors
    await run(`INSERT INTO doctors (id, hospital_id, department_id, name, specialization, qualification, experience_years, consultation_fee, bio, available_days, available_hours) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      'doc_amit_sharma', 'hosp_techhanu_001', 'dept_genmed', 'Dr. Amit Sharma',
      'General Physician & General Medicine Specialist', 'MBBS, MD (General Medicine)', 12, 400,
      'Senior General Physician catering to primary healthcare, fever, diabetes, hypertension, and routine infections.',
      JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
      JSON.stringify({ start: '09:00', end: '20:00', slot_duration_mins: 20 })
    ]);
    await run(`INSERT INTO doctors (id, hospital_id, department_id, name, specialization, qualification, experience_years, consultation_fee, bio, available_days, available_hours) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      'doc_neha_verma', 'hosp_techhanu_001', 'dept_neuro', 'Dr. Neha Verma',
      'Visiting Senior Neurologist (Special Camp)', 'MBBS, MD, DM (Neurology)', 15, 1000,
      'Senior visiting neurologist leading dedicated weekend brain and neurology consultation camps at Vardan Hospital Bahraich.',
      JSON.stringify(['Saturday', 'Sunday']),
      JSON.stringify({ start: '10:00', end: '16:00', slot_duration_mins: 30 })
    ]);
    await run(`INSERT INTO doctors (id, hospital_id, department_id, name, specialization, qualification, experience_years, consultation_fee, bio, available_days, available_hours) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      'doc_raj_kumar', 'hosp_techhanu_001', 'dept_emergency', 'Dr. Raj Kumar',
      'General Physician & Emergency Medical Officer', 'MBBS', 10, 300,
      '24x7 Emergency and Trauma Medical Officer stationed at Vardan Hospital Bahraich.',
      JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']),
      JSON.stringify({ start: '00:00', end: '23:59', slot_duration_mins: 15 })
    ]);
    await run(`INSERT INTO doctors (id, hospital_id, department_id, name, specialization, qualification, experience_years, consultation_fee, bio, available_days, available_hours) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      'doc_priya_gupta', 'hosp_techhanu_001', 'dept_pedia', 'Dr. Priya Gupta',
      'Pediatrician & Child Health Specialist', 'MBBS, DCH', 8, 400,
      'Pediatric specialist providing child healthcare, newborn wellness, and childhood immunizations.',
      JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
      JSON.stringify({ start: '10:00', end: '17:00', slot_duration_mins: 20 })
    ]);

    // Wards
    const wardsData = [
      { id: 'ward_icu', name: 'ICU (Intensive Care Unit)', type: 'Critical Care', total: 4, charge: 3500 },
      { id: 'ward_gen_male', name: 'General Ward (Male)', type: 'General', total: 6, charge: 600 },
      { id: 'ward_gen_female', name: 'General Ward (Female)', type: 'General', total: 6, charge: 600 },
      { id: 'ward_semi_pvt', name: 'Semi-Private Ward', type: 'Semi-Private', total: 4, charge: 1200 },
      { id: 'ward_deluxe', name: 'Private Deluxe Room', type: 'Deluxe', total: 2, charge: 2500 }
    ];
    for (const w of wardsData) {
      await run(`INSERT INTO wards (id, hospital_id, name, type, total_beds, occupied_beds, charge_per_day) VALUES (?, ?, ?, ?, ?, ?, ?)`, [
        w.id, 'hosp_techhanu_001', w.name, w.type, w.total, 0, w.charge
      ]);
    }

    // Beds
    const bedsData = [
      // ICU (4 beds)
      { id: 'bed_icu_01', ward_id: 'ward_icu', ward_name: 'ICU (Intensive Care Unit)', number: 'ICU-01', status: 'occupied', patient_name: 'Rameshwar Lal', patient_phone: '9876501001', notes: 'Severe Respiratory Distress' },
      { id: 'bed_icu_02', ward_id: 'ward_icu', ward_name: 'ICU (Intensive Care Unit)', number: 'ICU-02', status: 'available', notes: 'Ventilator Ready' },
      { id: 'bed_icu_03', ward_id: 'ward_icu', ward_name: 'ICU (Intensive Care Unit)', number: 'ICU-03', status: 'available', notes: 'Cardiac Monitor Ready' },
      { id: 'bed_icu_04', ward_id: 'ward_icu', ward_name: 'ICU (Intensive Care Unit)', number: 'ICU-04', status: 'occupied', patient_name: 'Munni Devi', patient_phone: '9876501002', notes: 'Post-Trauma Observation' },
      // General Ward Male (6 beds)
      { id: 'bed_gwm_01', ward_id: 'ward_gen_male', ward_name: 'General Ward (Male)', number: 'GWM-01', status: 'occupied', patient_name: 'Kallu Verma', patient_phone: '9876501003', notes: 'Typhoid recovery' },
      { id: 'bed_gwm_02', ward_id: 'ward_gen_male', ward_name: 'General Ward (Male)', number: 'GWM-02', status: 'occupied', patient_name: 'Mohd. Aslam', patient_phone: '9876501004', notes: 'Dengue IV Hydration' },
      { id: 'bed_gwm_03', ward_id: 'ward_gen_male', ward_name: 'General Ward (Male)', number: 'GWM-03', status: 'available' },
      { id: 'bed_gwm_04', ward_id: 'ward_gen_male', ward_name: 'General Ward (Male)', number: 'GWM-04', status: 'available' },
      { id: 'bed_gwm_05', ward_id: 'ward_gen_male', ward_name: 'General Ward (Male)', number: 'GWM-05', status: 'cleaning', notes: 'Sanitizing after discharge' },
      { id: 'bed_gwm_06', ward_id: 'ward_gen_male', ward_name: 'General Ward (Male)', number: 'GWM-06', status: 'available' },
      // General Ward Female (6 beds)
      { id: 'bed_gwf_01', ward_id: 'ward_gen_female', ward_name: 'General Ward (Female)', number: 'GWF-01', status: 'occupied', patient_name: 'Shanti Shukla', patient_phone: '9876501005', notes: 'Acute Gastroenteritis' },
      { id: 'bed_gwf_02', ward_id: 'ward_gen_female', ward_name: 'General Ward (Female)', number: 'GWF-02', status: 'occupied', patient_name: 'Fatima Begum', patient_phone: '9876501006', notes: 'High Grade Fever' },
      { id: 'bed_gwf_03', ward_id: 'ward_gen_female', ward_name: 'General Ward (Female)', number: 'GWF-03', status: 'available' },
      { id: 'bed_gwf_04', ward_id: 'ward_gen_female', ward_name: 'General Ward (Female)', number: 'GWF-04', status: 'available' },
      { id: 'bed_gwf_05', ward_id: 'ward_gen_female', ward_name: 'General Ward (Female)', number: 'GWF-05', status: 'available' },
      { id: 'bed_gwf_06', ward_id: 'ward_gen_female', ward_name: 'General Ward (Female)', number: 'GWF-06', status: 'available' },
      // Semi Private (4 beds)
      { id: 'bed_sp_01', ward_id: 'ward_semi_pvt', ward_name: 'Semi-Private Ward', number: 'SP-101', status: 'occupied', patient_name: 'Ram Avtar Pathak', patient_phone: '9876501007', notes: 'Neurology Observation' },
      { id: 'bed_sp_02', ward_id: 'ward_semi_pvt', ward_name: 'Semi-Private Ward', number: 'SP-102', status: 'available' },
      { id: 'bed_sp_03', ward_id: 'ward_semi_pvt', ward_name: 'Semi-Private Ward', number: 'SP-103', status: 'available' },
      { id: 'bed_sp_04', ward_id: 'ward_semi_pvt', ward_name: 'Semi-Private Ward', number: 'SP-104', status: 'available' },
      // Private Deluxe (2 rooms)
      { id: 'bed_dlx_01', ward_id: 'ward_deluxe', ward_name: 'Private Deluxe Room', number: 'DLX-201', status: 'occupied', patient_name: 'Surendra Pratap Singh', patient_phone: '9876501008', notes: 'Cardiac Monitoring' },
      { id: 'bed_dlx_02', ward_id: 'ward_deluxe', ward_name: 'Private Deluxe Room', number: 'DLX-202', status: 'available' }
    ];

    for (const b of bedsData) {
      await run(`INSERT INTO beds (id, hospital_id, ward_id, ward_name, bed_number, status, patient_name, patient_phone, allocated_at, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        b.id, 'hosp_techhanu_001', b.ward_id, b.ward_name, b.number, b.status,
        b.patient_name || null, b.patient_phone || null, b.patient_name ? new Date().toISOString() : null, b.notes || null
      ]);
    }

    // Update occupied counts on wards
    for (const w of wardsData) {
      const occ = bedsData.filter(b => b.ward_id === w.id && b.status === 'occupied').length;
      await run(`UPDATE wards SET occupied_beds = ? WHERE id = ?`, [occ, w.id]);
    }

    // Emergency Cases (Active in Bahraich)
    const emergencySeed = [
      { id: 'emg_001', code: 'EMG-2026-081', name: 'Radhe Shyam', phone: '9451100221', age: 48, gender: 'Male', priority: 'Critical', symptoms: 'Severe Chest Discomfort, Diaphoresis & BP 180/110', doctor: 'Dr. Raj Kumar', vitals: 'Pulse 110, BP 180/110, SpO2 93%', status: 'Under Treatment' },
      { id: 'emg_002', code: 'EMG-2026-082', name: 'Geeta Yadav', phone: '9451100222', age: 24, gender: 'Female', priority: 'Severe', symptoms: 'Road Traffic Injury, Scalp Laceration, Left Arm Swelling', doctor: 'Dr. Raj Kumar', vitals: 'Pulse 88, BP 120/80, SpO2 98%', status: 'Under Treatment' },
      { id: 'emg_003', code: 'EMG-2026-083', name: 'Chhotu (Minor)', phone: '9451100223', age: 5, gender: 'Male', priority: 'Severe', symptoms: 'Febrile Convulsion, High Fever 103.5°F', doctor: 'Dr. Priya Gupta', vitals: 'Temp 103.5°F, Pulse 130, SpO2 97%', status: 'Admitted IPD' }
    ];
    for (const emg of emergencySeed) {
      await run(`INSERT INTO emergency_cases (id, hospital_id, case_code, patient_name, phone, age, gender, triage_priority, symptoms, attending_doctor, vitals, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        emg.id, 'hosp_techhanu_001', emg.code, emg.name, emg.phone, emg.age, emg.gender, emg.priority, emg.symptoms, emg.doctor, emg.vitals, emg.status
      ]);
    }

    // Lab Test Catalogue (Pathology)
    const labTests = [
      { id: 'lab_cbc', code: 'CBC', name: 'Complete Blood Count (CBC) with ESR', category: 'Hematology', price: 250, turnaround_hours: 2, sample: 'Whole Blood EDTA' },
      { id: 'lab_lft', code: 'LFT', name: 'Liver Function Test (LFT Profile)', category: 'Biochemistry', price: 650, turnaround_hours: 4, sample: 'Serum' },
      { id: 'lab_kft', code: 'KFT', name: 'Kidney Function Test (KFT / RFT Profile)', category: 'Biochemistry', price: 600, turnaround_hours: 4, sample: 'Serum' },
      { id: 'lab_bsf', code: 'BSF', name: 'Blood Glucose (Fasting & PP)', category: 'Biochemistry', price: 100, turnaround_hours: 1, sample: 'Fluoride Plasma' },
      { id: 'lab_lipid', code: 'LIPID', name: 'Lipid Profile Comprehensive', category: 'Biochemistry', price: 700, turnaround_hours: 5, sample: 'Serum' },
      { id: 'lab_widal', code: 'WIDAL', name: 'Typhoid Widal Slide & Tube Test', category: 'Serology', price: 200, turnaround_hours: 2, sample: 'Serum' },
      { id: 'lab_dengue', code: 'DENGUE', name: 'Dengue NS1 Antigen & IgM/IgG Duo', category: 'Serology', price: 800, turnaround_hours: 2, sample: 'Serum' },
      { id: 'lab_urine', code: 'URINE_RE', name: 'Urine Routine & Microscopic Examination', category: 'Clinical Pathology', price: 120, turnaround_hours: 1, sample: 'Midstream Urine' }
    ];
    for (const lt of labTests) {
      await run(`INSERT INTO lab_tests (id, hospital_id, code, name, category, price, turnaround_hours, sample_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
        lt.id, 'hosp_techhanu_001', lt.code, lt.name, lt.category, lt.price, lt.turnaround_hours, lt.sample
      ]);
    }

    // Lab Orders
    const labOrdersSeed = [
      { id: 'lord_001', order_no: 'LAB-2601', patient_name: 'Rameshwar Lal', phone: '9876501001', test_id: 'lab_cbc', test_name: 'Complete Blood Count (CBC) with ESR', doctor: 'Dr. Amit Sharma', status: 'Completed', result: 'Hb: 11.2 g/dL, TLC: 14,200 /cumm (Leukocytosis), Platelets: 2.1 Lakhs, ESR: 32 mm/hr' },
      { id: 'lord_002', order_no: 'LAB-2602', patient_name: 'Mohd. Aslam', phone: '9876501004', test_id: 'lab_dengue', test_name: 'Dengue NS1 Antigen & IgM/IgG Duo', doctor: 'Dr. Amit Sharma', status: 'Completed', result: 'Dengue NS1 Antigen: POSITIVE (+). Platelet Count: 85,000 /cumm' },
      { id: 'lord_003', order_no: 'LAB-2603', patient_name: 'Shanti Shukla', phone: '9876501005', test_id: 'lab_kft', test_name: 'Kidney Function Test (KFT / RFT Profile)', doctor: 'Dr. Raj Kumar', status: 'Processing', result: 'Sample in automated biochemistry analyzer' }
    ];
    for (const lo of labOrdersSeed) {
      await run(`INSERT INTO lab_orders (id, hospital_id, order_no, patient_name, patient_phone, test_id, test_name, doctor_name, status, result_summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        lo.id, 'hosp_techhanu_001', lo.order_no, lo.patient_name, lo.phone, lo.test_id, lo.test_name, lo.doctor, lo.status, lo.result
      ]);
    }

    // Radiology Orders (Digital X-Ray / ECG)
    const radSeed = [
      { id: 'rad_001', order_no: 'RAD-901', patient_name: 'Rameshwar Lal', phone: '9876501001', scan: 'Chest Digital X-Ray (PA View)', doctor: 'Dr. Amit Sharma', status: 'Completed', findings: 'Bilateral lower zone bronchopneumonic consolidation infiltrates noted. Heart size normal, costophrenic angles clear.' },
      { id: 'rad_002', order_no: 'RAD-902', patient_name: 'Radhe Shyam', phone: '9451100221', scan: '12-Lead Digital ECG', doctor: 'Dr. Raj Kumar', status: 'Completed', findings: 'Sinus tachycardia, rate 110 bpm, ST-segment depression in V4-V6. Advised cardiac enzymes Trop-T and cardiology follow-up.' },
      { id: 'rad_003', order_no: 'RAD-903', patient_name: 'Geeta Yadav', phone: '9451100222', scan: 'Left Forearm X-Ray (AP & Lateral View)', doctor: 'Dr. Raj Kumar', status: 'Completed', findings: 'No definite bony fracture dislocation seen. Soft tissue swelling over distal radius.' }
    ];
    for (const ro of radSeed) {
      await run(`INSERT INTO radiology_orders (id, hospital_id, order_no, patient_name, patient_phone, scan_type, doctor_name, status, findings) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        ro.id, 'hosp_techhanu_001', ro.order_no, ro.patient_name, ro.phone, ro.scan, ro.doctor, ro.status, ro.findings
      ]);
    }

    // Bills & Invoices
    const billsSeed = [
      {
        id: 'bill_001', bill_no: 'INV-2026-001', patient_name: 'Rameshwar Lal', phone: '9876501001', type: 'IPD Admission & ICU Care',
        total: 8250, paid: 5000, balance: 3250, status: 'partial', mode: 'Cash',
        items: JSON.stringify([
          { description: 'ICU Bed Charges (2 Days @ 3500)', qty: 2, price: 3500, total: 7000 },
          { description: 'CBC Blood Test', qty: 1, price: 250, total: 250 },
          { description: 'Chest Digital X-Ray', qty: 1, price: 500, total: 500 },
          { description: 'Nursing & Sanitization Charge', qty: 1, price: 500, total: 500 }
        ])
      },
      {
        id: 'bill_002', bill_no: 'INV-2026-002', patient_name: 'Surendra Pratap Singh', phone: '9876501008', type: 'IPD Deluxe Room',
        total: 5400, paid: 5400, balance: 0, status: 'paid', mode: 'UPI (GPay)',
        items: JSON.stringify([
          { description: 'Deluxe Room Bed Charges (2 Days @ 2500)', qty: 2, price: 2500, total: 5000 },
          { description: 'Physician Round Fee - Dr. Amit Sharma', qty: 1, price: 400, total: 400 }
        ])
      },
      {
        id: 'bill_003', bill_no: 'INV-2026-003', patient_name: 'Anil Kumar Mishra', phone: '9876501009', type: 'OPD Consultation & ECG',
        total: 900, paid: 900, balance: 0, status: 'paid', mode: 'UPI (PhonePe)',
        items: JSON.stringify([
          { description: 'Dr. Amit Sharma OPD Consultation Fee', qty: 1, price: 400, total: 400 },
          { description: '12-Lead Digital ECG', qty: 1, price: 350, total: 350 },
          { description: 'Blood Sugar Fasting Test', qty: 1, price: 150, total: 150 }
        ])
      }
    ];
    for (const b of billsSeed) {
      await run(`INSERT INTO bills (id, hospital_id, bill_no, patient_name, patient_phone, bill_type, total_amount, paid_amount, balance_amount, payment_status, payment_mode, items_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        b.id, 'hosp_techhanu_001', b.bill_no, b.patient_name, b.phone, b.type, b.total, b.paid, b.balance, b.status, b.mode, b.items
      ]);
    }

    // Hospital Operational Expenses (NO PHARMACY MEDICINES!)
    const expensesSeed = [
      { id: 'exp_001', no: 'EXP-101', cat: 'Medical Oxygen Cylinders', amount: 4800, desc: 'Refill of 4 Type-D Medical Oxygen Bulk Cylinders for ICU and Emergency', mode: 'UPI (Bank Transfer)' },
      { id: 'exp_002', no: 'EXP-102', cat: 'Backup Generator Diesel', amount: 3500, desc: '40 Litres Diesel for 24x7 62.5 KVA Backup Generator', mode: 'Cash' },
      { id: 'exp_003', no: 'EXP-103', cat: 'Housekeeping & Sanitization', amount: 2200, desc: 'Hospital grade disinfectant, hypochlorite solution, gloves & sterilization supplies', mode: 'Cash' },
      { id: 'exp_004', no: 'EXP-104', cat: 'Biomedical Waste Disposal', amount: 1800, desc: 'Monthly authorized biomedical waste collection and incinerator transport levy', mode: 'Cheque' },
      { id: 'exp_005', no: 'EXP-105', cat: 'Staff Advance & Conveyance', amount: 3000, desc: 'Emergency ambulance driver conveyance and emergency overtime allowance', mode: 'Cash' }
    ];
    for (const ex of expensesSeed) {
      await run(`INSERT INTO expenses (id, hospital_id, expense_no, category, amount, description, payment_mode) VALUES (?, ?, ?, ?, ?, ?, ?)`, [
        ex.id, 'hosp_techhanu_001', ex.no, ex.cat, ex.amount, ex.desc, ex.mode
      ]);
    }

    // Staff Directory
    const staffSeed = [
      { id: 'stf_001', code: 'EMP-01', name: 'Dr. Amit Sharma', role: 'Senior Consultant Physician', dept: 'General Medicine', phone: '+919812345678', shift: 'Mon-Sat (09:00 AM - 08:00 PM)' },
      { id: 'stf_002', code: 'EMP-02', name: 'Dr. Raj Kumar', role: 'Emergency Medical Officer', dept: 'Emergency & Trauma', phone: '+919812345679', shift: '24x7 Emergency Rotation' },
      { id: 'stf_003', code: 'EMP-03', name: 'Sister Sunita Rawat', role: 'Head Nursing Officer', dept: 'ICU & Inpatient Care', phone: '+919812345680', shift: 'Day Shift (08:00 AM - 04:00 PM)' },
      { id: 'stf_004', code: 'EMP-04', name: 'Sister Anjali Verma', role: 'Staff Nurse', dept: 'Female General Ward', phone: '+919812345681', shift: 'Night Shift (08:00 PM - 08:00 AM)' },
      { id: 'stf_005', code: 'EMP-05', name: 'Ravi Prakash Shukla', role: 'Senior Lab Technician', dept: 'Pathology & Biochemistry', phone: '+919812345682', shift: 'General Shift (08:00 AM - 06:00 PM)' },
      { id: 'stf_006', code: 'EMP-06', name: 'Mahesh Kumar', role: 'Digital X-Ray Radiographer', dept: 'Radiology / Imaging', phone: '+919812345683', shift: 'General Shift (09:00 AM - 05:00 PM)' },
      { id: 'stf_007', code: 'EMP-07', name: 'Pooja Tiwari', role: 'Front Desk Receptionist', dept: 'Reception & Helpdesk', phone: '+919812345684', shift: 'Morning Shift (07:00 AM - 03:00 PM)' }
    ];
    for (const s of staffSeed) {
      await run(`INSERT INTO staff (id, hospital_id, staff_code, name, role, department, phone, shift) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
        s.id, 'hosp_techhanu_001', s.code, s.name, s.role, s.dept, s.phone, s.shift
      ]);
    }

    // Seed FAQs from index.js
    const faqs = [
      { id: 'faq_101', q: 'Vardan Hospital kahan hai / Address kya hai?', a: '📍 Vardan Hospital, RTO Office Road, Adnan Complex ke paas, Nazir Pura, Bahraich, Uttar Pradesh (Pin: 271801).\n📞 Helpline: +91 98123 45678', cat: 'Location', kw: 'address, location, kahan, rto, rasta, map, pata, location batao' },
      { id: 'faq_102', q: 'Hospital ke khulne ka samay / Timings kya hai?', a: '⏰ Vardan Hospital 24 Ghante Khula rehta hai (24x7 Emergency Services).\nGeneral Medicine OPD Mon-Sat (09:00 AM - 08:00 PM) tak chalti hai.', cat: 'Timings', kw: 'timing, open, samay, time, 24x7, emergency, kab khula, kab tak open hai, khulta' },
      { id: 'faq_103', q: 'Doctor ki fees kitni hai?', a: '💵 General Physician Consultation Fee: ₹400 | Emergency Doctor Fee: ₹300 | Visiting Senior Neurologist Camp Fee: ₹1000.', cat: 'Fees', kw: 'fee, fees, kitna lagega, paise, consultation, charge, kitne paise' },
      { id: 'faq_104', q: '24x7 Emergency helpline aur suvidha kya hai?', a: '🚨 Vardan Hospital mein 24 Hours Emergency medical care uplabdh hai.\n📞 Emergency Line: +91 98123 45678', cat: 'Emergency', kw: 'emergency, accident, ambulance, helpline, serious, khoon, chest pain' },
      { id: 'faq_105', q: 'Neurology Camp kab lagta hai aur Senior Doctor kab aate hain?', a: '🧠 Visiting Senior Neurologist Dr. Neha Verma dwara Vardan Hospital Bahraich mein Har Saturday aur Sunday ko Special Neurology Camp aayojit kiya jata hai (Timing: 10:00 AM se 04:00 PM).\nConsultation Fee: ₹1000.', cat: 'Timings', kw: 'neuro, neurologist, brain, dimag, camp, saturday, sunday, neha verma, camp kab hai' },
      { id: 'faq_106', q: 'Blood Test, Pathology Lab aur Digital X-Ray ki suvidha hai kya?', a: '🔬 Haan, Vardan Hospital mein In-House Pathology Lab aur Digital X-Ray unit 24 Ghante uplabdh hai. CBC, LFT, KFT, ECG aur Routine Blood Tests ki report samay par di jaati hai.', cat: 'Services', kw: 'blood test, pathology, lab, x-ray, ecg, test, khun ki janch, report' },
      { id: 'faq_107', q: 'Ambulance ki suvidha uplabdh hai kya?', a: '🚑 Haan, Vardan Hospital Bahraich mein 24x7 Patient Transport aur Emergency Ambulance service uplabdh hai.\n📞 Emergency Helpline: +91 98123 45678', cat: 'Emergency', kw: 'ambulance, gadi, transport, emergency vehicle, rto road' },
      { id: 'faq_108', q: 'Ayushman Card ya Health Insurance chalta hai kya?', a: '💳 Vardan Hospital mein cashless TPA Insurance aur Ayushman Bharat registration desk uplabdh hai. Kripya apna Ayushman Card / Health Card aur Aadhaar Card reception par dikhayein.', cat: 'Fees', kw: 'ayushman, card, insurance, free, cashless, tpa, policy, sarkari card' },
      { id: 'faq_109', q: 'Parking aur Wheelchair ki suvidha hai kya?', a: '♿ Haan, Vardan Hospital campus mein spacious Car & Bike Parking aur Senior Citizens & Patients ke liye Wheelchair & Ramp facility uplabdh hai.', cat: 'Services', kw: 'parking, wheelchair, ramp, car, bike, gadi parking, stretcher' },
      { id: 'faq_110', q: 'ICU aur Patient Admission suvidha hai kya?', a: '🏥 Haan, Vardan Hospital Bahraich mein Fully Equipped ICU (Intensive Care Unit), General Ward, Semi-Private aur Private Deluxe Rooms ki 24x7 admission facility uplabdh hai.', cat: 'Services', kw: 'icu, admission, bharti, ward, room, bed, admit' }
    ];
    for (const f of faqs) {
      await run(`INSERT INTO faqs (id, hospital_id, question, answer, category, keywords) VALUES (?, ?, ?, ?, ?, ?)`, [
        f.id, 'hosp_techhanu_001', f.q, f.a, f.cat, f.kw
      ]);
    }

    // Seed sample patients & appointments
    const pat1 = { id: 'pat_9451183429', code: 'PAT-2026-001', name: 'Nitin Singh', phone: '919451183429', age: 28, gender: 'Male', address: 'Bahraich City' };
    await run(`INSERT INTO patients (id, hospital_id, patient_code, name, phone, age, gender, address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
      pat1.id, 'hosp_techhanu_001', pat1.code, pat1.name, pat1.phone, pat1.age, pat1.gender, pat1.address
    ]);

    const todayStr = new Date().toISOString().split('T')[0];
    await run(`INSERT INTO appointments (id, hospital_id, appointment_code, token_number, patient_id, patient_name, doctor_id, doctor_name, appointment_date, appointment_time, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      'apt_seed_001', 'hosp_techhanu_001', 'APT-9101', 'TOKEN #01', pat1.id, pat1.name, 'doc_amit_sharma', 'Dr. Amit Sharma', todayStr, '10:00:00', 'confirmed'
    ]);

    console.log('✅ SQLite Initial Seed complete.');
  }
}

async function loadAllData() {
  const hospitals = await all(`SELECT * FROM hospitals`);
  const users = await all(`SELECT * FROM users`);
  const departments = await all(`SELECT * FROM departments`);
  const doctorsRaw = await all(`SELECT * FROM doctors`);
  const doctors = doctorsRaw.map(d => ({
    ...d,
    languages: typeof d.languages === 'string' ? JSON.parse(d.languages || '["Hindi","English"]') : d.languages,
    available_days: typeof d.available_days === 'string' ? JSON.parse(d.available_days || '["Monday","Tuesday","Wednesday","Thursday","Friday"]') : d.available_days,
    available_hours: typeof d.available_hours === 'string' ? JSON.parse(d.available_hours || '{"start":"09:00","end":"20:00","slot_duration_mins":20}') : d.available_hours
  }));
  const patients = await all(`SELECT * FROM patients ORDER BY created_at DESC`);
  const appointments = await all(`SELECT * FROM appointments ORDER BY created_at DESC`);
  const wards = await all(`SELECT * FROM wards`);
  const beds = await all(`SELECT * FROM beds`);
  const emergency_cases = await all(`SELECT * FROM emergency_cases ORDER BY arrived_at DESC`);
  const billsRaw = await all(`SELECT * FROM bills ORDER BY created_at DESC`);
  const bills = billsRaw.map(b => ({
    ...b,
    items: typeof b.items_json === 'string' ? JSON.parse(b.items_json || '[]') : b.items_json
  }));
  const payments = await all(`SELECT * FROM payments ORDER BY created_at DESC`);
  const lab_tests = await all(`SELECT * FROM lab_tests`);
  const lab_orders = await all(`SELECT * FROM lab_orders ORDER BY ordered_at DESC`);
  const radiology_orders = await all(`SELECT * FROM radiology_orders ORDER BY ordered_at DESC`);
  const expenses = await all(`SELECT * FROM expenses ORDER BY expense_date DESC`);
  const staff = await all(`SELECT * FROM staff`);
  const faqs = await all(`SELECT * FROM faqs`);
  const followups = await all(`SELECT * FROM followups ORDER BY created_at DESC`);
  const human_handoffs = await all(`SELECT * FROM human_handoffs ORDER BY created_at DESC`);
  const messages = await all(`SELECT * FROM messages ORDER BY created_at DESC`);
  const audit_logs = await all(`SELECT * FROM audit_logs ORDER BY created_at DESC`);

  return {
    hospitals,
    users,
    departments,
    doctors,
    patients,
    appointments,
    wards,
    beds,
    emergency_cases,
    bills,
    payments,
    lab_tests,
    lab_orders,
    radiology_orders,
    expenses,
    staff,
    faqs,
    followups,
    human_handoffs,
    messages,
    audit_logs
  };
}

// Data synchronization helpers
async function syncPatient(p) {
  try {
    await run(
      `INSERT OR REPLACE INTO patients (id, hospital_id, patient_code, name, phone, alternate_phone, age, gender, preferred_language, address, city, source, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [p.id, p.hospital_id, p.patient_code, p.name, p.phone, p.alternate_phone || null, p.age, p.gender, p.preferred_language || 'hi', p.address || '', p.city || 'Bahraich', p.source || 'whatsapp', p.notes || null, p.created_at ? new Date(p.created_at).toISOString() : new Date().toISOString()]
    );
  } catch (e) {
    console.warn('[SQLite syncPatient Error]', e.message);
  }
}

async function syncAppointment(a) {
  try {
    await run(
      `INSERT OR REPLACE INTO appointments (id, hospital_id, appointment_code, token_number, patient_id, patient_name, doctor_id, doctor_name, department_id, appointment_date, appointment_time, status, booking_source, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [a.id, a.hospital_id, a.appointment_code, a.token_number || null, a.patient_id, a.patient_name, a.doctor_id, a.doctor_name, a.department_id || null, a.appointment_date, a.appointment_time, a.status || 'confirmed', a.booking_source || 'whatsapp', a.notes || null, a.created_at ? new Date(a.created_at).toISOString() : new Date().toISOString()]
    );
  } catch (e) {
    console.warn('[SQLite syncAppointment Error]', e.message);
  }
}

async function syncAppointmentStatus(id, status, cancelReason = null) {
  try {
    await run(`UPDATE appointments SET status = ?, cancel_reason = ? WHERE id = ?`, [status, cancelReason, id]);
  } catch (e) {
    console.warn('[SQLite syncAppointmentStatus Error]', e.message);
  }
}

async function syncDoctor(d) {
  try {
    await run(
      `INSERT OR REPLACE INTO doctors (id, hospital_id, department_id, name, photo_url, specialization, qualification, experience_years, languages, consultation_fee, bio, available_days, available_hours, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        d.id, d.hospital_id, d.department_id || 'dept_genmed', d.name, d.photo_url || null, d.specialization, d.qualification || 'MBBS',
        d.experience_years || 5, JSON.stringify(d.languages || ['Hindi','English']), d.consultation_fee || 400, d.bio || '',
        JSON.stringify(d.available_days || ['Monday','Tuesday','Wednesday','Thursday','Friday']),
        JSON.stringify(d.available_hours || { start: '09:00', end: '20:00', slot_duration_mins: 20 }),
        d.status || 'active'
      ]
    );
  } catch (e) {
    console.warn('[SQLite syncDoctor Error]', e.message);
  }
}

async function syncDoctorUpdate(id, data) {
  try {
    const fields = [];
    const values = [];
    for (const [k, v] of Object.entries(data)) {
      if (['name', 'specialization', 'qualification', 'experience_years', 'consultation_fee', 'bio', 'status'].includes(k)) {
        fields.push(`${k} = ?`);
        values.push(v);
      } else if (['languages', 'available_days', 'available_hours'].includes(k)) {
        fields.push(`${k} = ?`);
        values.push(typeof v === 'string' ? v : JSON.stringify(v));
      }
    }
    if (fields.length > 0) {
      values.push(id);
      await run(`UPDATE doctors SET ${fields.join(', ')} WHERE id = ?`, values);
    }
  } catch (e) {
    console.warn('[SQLite syncDoctorUpdate Error]', e.message);
  }
}

async function syncDoctorDelete(id) {
  try {
    await run(`DELETE FROM doctors WHERE id = ?`, [id]);
  } catch (e) {
    console.warn('[SQLite syncDoctorDelete Error]', e.message);
  }
}

async function syncBedAllocation(bedId, patientName, patientPhone, notes = null) {
  try {
    const now = new Date().toISOString();
    await run(`UPDATE beds SET status = 'occupied', patient_name = ?, patient_phone = ?, allocated_at = ?, notes = ? WHERE id = ?`, [
      patientName, patientPhone, now, notes, bedId
    ]);
    const bed = await get(`SELECT ward_id FROM beds WHERE id = ?`, [bedId]);
    if (bed?.ward_id) {
      const occ = await get(`SELECT COUNT(*) as count FROM beds WHERE ward_id = ? AND status = 'occupied'`, [bed.ward_id]);
      await run(`UPDATE wards SET occupied_beds = ? WHERE id = ?`, [occ.count, bed.ward_id]);
    }
  } catch (e) {
    console.warn('[SQLite syncBedAllocation Error]', e.message);
  }
}

async function syncBedDischarge(bedId) {
  try {
    await run(`UPDATE beds SET status = 'available', patient_name = NULL, patient_phone = NULL, allocated_at = NULL, notes = NULL WHERE id = ?`, [bedId]);
    const bed = await get(`SELECT ward_id FROM beds WHERE id = ?`, [bedId]);
    if (bed?.ward_id) {
      const occ = await get(`SELECT COUNT(*) as count FROM beds WHERE ward_id = ? AND status = 'occupied'`, [bed.ward_id]);
      await run(`UPDATE wards SET occupied_beds = ? WHERE id = ?`, [occ.count, bed.ward_id]);
    }
  } catch (e) {
    console.warn('[SQLite syncBedDischarge Error]', e.message);
  }
}

async function syncEmergencyCase(emg) {
  try {
    await run(
      `INSERT INTO emergency_cases (id, hospital_id, case_code, patient_name, phone, age, gender, triage_priority, symptoms, attending_doctor, vitals, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [emg.id, emg.hospital_id, emg.case_code, emg.patient_name, emg.phone || null, emg.age || null, emg.gender || null, emg.triage_priority || 'Severe', emg.symptoms || null, emg.attending_doctor || 'Dr. Raj Kumar', emg.vitals || null, emg.status || 'Under Treatment']
    );
  } catch (e) {
    console.warn('[SQLite syncEmergencyCase Error]', e.message);
  }
}

async function syncEmergencyStatus(id, status) {
  try {
    await run(`UPDATE emergency_cases SET status = ? WHERE id = ?`, [status, id]);
  } catch (e) {
    console.warn('[SQLite syncEmergencyStatus Error]', e.message);
  }
}

async function syncBill(bill) {
  try {
    await run(
      `INSERT INTO bills (id, hospital_id, bill_no, patient_id, patient_name, patient_phone, bill_type, total_amount, paid_amount, balance_amount, payment_status, payment_mode, items_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [bill.id, bill.hospital_id, bill.bill_no, bill.patient_id || null, bill.patient_name, bill.patient_phone || null, bill.bill_type || 'OPD Consultation', bill.total_amount, bill.paid_amount || 0, bill.balance_amount || 0, bill.payment_status || 'unpaid', bill.payment_mode || 'Cash', JSON.stringify(bill.items || [])]
    );
  } catch (e) {
    console.warn('[SQLite syncBill Error]', e.message);
  }
}

async function syncBillPayment(billId, paidAmount, balanceAmount, status, mode) {
  try {
    await run(`UPDATE bills SET paid_amount = ?, balance_amount = ?, payment_status = ?, payment_mode = ? WHERE id = ?`, [
      paidAmount, balanceAmount, status, mode, billId
    ]);
  } catch (e) {
    console.warn('[SQLite syncBillPayment Error]', e.message);
  }
}

async function syncLabOrder(order) {
  try {
    await run(
      `INSERT INTO lab_orders (id, hospital_id, order_no, patient_id, patient_name, patient_phone, test_id, test_name, doctor_name, status, result_summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [order.id, order.hospital_id, order.order_no, order.patient_id || null, order.patient_name, order.patient_phone || null, order.test_id || null, order.test_name, order.doctor_name || null, order.status || 'Sample Collected', order.result_summary || null]
    );
  } catch (e) {
    console.warn('[SQLite syncLabOrder Error]', e.message);
  }
}

async function syncLabOrderStatus(id, status, result = null) {
  try {
    await run(`UPDATE lab_orders SET status = ?, result_summary = ?, completed_at = ? WHERE id = ?`, [
      status, result, status === 'Completed' ? new Date().toISOString() : null, id
    ]);
  } catch (e) {
    console.warn('[SQLite syncLabOrderStatus Error]', e.message);
  }
}

async function syncRadiologyOrder(order) {
  try {
    await run(
      `INSERT INTO radiology_orders (id, hospital_id, order_no, patient_id, patient_name, patient_phone, scan_type, doctor_name, status, findings) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [order.id, order.hospital_id, order.order_no, order.patient_id || null, order.patient_name, order.patient_phone || null, order.scan_type, order.doctor_name || null, order.status || 'Completed', order.findings || null]
    );
  } catch (e) {
    console.warn('[SQLite syncRadiologyOrder Error]', e.message);
  }
}

async function syncExpense(expense) {
  try {
    await run(
      `INSERT INTO expenses (id, hospital_id, expense_no, category, amount, description, payment_mode, expense_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [expense.id, expense.hospital_id, expense.expense_no, expense.category, expense.amount, expense.description || null, expense.payment_mode || 'Cash', expense.expense_date || new Date().toISOString().split('T')[0]]
    );
  } catch (e) {
    console.warn('[SQLite syncExpense Error]', e.message);
  }
}

async function syncStaff(stf) {
  try {
    await run(
      `INSERT INTO staff (id, hospital_id, staff_code, name, role, department, phone, shift, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [stf.id, stf.hospital_id, stf.staff_code, stf.name, stf.role, stf.department || null, stf.phone || null, stf.shift || 'Day Shift', stf.status || 'Active']
    );
  } catch (e) {
    console.warn('[SQLite syncStaff Error]', e.message);
  }
}

async function syncFaq(f) {
  try {
    await run(
      `INSERT OR REPLACE INTO faqs (id, hospital_id, question, answer, category, keywords, status) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [f.id, f.hospital_id, f.question, f.answer, f.category || 'General', f.keywords || null, f.status || 'active']
    );
  } catch (e) {
    console.warn('[SQLite syncFaq Error]', e.message);
  }
}

async function syncFaqDelete(id) {
  try {
    await run(`DELETE FROM faqs WHERE id = ?`, [id]);
  } catch (e) {
    console.warn('[SQLite syncFaqDelete Error]', e.message);
  }
}

async function syncHandoff(h) {
  try {
    await run(
      `INSERT OR REPLACE INTO human_handoffs (id, hospital_id, phone, patient_name, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [h.id, h.hospital_id, h.phone, h.patient_name || null, h.reason || null, h.status || 'active', h.created_at ? new Date(h.created_at).toISOString() : new Date().toISOString()]
    );
  } catch (e) {
    console.warn('[SQLite syncHandoff Error]', e.message);
  }
}

async function syncHandoffResolve(id) {
  try {
    await run(`UPDATE human_handoffs SET status = 'resolved', resolved_at = ? WHERE id = ?`, [new Date().toISOString(), id]);
  } catch (e) {
    console.warn('[SQLite syncHandoffResolve Error]', e.message);
  }
}

module.exports = {
  db,
  run,
  get,
  all,
  initSchema,
  loadAllData,
  syncPatient,
  syncAppointment,
  syncAppointmentStatus,
  syncDoctor,
  syncDoctorUpdate,
  syncDoctorDelete,
  syncBedAllocation,
  syncBedDischarge,
  syncEmergencyCase,
  syncEmergencyStatus,
  syncBill,
  syncBillPayment,
  syncLabOrder,
  syncLabOrderStatus,
  syncRadiologyOrder,
  syncExpense,
  syncStaff,
  syncFaq,
  syncFaqDelete,
  syncHandoff,
  syncHandoffResolve
};

