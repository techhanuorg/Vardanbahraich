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
      expertise_summary TEXT,
      specialization_tags TEXT,
      services_offered TEXT,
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
      token_number INTEGER,
      appointment_date TEXT NOT NULL,
      appointment_time TEXT NOT NULL,
      status TEXT DEFAULT 'confirmed',
      queue_status TEXT DEFAULT 'waiting',
      near_turn_alert_sent INTEGER DEFAULT 0,
      completed_at TEXT,
      feedback_requested INTEGER DEFAULT 0,
      patient_relation TEXT DEFAULT 'Self',
      patient_member_name TEXT,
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
      user_email TEXT,
      action TEXT NOT NULL,
      resource TEXT,
      resource_id TEXT,
      details TEXT,
      metadata TEXT,
      timestamp TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS whatsapp_auth (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      name TEXT NOT NULL,
      target_audience TEXT NOT NULL,
      template_id TEXT,
      message_content TEXT NOT NULL,
      scheduled_at TEXT,
      status TEXT DEFAULT 'draft',
      total_recipients INTEGER DEFAULT 0,
      successful_count INTEGER DEFAULT 0,
      failed_count INTEGER DEFAULT 0,
      opted_out_skipped INTEGER DEFAULT 0,
      deferred_count INTEGER DEFAULT 0,
      daily_cap_snapshot INTEGER DEFAULT 50,
      min_delay_ms INTEGER DEFAULT 15000,
      max_delay_ms INTEGER DEFAULT 45000,
      batch_size INTEGER DEFAULT 10,
      batch_pause_ms INTEGER DEFAULT 180000,
      error_message TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS campaign_recipients (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL,
      hospital_id TEXT NOT NULL,
      patient_id TEXT,
      patient_name TEXT,
      phone TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      attempts INTEGER DEFAULT 0,
      last_error TEXT,
      sent_at TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS wa_daily_usage (
      usage_date TEXT NOT NULL,
      hospital_id TEXT NOT NULL,
      sent_count INTEGER DEFAULT 0,
      broadcast_count INTEGER DEFAULT 0,
      reminder_count INTEGER DEFAULT 0,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (usage_date, hospital_id)
  );`,
  `CREATE TABLE IF NOT EXISTS wa_outbound_queue (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      recipient_phone TEXT NOT NULL,
      message_text TEXT NOT NULL,
      message_type TEXT DEFAULT 'text',
      media_url TEXT,
      source TEXT DEFAULT 'system',
      status TEXT DEFAULT 'pending',
      attempts INTEGER DEFAULT 0,
      max_attempts INTEGER DEFAULT 3,
      next_retry_at TEXT,
      last_error TEXT,
      sent_at TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS suggested_faqs (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      question TEXT NOT NULL,
      suggested_answer TEXT,
      category TEXT DEFAULT 'Suggested',
      status TEXT DEFAULT 'pending',
      frequency INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      patient_id TEXT,
      phone TEXT NOT NULL,
      language TEXT DEFAULT 'hinglish',
      step TEXT DEFAULT 'IDLE',
      is_human_handoff INTEGER DEFAULT 0,
      state_json TEXT DEFAULT '{}',
      last_message_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS prescriptions (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      rx_code TEXT,
      patient_id TEXT,
      patient_name TEXT NOT NULL,
      patient_phone TEXT,
      doctor_id TEXT,
      doctor_name TEXT,
      appointment_id TEXT,
      diagnosis TEXT,
      medicines_json TEXT DEFAULT '[]',
      lab_tests TEXT,
      advice TEXT,
      followup_days INTEGER DEFAULT 0,
      followup_date TEXT,
      ocr_source TEXT DEFAULT 'manual',
      whatsapp_sent INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS pharmacy_items (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      sku TEXT,
      name TEXT NOT NULL,
      generic_name TEXT,
      category TEXT DEFAULT 'Tablet',
      batch_no TEXT,
      expiry_date TEXT,
      stock_qty INTEGER DEFAULT 0,
      reorder_level INTEGER DEFAULT 10,
      mrp REAL DEFAULT 0,
      sale_price REAL DEFAULT 0,
      gst_percent REAL DEFAULT 5,
      manufacturer TEXT,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS pharmacy_sales (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      sale_no TEXT,
      bill_id TEXT,
      prescription_id TEXT,
      patient_id TEXT,
      patient_name TEXT,
      patient_phone TEXT,
      items_json TEXT DEFAULT '[]',
      subtotal REAL DEFAULT 0,
      discount_amount REAL DEFAULT 0,
      gst_amount REAL DEFAULT 0,
      total_amount REAL DEFAULT 0,
      payment_mode TEXT DEFAULT 'Cash',
      sold_by TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS ipd_discharges (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      discharge_no TEXT,
      bed_id TEXT,
      bed_number TEXT,
      ward_name TEXT,
      patient_id TEXT,
      patient_name TEXT NOT NULL,
      patient_phone TEXT,
      doctor_id TEXT,
      doctor_name TEXT,
      admitted_at TEXT,
      discharged_at TEXT,
      condition_at_discharge TEXT DEFAULT 'Recovered',
      final_diagnosis TEXT,
      hospital_course TEXT,
      discharge_medicines_json TEXT DEFAULT '[]',
      advice TEXT,
      followup_date TEXT,
      summary_text TEXT,
      discharged_by TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS consent_logs (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      patient_id TEXT,
      patient_name TEXT,
      phone TEXT NOT NULL,
      consent_status TEXT NOT NULL,
      action TEXT NOT NULL,
      source TEXT DEFAULT 'whatsapp',
      reason TEXT,
      recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      user_id TEXT,
      role TEXT,
      endpoint TEXT UNIQUE NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      device_label TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS family_members (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      phone TEXT NOT NULL,
      member_name TEXT NOT NULL,
      relation TEXT DEFAULT 'Self',
      age INTEGER,
      gender TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS feedback_logs (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      appointment_id TEXT,
      patient_name TEXT,
      phone TEXT,
      doctor_id TEXT,
      rating INTEGER NOT NULL,
      comment TEXT,
      status TEXT DEFAULT 'resolved',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE TABLE IF NOT EXISTS reports_delivery (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      patient_id TEXT,
      appointment_id TEXT,
      phone TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      mime_type TEXT,
      sent_status TEXT DEFAULT 'queued',
      sent_at TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );`
];

/**
 * Auto-bootstrap and self-heal SQLite database on server startup.
 * Guarantees that Vardan Hospital Bahraich has all tables, active doctors, wards, and beds
 * without ever deleting existing patient, appointment, or billing records.
 */
async function bootstrapDatabase() {
  try {
    console.log('🔄 [Database Bootstrap] Ensuring SQLite schema tables exist...');

    // 0. Create all tables if they do not exist
    for (const sql of TABLE_SCHEMAS) {
      await run(sql);
    }

    // Ensure all columns exist for existing tables (additive-only)
    try {
      const { ensureColumn } = require('./migrate_ipd_20_beds');
      await ensureColumn('wards', 'type', "TEXT DEFAULT 'General'");
      await ensureColumn('wards', 'floor_number', 'INTEGER DEFAULT 1');
      await ensureColumn('wards', 'total_beds', 'INTEGER DEFAULT 0');
      await ensureColumn('wards', 'occupied_beds', 'INTEGER DEFAULT 0');
      await ensureColumn('wards', 'charge_per_day', 'REAL DEFAULT 1000');
      await ensureColumn('wards', 'daily_rate', 'REAL DEFAULT 1000');
      await ensureColumn('wards', 'status', "TEXT DEFAULT 'active'");

      await ensureColumn('beds', 'ward_name', 'TEXT');
      await ensureColumn('beds', 'bed_type', "TEXT DEFAULT 'General'");
      await ensureColumn('beds', 'status', "TEXT DEFAULT 'available'");
      await ensureColumn('beds', 'is_occupied', 'INTEGER DEFAULT 0');
      await ensureColumn('beds', 'patient_id', 'TEXT');
      await ensureColumn('beds', 'patient_name', 'TEXT');
      await ensureColumn('beds', 'patient_phone', 'TEXT');
      await ensureColumn('beds', 'allocated_at', 'TEXT');
      await ensureColumn('beds', 'expected_discharge', 'TEXT');
      await ensureColumn('beds', 'notes', 'TEXT');

      // Ensure all columns exist for doctors (manual symptom & expertise fields)
      await ensureColumn('doctors', 'expertise_summary', 'TEXT');
      await ensureColumn('doctors', 'specialization_tags', 'TEXT');
      await ensureColumn('doctors', 'services_offered', 'TEXT');

      // Ensure all columns exist for patients
      await ensureColumn('patients', 'patient_code', 'TEXT');
      await ensureColumn('patients', 'alternate_phone', 'TEXT');
      await ensureColumn('patients', 'primary_phone', 'TEXT');
      await ensureColumn('patients', 'relation', "TEXT DEFAULT 'Self'");
      await ensureColumn('patients', 'preferred_language', "TEXT DEFAULT 'hi'");
      await ensureColumn('patients', 'consent_status', "TEXT DEFAULT 'opted_in'");
      await ensureColumn('patients', 'wa_opt_out_at', 'TEXT');
      await ensureColumn('patients', 'notes', 'TEXT');
      await ensureColumn('patients', 'updated_at', 'TEXT');

      // Ensure all columns exist for bills & payments
      await ensureColumn('bills', 'bill_no', 'TEXT');
      await ensureColumn('bills', 'bill_type', "TEXT DEFAULT 'OPD Consultation'");
      await ensureColumn('bills', 'balance_amount', 'REAL DEFAULT 0');
      await ensureColumn('bills', 'payment_status', "TEXT DEFAULT 'paid'");
      await ensureColumn('bills', 'payment_mode', "TEXT DEFAULT 'Cash'");
      await ensureColumn('bills', 'items_json', "TEXT DEFAULT '[]'");
      await ensureColumn('payments', 'payment_mode', "TEXT DEFAULT 'Cash'");
      await ensureColumn('payments', 'reference_no', 'TEXT');

      // Ensure all columns exist for appointments
      await ensureColumn('appointments', 'token_number', 'INTEGER');
      await ensureColumn('appointments', 'doctor_name', 'TEXT');
      await ensureColumn('appointments', 'patient_name', 'TEXT');
      await ensureColumn('appointments', 'department_id', "TEXT DEFAULT 'dept_genmed'");
      await ensureColumn('appointments', 'cancel_reason', 'TEXT');
      await ensureColumn('appointments', 'reminder_sent', 'INTEGER DEFAULT 0');
      await ensureColumn('appointments', 'reminder_sent_at', 'TEXT');
      await ensureColumn('appointments', 'queue_status', "TEXT DEFAULT 'waiting'");
      await ensureColumn('appointments', 'near_turn_alert_sent', 'INTEGER DEFAULT 0');
      await ensureColumn('appointments', 'completed_at', 'TEXT');
      await ensureColumn('appointments', 'feedback_requested', 'INTEGER DEFAULT 0');
      await ensureColumn('appointments', 'patient_relation', "TEXT DEFAULT 'Self'");
      await ensureColumn('appointments', 'patient_member_name', 'TEXT');

      // Ensure all columns exist for emergency cases
      await ensureColumn('emergency_cases', 'case_code', 'TEXT');
      await ensureColumn('emergency_cases', 'age', 'INTEGER');
      await ensureColumn('emergency_cases', 'gender', "TEXT DEFAULT 'Male'");
      await ensureColumn('emergency_cases', 'triage_priority', "TEXT DEFAULT 'Moderate'");
      await ensureColumn('emergency_cases', 'symptoms', 'TEXT');
      await ensureColumn('emergency_cases', 'attending_doctor', 'TEXT');
      await ensureColumn('emergency_cases', 'vitals', 'TEXT');
      await ensureColumn('emergency_cases', 'arrived_at', 'TEXT');
      await ensureColumn('emergency_cases', 'notes', 'TEXT');

      // Ensure all columns exist for followups
      await ensureColumn('followups', 'patient_name', 'TEXT');
      await ensureColumn('followups', 'phone', 'TEXT');
      await ensureColumn('followups', 'doctor_id', 'TEXT');
      await ensureColumn('followups', 'appointment_id', 'TEXT');
      await ensureColumn('followups', 'scheduled_date', 'TEXT');
      await ensureColumn('followups', 'start_date', 'TEXT');
      await ensureColumn('followups', 'duration_days', 'INTEGER DEFAULT 7');
      await ensureColumn('followups', 'followup_date', 'TEXT');
      await ensureColumn('followups', 'reason', 'TEXT');

      // Ensure all columns exist for WhatsApp messages, handoffs, and audit logs
      await ensureColumn('messages', 'patient_id', 'TEXT');
      await ensureColumn('messages', 'conversation_id', 'TEXT');
      await ensureColumn('messages', 'wa_message_id', 'TEXT');
      await ensureColumn('messages', 'recipient_phone', 'TEXT');
      await ensureColumn('messages', 'message_type', "TEXT DEFAULT 'text'");
      await ensureColumn('messages', 'message_text', 'TEXT');
      await ensureColumn('messages', 'content', 'TEXT');
      await ensureColumn('messages', 'status', "TEXT DEFAULT 'sent'");

      await ensureColumn('human_handoffs', 'conversation_id', 'TEXT');
      await ensureColumn('human_handoffs', 'patient_id', 'TEXT');
      await ensureColumn('human_handoffs', 'patient_name', 'TEXT');
      await ensureColumn('human_handoffs', 'trigger_reason', 'TEXT');
      await ensureColumn('human_handoffs', 'assigned_staff_id', 'TEXT');
      await ensureColumn('human_handoffs', 'resolved_at', 'TEXT');
      await ensureColumn('human_handoffs', 'notes', 'TEXT');

      await ensureColumn('audit_logs', 'user_email', 'TEXT');
      await ensureColumn('audit_logs', 'metadata', 'TEXT');
      await ensureColumn('audit_logs', 'timestamp', 'TEXT');

      await ensureColumn('campaigns', 'deferred_count', 'INTEGER DEFAULT 0');
      await ensureColumn('campaigns', 'daily_cap_snapshot', 'INTEGER DEFAULT 50');
      await ensureColumn('campaigns', 'min_delay_ms', 'INTEGER DEFAULT 15000');
      await ensureColumn('campaigns', 'max_delay_ms', 'INTEGER DEFAULT 45000');
      await ensureColumn('campaigns', 'batch_size', 'INTEGER DEFAULT 10');
      await ensureColumn('campaigns', 'batch_pause_ms', 'INTEGER DEFAULT 180000');
      await ensureColumn('campaigns', 'error_message', 'TEXT');
      await ensureColumn('users', 'doctor_id', 'TEXT');
      await ensureColumn('bed_allocations', 'patient_phone', 'TEXT');
      await ensureColumn('bed_allocations', 'ward_name', 'TEXT');
      await ensureColumn('bed_allocations', 'bed_number', 'TEXT');
      await ensureColumn('bed_allocations', 'doctor_id', 'TEXT');
      await ensureColumn('bed_allocations', 'provisional_diagnosis', 'TEXT');
      await ensureColumn('bed_allocations', 'allocated_at', 'TEXT');
      await ensureColumn('bed_allocations', 'discharged_at', 'TEXT');

      // Comprehensive B-Tree Indexes covering all frequent hospital filters & joins (zero full table scans)
      const indexSqls = [
        'CREATE INDEX IF NOT EXISTS idx_users_email_active ON users(LOWER(email), status)',
        'CREATE INDEX IF NOT EXISTS idx_users_hosp_role ON users(hospital_id, role)',
        'CREATE INDEX IF NOT EXISTS idx_doctors_hosp_status_name ON doctors(hospital_id, status, name)',
        'CREATE INDEX IF NOT EXISTS idx_doctors_hosp_dept ON doctors(hospital_id, department_id)',
        'CREATE INDEX IF NOT EXISTS idx_patients_hosp_phone ON patients(hospital_id, phone)',
        'CREATE INDEX IF NOT EXISTS idx_patients_hosp_alt_phone ON patients(hospital_id, alternate_phone)',
        'CREATE INDEX IF NOT EXISTS idx_patients_hosp_code ON patients(hospital_id, patient_code)',
        'CREATE INDEX IF NOT EXISTS idx_patients_hosp_created ON patients(hospital_id, created_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_patients_hosp_consent ON patients(hospital_id, consent_status)',
        'CREATE INDEX IF NOT EXISTS idx_appointments_hosp_date ON appointments(hospital_id, appointment_date)',
        'CREATE INDEX IF NOT EXISTS idx_appointments_hosp_date_time ON appointments(hospital_id, appointment_date, appointment_time)',
        'CREATE INDEX IF NOT EXISTS idx_appointments_hosp_doc_date ON appointments(hospital_id, doctor_id, appointment_date, appointment_time)',
        'CREATE INDEX IF NOT EXISTS idx_appointments_hosp_patient_date ON appointments(hospital_id, patient_id, appointment_date DESC)',
        'CREATE INDEX IF NOT EXISTS idx_appointments_hosp_status_date ON appointments(hospital_id, status, appointment_date)',
        'CREATE INDEX IF NOT EXISTS idx_followups_hosp_status_date ON followups(hospital_id, status, followup_date)',
        'CREATE INDEX IF NOT EXISTS idx_followups_hosp_patient_created ON followups(hospital_id, patient_id, created_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_bills_hosp_created ON bills(hospital_id, created_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_bills_hosp_status ON bills(hospital_id, payment_status)',
        'CREATE INDEX IF NOT EXISTS idx_bills_hosp_no ON bills(hospital_id, bill_no)',
        'CREATE INDEX IF NOT EXISTS idx_payments_hosp_bill ON payments(hospital_id, bill_id)',
        'CREATE INDEX IF NOT EXISTS idx_expenses_hosp_date ON expenses(hospital_id, expense_date DESC)',
        'CREATE INDEX IF NOT EXISTS idx_beds_hosp_status ON beds(hospital_id, status)',
        'CREATE INDEX IF NOT EXISTS idx_beds_ward_status ON beds(ward_id, status)',
        'CREATE INDEX IF NOT EXISTS idx_bed_alloc_bed_status ON bed_allocations(bed_id, status, allocated_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_emergency_hosp_status_arrived ON emergency_cases(hospital_id, status, arrived_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_lab_orders_hosp_ordered ON lab_orders(hospital_id, ordered_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_rad_orders_hosp_ordered ON radiology_orders(hospital_id, ordered_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_messages_hosp_phone ON messages(hospital_id, sender_phone, created_at)',
        'CREATE INDEX IF NOT EXISTS idx_campaign_recipients_cmp_status ON campaign_recipients(campaign_id, status)',
        'CREATE INDEX IF NOT EXISTS idx_wa_queue_status ON wa_outbound_queue(status, next_retry_at)',
        'CREATE INDEX IF NOT EXISTS idx_handoffs_hosp_phone ON human_handoffs(hospital_id, phone, status)',
        'CREATE INDEX IF NOT EXISTS idx_prescriptions_hosp_patient ON prescriptions(hospital_id, patient_id, created_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_prescriptions_hosp_doc_created ON prescriptions(hospital_id, doctor_id, created_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_pharmacy_items_hosp_name ON pharmacy_items(hospital_id, name)',
        'CREATE INDEX IF NOT EXISTS idx_pharmacy_sales_hosp_created ON pharmacy_sales(hospital_id, created_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_ipd_discharges_hosp_created ON ipd_discharges(hospital_id, created_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_consent_logs_hosp_phone ON consent_logs(hospital_id, phone, recorded_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_audit_logs_hosp_res_created ON audit_logs(hospital_id, resource, created_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_appointments_queue ON appointments(hospital_id, doctor_id, appointment_date, queue_status)',
        'CREATE INDEX IF NOT EXISTS idx_family_members_hosp_phone ON family_members(hospital_id, phone)',
        'CREATE INDEX IF NOT EXISTS idx_feedback_logs_hosp_status ON feedback_logs(hospital_id, status, created_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_reports_delivery_hosp_patient ON reports_delivery(hospital_id, patient_id, created_at DESC)',
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_doctor_slot ON appointments(doctor_id, appointment_date, appointment_time) WHERE status NOT IN ('cancelled', 'Cancelled')"
      ];
      for (const idxSql of indexSqls) {
        try {
          await run(idxSql);
        } catch (idxErr) {
          console.warn('Index creation note:', idxErr.message);
        }
      }
      await run('PRAGMA optimize;').catch(() => {});
    } catch (colErr) {
      console.warn('Column self-healing note:', colErr.message);
    }

    // 0b. Restore Persistent / Cloud Backup EARLY so custom doctors, settings, deleted-state flags & WhatsApp auth are loaded BEFORE defaults
    let restoredManualClears = {};
    try {
      const { restorePersistentBackup } = require('./persistent_backup');
      const restoredSnap = await restorePersistentBackup();
      if (Array.isArray(restoredSnap?.hospitals) && restoredSnap.hospitals[0]?.settings) {
        const s = typeof restoredSnap.hospitals[0].settings === 'string'
          ? JSON.parse(restoredSnap.hospitals[0].settings)
          : restoredSnap.hospitals[0].settings;
        restoredManualClears = s?.manual_clears || {};
      }
    } catch (earlyBkErr) {
      console.warn('Early backup restore note:', earlyBkErr.message);
    }

    // 1. Ensure hospital record exists
    const hospital = await get('SELECT id, settings FROM hospitals WHERE id = ?', ['hosp_techhanu_001']);
    let manualClears = restoredManualClears;
    if (!hospital) {
      console.log('🌱 [Database Bootstrap] Inserting default hospital profile...');
      await run(
        `INSERT OR IGNORE INTO hospitals (id, name, code, phone, email, address, status, settings)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'hosp_techhanu_001',
          'Vardan Hospital',
          'VARDAN_BAHRAICH',
          '+918318141915',
          'admin@vardanhospital.com',
          'RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich, UP - 271801',
          'active',
          JSON.stringify({ auto_reminder_hours: [24, 2], language_default: 'hi', emergency_phone: '+918318141915' })
        ]
      );
    } else {
      let parsedSettings = {};
      try { parsedSettings = JSON.parse(hospital?.settings || '{}'); } catch (e) {}
      manualClears = parsedSettings?.manual_clears || restoredManualClears || {};
      parsedSettings.emergency_phone = '+918318141915';
      await run(
        `UPDATE hospitals SET phone = '+918318141915', settings = ? WHERE id = 'hosp_techhanu_001'`,
        [JSON.stringify(parsedSettings)]
      );
    }

    // 1b. Ensure active Vardan Hospital admin user exists (and retire legacy demo user credentials)
    const VARDAN_ADMIN_HASH = '$2a$10$EFTJbRPNhPs6c4GtMHccA./IJqmai5D/eRIr.jE00OlD57kFwEDLW';
    const existingAdmin = await get('SELECT * FROM users WHERE id = ?', ['usr_hosp_admin']);
    if (!existingAdmin) {
      await run(
        `INSERT OR IGNORE INTO users (id, hospital_id, name, email, phone, password_hash, role, status)
         VALUES ('usr_hosp_admin', 'hosp_techhanu_001', 'Vardan Hospital Admin', 'vardan', '+918318141915', ?, 'HOSPITAL_ADMIN', 'active')`,
        [VARDAN_ADMIN_HASH]
      );
    } else if (existingAdmin.email === 'admin@techhanuhospital.com') {
      await run(
        `UPDATE users SET name = 'Vardan Hospital Admin', email = 'vardan', password_hash = ?, status = 'active' WHERE id = 'usr_hosp_admin'`,
        [VARDAN_ADMIN_HASH]
      );
    }
    await run(
      `UPDATE users SET status = 'inactive' WHERE id = 'usr_super_admin' AND email = 'superadmin@techhanu.com'`
    );

    // 2. Ensure departments exist
    const deptRows = await all('SELECT id FROM departments WHERE hospital_id = ?', ['hosp_techhanu_001']);
    if (!deptRows || deptRows.length === 0) {
      console.log('🌱 [Database Bootstrap] Seeding default hospital departments...');
      const depts = [
        ['dept_genmed', 'hosp_techhanu_001', 'General Medicine & Fever Clinic', 'Primary Care, Fever & General Physician OPD', 'Dr. Naseeb Ali'],
        ['dept_neuro', 'hosp_techhanu_001', 'Neurology', 'Brain & Nerve Care Visiting Specialist (KGMU)', 'Dr. Atul Kumar Pandey'],
        ['dept_uro', 'hosp_techhanu_001', 'Urology & Renal Transplant', 'Kidney Stone, Prostate & Uro Surgery', 'Dr. Praveen Kumar Jha'],
        ['dept_ortho', 'hosp_techhanu_001', 'Orthopedics & Joint Replacement', 'Bones, Joint & Spine Care Specialist', 'Dr. M. S. Siddiqui'],
        ['dept_surgery', 'hosp_techhanu_001', 'Laparoscopic Surgery', 'Minimally Invasive General & Laparoscopic Surgery', 'Dr. Afzal Ansari'],
        ['dept_emergency', 'hosp_techhanu_001', 'Emergency & Critical Care', '24x7 Critical Care & Accident Response', 'Dr. Pramod Tiwari'],
        ['dept_pedia', 'hosp_techhanu_001', 'Pediatrics', 'Child Health, Newborn Care & Immunization', 'Specialist On Call']
      ];
      for (const d of depts) {
        await run(
          `INSERT OR IGNORE INTO departments (id, hospital_id, name, description, head_doctor_name, status)
           VALUES (?, ?, ?, ?, ?, 'active')`,
          d
        );
      }
    }

    // 3. Ensure official real Vardan Hospital doctors exist (purging legacy dummy doctors)
    await run("DELETE FROM doctors WHERE id IN ('doc_amit_sharma', 'doc_neha_verma', 'doc_raj_kumar', 'doc_priya_gupta')");

    await run("UPDATE doctors SET photo_url = REPLACE(photo_url, '.jpg', '.webp') WHERE photo_url LIKE '/doctors/%.jpg'");
    await run("UPDATE doctors SET photo_url = '/doctors/dr_avatar_surgery.svg' WHERE id = 'doc_afzal_ansari' AND photo_url LIKE '%unsplash.com%'");
    await run("UPDATE doctors SET photo_url = '/doctors/dr_avatar_medicine.svg' WHERE id = 'doc_abid_ansari' AND photo_url LIKE '%unsplash.com%'");
    await run("UPDATE doctors SET photo_url = '/doctors/dr_avatar_critical.svg' WHERE id = 'doc_pramod_tiwari' AND photo_url LIKE '%unsplash.com%'");

    const docCountRow = await get('SELECT count(*) as cnt FROM doctors WHERE hospital_id = ?', ['hosp_techhanu_001']);
    const docCount = docCountRow ? docCountRow.cnt : 0;

    if (docCount === 0 && !manualClears.doctors) {
      console.log('🌱 [Database Bootstrap] Seeding 7 official real Vardan Hospital doctors...');
      const officialDoctors = [
        {
          id: 'doc_praveen_jha',
          hospital_id: 'hosp_techhanu_001',
          department_id: 'dept_uro',
          name: 'Dr. Praveen Kumar Jha',
          photo_url: '/doctors/dr_praveen_jha.webp',
          specialization: 'Senior Urologist & Renal Transplant Specialist',
          qualification: 'MBBS, MS (General Surgery), MCh (Urology & Renal Transplant)',
          experience_years: 14,
          languages: JSON.stringify(['Hindi', 'English']),
          consultation_fee: 500.00,
          bio: 'वरिष्ठ यूरोलॉजिस्ट एवं रीनल ट्रांसप्लांट विशेषज्ञ। गुर्दे की पथरी, प्रोस्टेट बढ़ना (BPH), UTI, लेप्रोस्कोपिक यूरोलॉजी सर्जरी, एवं पुरुष बांझपन उपचार।',
          available_days: JSON.stringify(['Sunday']),
          available_hours: JSON.stringify({ start: '09:00', end: '14:00', slot_duration_mins: 20 }),
          status: 'active'
        },
        {
          id: 'doc_ms_siddiqui',
          hospital_id: 'hosp_techhanu_001',
          department_id: 'dept_ortho',
          name: 'Dr. M. S. Siddiqui',
          photo_url: '/doctors/dr_ms_siddiqui.webp',
          specialization: 'Orthopedic & Joint Replacement Surgeon',
          qualification: 'MBBS, DNB (ORTHO)',
          experience_years: 12,
          languages: JSON.stringify(['Hindi', 'English']),
          consultation_fee: 500.00,
          bio: 'हड्डी एवं जोड़ रोग विशेषज्ञ। जोड़ों का दर्द, रीढ़ की हड्डी, स्पोर्ट्स इंजरी, जोड़ प्रत्यारोपण (Joint Replacement) एवं फिजियोथेरेपी।',
          available_days: JSON.stringify(['Sunday']),
          available_hours: JSON.stringify({ start: '12:00', end: '17:00', slot_duration_mins: 20 }),
          status: 'active'
        },
        {
          id: 'doc_naseeb_ali',
          hospital_id: 'hosp_techhanu_001',
          department_id: 'dept_genmed',
          name: 'Dr. Naseeb Ali',
          photo_url: '/doctors/dr_naseeb_ali.webp',
          specialization: 'General Physician & Fever Clinic Specialist',
          qualification: 'MBBS',
          experience_years: 8,
          languages: JSON.stringify(['Hindi', 'English']),
          consultation_fee: 300.00,
          bio: 'जनरल फिजिशियन एवं फीवर क्लीनिक। तेज बुखार, डेंगू, मलेरिया, टाइफाइड, सिर दर्द, कमजोरी एवं सामान्य रोगों की जांच व उचित उपचार।',
          available_days: JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
          available_hours: JSON.stringify({ start: '09:00', end: '20:00', slot_duration_mins: 20 }),
          status: 'active'
        },
        {
          id: 'doc_atul_pandey',
          hospital_id: 'hosp_techhanu_001',
          department_id: 'dept_neuro',
          name: 'Dr. Atul Kumar Pandey',
          photo_url: '/doctors/dr_atul_pandey.webp',
          specialization: 'Consultant Neurologist (KGMU)',
          qualification: 'MBBS, MD (Medicine), DM (Neurology, KGMU)',
          experience_years: 15,
          languages: JSON.stringify(['Hindi', 'English']),
          consultation_fee: 800.00,
          bio: 'वरिष्ठ न्यूरोलॉजिस्ट (Ex-Asst. Prof. KGMU Lucknow)। सिरदर्द, माइग्रेन, चक्कर आना, मिर्गी/दौरे, नसों की कमजोरी, स्ट्रोक/लकवा एवं रीढ़ रोग।',
          available_days: JSON.stringify(['Sunday']),
          available_hours: JSON.stringify({ start: '10:00', end: '16:00', slot_duration_mins: 20 }),
          status: 'active'
        },
        {
          id: 'doc_afzal_ansari',
          hospital_id: 'hosp_techhanu_001',
          department_id: 'dept_surgery',
          name: 'Dr. Afzal Ansari',
          photo_url: '/doctors/dr_avatar_surgery.svg',
          specialization: 'Consultant Laparoscopic Surgeon',
          qualification: 'MBBS, MS (General Surgery)',
          experience_years: 11,
          languages: JSON.stringify(['Hindi', 'English']),
          consultation_fee: 500.00,
          bio: 'लेप्रोस्कोपिक एवं जनरल सर्जन। पित्त की थैली की पथरी, अपेंडिक्स, हार्निया, एवं दूरबीन विधि से अत्याधुनिक सर्जरी (प्रतिदिन दोपहर 1 से 3)।',
          available_days: JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
          available_hours: JSON.stringify({ start: '13:00', end: '15:00', slot_duration_mins: 20 }),
          status: 'active'
        },
        {
          id: 'doc_abid_ansari',
          hospital_id: 'hosp_techhanu_001',
          department_id: 'dept_genmed',
          name: 'Dr. Abid Ansari',
          photo_url: '/doctors/dr_avatar_medicine.svg',
          specialization: 'Consultant Physician (General Medicine)',
          qualification: 'MBBS, MD (Medicine)',
          experience_years: 10,
          languages: JSON.stringify(['Hindi', 'English']),
          consultation_fee: 400.00,
          bio: 'जनरल मेडिसिन विशेषज्ञ। गंभीर आंतरिक रोग, डायबिटीज, हाई ब्लड प्रेशर, एवं क्रॉनिक इन्फेक्शन विशेषज्ञ (उपलब्धता: ऑन कॉल / कॉन कॉल)।',
          available_days: JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
          available_hours: JSON.stringify({ start: '10:00', end: '18:00', slot_duration_mins: 20 }),
          status: 'active'
        },
        {
          id: 'doc_pramod_tiwari',
          hospital_id: 'hosp_techhanu_001',
          department_id: 'dept_emergency',
          name: 'Dr. Pramod Tiwari',
          photo_url: '/doctors/dr_avatar_critical.svg',
          specialization: 'Consultant Physician & Critical Care',
          qualification: 'MBBS, MD',
          experience_years: 12,
          languages: JSON.stringify(['Hindi', 'English']),
          consultation_fee: 400.00,
          bio: 'कंसल्टेंट फिजिशियन एवं क्रिटिकल केयर विशेषज्ञ। आपातकालीन चिकित्सा, हृदय एवं फेफड़ों की गंभीर बीमारियों के विशेषज्ञ (उपलब्धता: ऑन कॉल)।',
          available_days: JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
          available_hours: JSON.stringify({ start: '10:00', end: '19:00', slot_duration_mins: 20 }),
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

    // 4. Ensure wards and beds exist (unless explicitly cleared manually)
    const bedCountRow = await get('SELECT count(*) as cnt FROM beds WHERE hospital_id = ?', ['hosp_techhanu_001']);
    const bedCount = bedCountRow ? bedCountRow.cnt : 0;

    if (bedCount === 0 && !manualClears.beds) {
      console.log('🌱 [Database Bootstrap] Seeding 5 wards and 20 hospital beds...');
      const wards = [
        ['ward_male_gen', 'hosp_techhanu_001', 'Male General Ward', 'General', 1, 6, 800.00],
        ['ward_female_gen', 'hosp_techhanu_001', 'Female General Ward', 'General', 1, 6, 800.00],
        ['ward_pvt', 'hosp_techhanu_001', 'Private Deluxe Rooms', 'Private', 2, 4, 2000.00],
        ['ward_icu', 'hosp_techhanu_001', 'Intensive Care Unit (ICU)', 'ICU', 2, 2, 3500.00],
        ['ward_emergency', 'hosp_techhanu_001', 'Emergency Ward', 'Emergency', 1, 2, 1500.00]
      ];

      for (const w of wards) {
        await run(
          `INSERT OR IGNORE INTO wards (id, hospital_id, name, type, floor_number, total_beds, daily_rate, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
          w
        );
      }

      const bedConfigs = [
        { wardId: 'ward_male_gen', prefix: 'MG', count: 6, type: 'General' },
        { wardId: 'ward_female_gen', prefix: 'FG', count: 6, type: 'General' },
        { wardId: 'ward_pvt', prefix: 'PVT', count: 4, type: 'Private' },
        { wardId: 'ward_icu', prefix: 'ICU', count: 2, type: 'ICU' },
        { wardId: 'ward_emergency', prefix: 'EMG', count: 2, type: 'Emergency' }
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

    // 5. Ensure default FAQs exist on fresh databases (never overwrites existing or manually cleared FAQs)
    try {
      const faqCountRow = await get('SELECT count(*) as cnt FROM faqs WHERE hospital_id = ?', ['hosp_techhanu_001']);
      if ((!faqCountRow || faqCountRow.cnt === 0) && !manualClears.faqs) {
        const FaqService = require('../services/FaqService');
        await FaqService.ensureDefaultFaqs('hosp_techhanu_001');
      }
    } catch (faqErr) {
      console.warn('Default FAQ seed warning:', faqErr.message);
    }

    // 6. Save synchronized persistent snapshot after bootstrap
    try {
      const { savePersistentBackup } = require('./persistent_backup');
      await savePersistentBackup({ fromBootstrap: true });
    } catch (bkErr) {
      console.warn('Persistent backup snapshot warning:', bkErr.message);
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
