const { all, run, get } = require('./index');

const TABLE_SCHEMAS = [
  `CREATE TABLE IF NOT EXISTS hospitals (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT UNIQUE,
      phone TEXT,
      email TEXT,
      address TEXT,
      status TEXT DEFAULT 'active',
      settings TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      hospital_id TEXT,
      name TEXT NOT NULL,
      email TEXT UNIQUE,
      phone TEXT,
      password_hash TEXT,
      role TEXT DEFAULT 'STAFF',
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      head_doctor_name TEXT,
      status TEXT DEFAULT 'active'
  );`,
  `CREATE TABLE IF NOT EXISTS doctors (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      department_id TEXT,
      name TEXT NOT NULL,
      photo_url TEXT,
      specialization TEXT,
      qualification TEXT,
      experience_years INTEGER DEFAULT 0,
      languages TEXT,
      consultation_fee REAL DEFAULT 0,
      bio TEXT,
      available_days TEXT,
      available_hours TEXT,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS patients (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      uhid TEXT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      age INTEGER,
      gender TEXT,
      blood_group TEXT,
      address TEXT,
      city TEXT,
      source TEXT DEFAULT 'direct',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS appointments (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      patient_id TEXT NOT NULL,
      doctor_id TEXT NOT NULL,
      appointment_code TEXT,
      token_number TEXT,
      appointment_date TEXT NOT NULL,
      appointment_time TEXT NOT NULL,
      status TEXT DEFAULT 'confirmed',
      booking_source TEXT DEFAULT 'direct',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS wards (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT,
      floor_number INTEGER,
      total_beds INTEGER,
      daily_rate REAL,
      status TEXT DEFAULT 'active'
  );`,
  `CREATE TABLE IF NOT EXISTS beds (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      ward_id TEXT NOT NULL,
      bed_number TEXT NOT NULL,
      bed_type TEXT,
      status TEXT DEFAULT 'available',
      is_occupied INTEGER DEFAULT 0
  );`,
  `CREATE TABLE IF NOT EXISTS bed_allocations (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      bed_id TEXT NOT NULL,
      patient_id TEXT NOT NULL,
      admission_date TEXT,
      discharge_date TEXT,
      assigned_doctor TEXT,
      status TEXT DEFAULT 'active',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS emergency_cases (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      patient_id TEXT,
      patient_name TEXT NOT NULL,
      phone TEXT,
      triage_level TEXT DEFAULT 'moderate',
      chief_complaint TEXT,
      assigned_doctor TEXT,
      status TEXT DEFAULT 'in_treatment',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS bills (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      bill_number TEXT UNIQUE,
      patient_id TEXT NOT NULL,
      patient_name TEXT,
      patient_phone TEXT,
      total_amount REAL DEFAULT 0,
      discount_amount REAL DEFAULT 0,
      paid_amount REAL DEFAULT 0,
      status TEXT DEFAULT 'pending',
      items_json TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      bill_id TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_method TEXT DEFAULT 'cash',
      transaction_ref TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS lab_tests (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT,
      price REAL DEFAULT 0,
      sample_type TEXT,
      turnaround_hours INTEGER DEFAULT 24,
      status TEXT DEFAULT 'active'
  );`,
  `CREATE TABLE IF NOT EXISTS lab_orders (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      patient_id TEXT NOT NULL,
      test_id TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      result_text TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS radiology_orders (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      patient_id TEXT NOT NULL,
      exam_type TEXT NOT NULL,
      status TEXT DEFAULT 'ordered',
      report_text TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      category TEXT NOT NULL,
      amount REAL NOT NULL,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS staff (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      phone TEXT,
      status TEXT DEFAULT 'active'
  );`,
  `CREATE TABLE IF NOT EXISTS faqs (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      category TEXT,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      keywords TEXT,
      status TEXT DEFAULT 'active'
  );`,
  `CREATE TABLE IF NOT EXISTS followups (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      patient_id TEXT NOT NULL,
      doctor_id TEXT,
      scheduled_date TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS human_handoffs (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      phone TEXT NOT NULL,
      reason TEXT,
      status TEXT DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      sender_phone TEXT,
      direction TEXT,
      message_text TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      user_id TEXT,
      action TEXT NOT NULL,
      resource TEXT,
      resource_id TEXT,
      details TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`
];

/**
 * Auto-bootstrap and self-heal SQLite database on server startup.
 * Guarantees that Vardan Hospital Bahraich has all 22 tables, active doctors, wards, and beds
 * even across fresh Render deployments or container recreations.
 */
async function bootstrapDatabase() {
  try {
    console.log('🔄 [Database Bootstrap] Ensuring SQLite schema tables exist...');

    // 0. Create all tables if they do not exist
    for (const sql of TABLE_SCHEMAS) {
      await run(sql);
    }

    // 1. Ensure hospital record exists
    const hospital = await get('SELECT id FROM hospitals WHERE id = ?', ['hosp_techhanu_001']);
    if (!hospital) {
      console.log('🌱 [Database Bootstrap] Inserting default hospital profile...');
      await run(
        `INSERT OR IGNORE INTO hospitals (id, name, code, phone, email, address, status, settings)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'hosp_techhanu_001',
          'Vardan Hospital',
          'VARDAN_BAHRAICH',
          '+919812345678',
          'admin@vardanhospital.com',
          'RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich, UP - 271801',
          'active',
          JSON.stringify({ auto_reminder_hours: [24, 2], language_default: 'hi', emergency_phone: '+919812345678' })
        ]
      );
    }

    // 2. Ensure departments exist
    const deptRows = await all('SELECT id FROM departments WHERE hospital_id = ?', ['hosp_techhanu_001']);
    if (!deptRows || deptRows.length === 0) {
      console.log('🌱 [Database Bootstrap] Seeding default hospital departments...');
      const depts = [
        ['dept_genmed', 'hosp_techhanu_001', 'General Medicine', 'Primary Care, Fever & General Physician OPD', 'Dr. Amit Sharma'],
        ['dept_neuro', 'hosp_techhanu_001', 'Neurology', 'Brain & Nerve Care Visiting Specialist Camps', 'Dr. Neha Verma'],
        ['dept_emergency', 'hosp_techhanu_001', 'Emergency Care', '24x7 Critical Care & Accident Response', 'Dr. Raj Kumar'],
        ['dept_pedia', 'hosp_techhanu_001', 'Pediatrics', 'Child Health, Newborn Care & Immunization', 'Dr. Priya Gupta']
      ];
      for (const d of depts) {
        await run(
          `INSERT OR IGNORE INTO departments (id, hospital_id, name, description, head_doctor_name, status)
           VALUES (?, ?, ?, ?, ?, 'active')`,
          d
        );
      }
    }

    // 3. Ensure official doctors exist
    const docCountRow = await get('SELECT count(*) as cnt FROM doctors WHERE hospital_id = ?', ['hosp_techhanu_001']);
    const docCount = docCountRow ? docCountRow.cnt : 0;

    if (docCount === 0) {
      console.log('🌱 [Database Bootstrap] Seeding 4 official Vardan Hospital doctors...');
      const officialDoctors = [
        {
          id: 'doc_amit_sharma',
          hospital_id: 'hosp_techhanu_001',
          department_id: 'dept_genmed',
          name: 'Dr. Amit Sharma',
          photo_url: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=400&auto=format&fit=crop&q=80',
          specialization: 'General Physician & General Medicine Specialist',
          qualification: 'MBBS, MD',
          experience_years: 12,
          languages: JSON.stringify(['Hindi', 'English']),
          consultation_fee: 400.00,
          bio: 'Expert in General Medicine, infectious diseases, hypertension, and diabetes management.',
          available_days: JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
          available_hours: JSON.stringify({ start: '09:00', end: '20:00', slot_duration_mins: 20 }),
          status: 'active'
        },
        {
          id: 'doc_neha_verma',
          hospital_id: 'hosp_techhanu_001',
          department_id: 'dept_neuro',
          name: 'Dr. Neha Verma',
          photo_url: 'https://images.unsplash.com/photo-1594824813566-88855ce7896c?w=400&auto=format&fit=crop&q=80',
          specialization: 'Visiting Senior Neurologist (Special Camp)',
          qualification: 'MBBS, MD, DM',
          experience_years: 15,
          languages: JSON.stringify(['Hindi', 'English']),
          consultation_fee: 1000.00,
          bio: 'Visiting neuro specialist for epilepsy, stroke rehabilitation, headaches, and nerve disorders.',
          available_days: JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
          available_hours: JSON.stringify({ start: '09:00', end: '20:00', slot_duration_mins: 20 }),
          status: 'active'
        },
        {
          id: 'doc_raj_kumar',
          hospital_id: 'hosp_techhanu_001',
          department_id: 'dept_emergency',
          name: 'Dr. Raj Kumar',
          photo_url: 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?w=400&auto=format&fit=crop&q=80',
          specialization: 'General Physician & Emergency Medical Officer',
          qualification: 'MBBS',
          experience_years: 8,
          languages: JSON.stringify(['Hindi', 'English']),
          consultation_fee: 300.00,
          bio: 'Emergency Medical Officer in charge of 24x7 trauma, critical care, and primary acute interventions.',
          available_days: JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
          available_hours: JSON.stringify({ start: '09:00', end: '20:00', slot_duration_mins: 20 }),
          status: 'active'
        },
        {
          id: 'doc_priya_gupta',
          hospital_id: 'hosp_techhanu_001',
          department_id: 'dept_pedia',
          name: 'Dr. Priya Gupta',
          photo_url: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=400&auto=format&fit=crop&q=80',
          specialization: 'Pediatrician & Child Health Specialist',
          qualification: 'MBBS, DCH, MD',
          experience_years: 10,
          languages: JSON.stringify(['Hindi', 'English']),
          consultation_fee: 400.00,
          bio: 'Comprehensive child healthcare, neonatal care, growth monitoring, and routine immunizations.',
          available_days: JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
          available_hours: JSON.stringify({ start: '09:00', end: '20:00', slot_duration_mins: 20 }),
          status: 'active'
        }
      ];

      for (const doc of officialDoctors) {
        await run(
          `INSERT OR REPLACE INTO doctors (id, hospital_id, department_id, name, photo_url, specialization, qualification, experience_years, languages, consultation_fee, bio, available_days, available_hours, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            doc.id,
            doc.hospital_id,
            doc.department_id,
            doc.name,
            doc.photo_url,
            doc.specialization,
            doc.qualification,
            doc.experience_years,
            doc.languages,
            doc.consultation_fee,
            doc.bio,
            doc.available_days,
            doc.available_hours,
            doc.status
          ]
        );
      }
    }

    // 4. Ensure wards and beds exist
    const bedCountRow = await get('SELECT count(*) as cnt FROM beds WHERE hospital_id = ?', ['hosp_techhanu_001']);
    const bedCount = bedCountRow ? bedCountRow.cnt : 0;

    if (bedCount === 0) {
      console.log('🌱 [Database Bootstrap] Seeding 5 wards and 22 hospital beds...');
      const wards = [
        ['ward_emergency', 'hosp_techhanu_001', 'Emergency Ward', 'Emergency', 1, 4, 1500.00],
        ['ward_male_gen', 'hosp_techhanu_001', 'Male General Ward', 'General', 1, 6, 800.00],
        ['ward_female_gen', 'hosp_techhanu_001', 'Female General Ward', 'General', 1, 6, 800.00],
        ['ward_icu', 'hosp_techhanu_001', 'Intensive Care Unit (ICU)', 'ICU', 2, 3, 3500.00],
        ['ward_pvt', 'hosp_techhanu_001', 'Private Deluxe Rooms', 'Private', 2, 3, 2000.00]
      ];

      for (const w of wards) {
        await run(
          `INSERT OR IGNORE INTO wards (id, hospital_id, name, type, floor_number, total_beds, daily_rate, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
          w
        );
      }

      const bedConfigs = [
        { wardId: 'ward_emergency', prefix: 'EMG', count: 4, type: 'emergency' },
        { wardId: 'ward_male_gen', prefix: 'MG', count: 6, type: 'general' },
        { wardId: 'ward_female_gen', prefix: 'FG', count: 6, type: 'general' },
        { wardId: 'ward_icu', prefix: 'ICU', count: 3, type: 'icu' },
        { wardId: 'ward_pvt', prefix: 'PVT', count: 3, type: 'private' }
      ];

      for (const cfg of bedConfigs) {
        for (let i = 1; i <= cfg.count; i++) {
          const bedId = `bed_${cfg.prefix.toLowerCase()}_${i}`;
          const bedNumber = `${cfg.prefix}-${String(i).padStart(2, '0')}`;
          await run(
            `INSERT OR IGNORE INTO beds (id, hospital_id, ward_id, bed_number, bed_type, status, is_occupied)
             VALUES (?, ?, ?, ?, ?, 'available', 0)`,
            [bedId, 'hosp_techhanu_001', cfg.wardId, bedNumber, cfg.type]
          );
        }
      }
    }

    // Checkpoint SQLite WAL
    try {
      await run('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch (e) {}

    // Synchronize memory cache
    const { syncMemoryCache } = require('./index');
    syncMemoryCache();

    console.log('✅ [Database Bootstrap] SQLite database verified & synchronized successfully.');
  } catch (err) {
    console.error('❌ [Database Bootstrap Error]', err.message);
  }
}

module.exports = { bootstrapDatabase };
