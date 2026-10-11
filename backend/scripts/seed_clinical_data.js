const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, '../../database/vardan_hospital.db');
const db = new sqlite3.Database(dbPath);

console.log('Seeding initial clinical and operational records in SQLite...');

db.serialize(() => {
  // 1. Check bed allocations
  db.get('SELECT count(*) as cnt FROM bed_allocations', (err, row) => {
    if (!err && row.cnt === 0) {
      console.log('Seeding bed allocations & updating beds...');
      const now = new Date().toISOString();
      const past2Days = new Date(Date.now() - 2 * 86400000).toISOString();

      // Occupy bed_icu_01
      db.run(`UPDATE beds SET status = 'occupied', patient_name = 'Abdul Samad', patient_phone = '+919812345685', allocated_at = ?, notes = 'Acute Respiratory Distress' WHERE id = 'bed_icu_01'`, [past2Days]);
      db.run(`INSERT INTO bed_allocations (id, hospital_id, bed_id, ward_id, patient_name, allocated_at, status, notes) VALUES ('alloc_01', 'hosp_techhanu_001', 'bed_icu_01', 'ward_icu', 'Abdul Samad', ?, 'active', 'ICU Care')`, [past2Days]);

      // Occupy bed_icu_02
      db.run(`UPDATE beds SET status = 'occupied', patient_name = 'Ramesh Pandey', patient_phone = '+919812345686', allocated_at = ?, notes = 'Post-stroke observation' WHERE id = 'bed_icu_02'`, [past2Days]);
      db.run(`INSERT INTO bed_allocations (id, hospital_id, bed_id, ward_id, patient_name, allocated_at, status, notes) VALUES ('alloc_02', 'hosp_techhanu_001', 'bed_icu_02', 'ward_icu', 'Ramesh Pandey', ?, 'active', 'ICU Care')`, [past2Days]);

      // Occupy bed_gwm_01
      db.run(`UPDATE beds SET status = 'occupied', patient_name = 'Suresh Yadav', patient_phone = '+919812345687', allocated_at = ?, notes = 'Dengue recovery' WHERE id = 'bed_gwm_01'`, [now]);
      db.run(`INSERT INTO bed_allocations (id, hospital_id, bed_id, ward_id, patient_name, allocated_at, status, notes) VALUES ('alloc_03', 'hosp_techhanu_001', 'bed_gwm_01', 'ward_gen_male', 'Suresh Yadav', ?, 'active', 'Male Ward')`, [now]);

      // Occupy bed_gwm_02
      db.run(`UPDATE beds SET status = 'occupied', patient_name = 'Kishan Lal', patient_phone = '+919812345688', allocated_at = ?, notes = 'Post-operative monitoring' WHERE id = 'bed_gwm_02'`, [now]);
      db.run(`INSERT INTO bed_allocations (id, hospital_id, bed_id, ward_id, patient_name, allocated_at, status, notes) VALUES ('alloc_04', 'hosp_techhanu_001', 'bed_gwm_02', 'ward_gen_male', 'Kishan Lal', ?, 'active', 'Male Ward')`, [now]);

      // Occupy bed_gwf_01
      db.run(`UPDATE beds SET status = 'occupied', patient_name = 'Meena Devi', patient_phone = '+919812345689', allocated_at = ?, notes = 'Typhoid recovery' WHERE id = 'bed_gwf_01'`, [now]);
      db.run(`INSERT INTO bed_allocations (id, hospital_id, bed_id, ward_id, patient_name, allocated_at, status, notes) VALUES ('alloc_05', 'hosp_techhanu_001', 'bed_gwf_01', 'ward_gen_female', 'Meena Devi', ?, 'active', 'Female Ward')`, [now]);

      // Occupy bed_sp_01
      db.run(`UPDATE beds SET status = 'occupied', patient_name = 'Anita Srivastava', patient_phone = '+919812345690', allocated_at = ?, notes = 'Neurology rehab' WHERE id = 'bed_sp_01'`, [now]);
      db.run(`INSERT INTO bed_allocations (id, hospital_id, bed_id, ward_id, patient_name, allocated_at, status, notes) VALUES ('alloc_06', 'hosp_techhanu_001', 'bed_sp_01', 'ward_semi_pvt', 'Anita Srivastava', ?, 'active', 'Semi-Private Room')`, [now]);

      // Update ward occupancy counts
      db.run(`UPDATE wards SET occupied_beds = 2 WHERE id = 'ward_icu'`);
      db.run(`UPDATE wards SET occupied_beds = 2 WHERE id = 'ward_gen_male'`);
      db.run(`UPDATE wards SET occupied_beds = 1 WHERE id = 'ward_gen_female'`);
      db.run(`UPDATE wards SET occupied_beds = 1 WHERE id = 'ward_semi_pvt'`);
      db.run(`UPDATE wards SET occupied_beds = 0 WHERE id = 'ward_deluxe'`);
    }
  });

  // 2. Check emergency cases
  db.get('SELECT count(*) as cnt FROM emergency_cases', (err, row) => {
    if (!err && row.cnt === 0) {
      console.log('Seeding emergency cases...');
      const emgStmt = db.prepare(`INSERT INTO emergency_cases (id, hospital_id, case_code, patient_name, phone, age, gender, triage_priority, symptoms, attending_doctor, vitals, status, arrived_at, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      emgStmt.run('emg_001', 'hosp_techhanu_001', 'EMG-8101', 'Sunil Verma', '+919812345691', 45, 'Male', 'Severe', 'Acute chest discomfort & cold sweats', 'Dr. Raj Kumar', 'BP 140/90, HR 98, SpO2 96%', 'Under Treatment', new Date().toISOString(), 'ECG ordered, IV fluids started');
      emgStmt.run('emg_002', 'hosp_techhanu_001', 'EMG-8102', 'Munni Devi', '+919812345692', 62, 'Female', 'Severe', 'Sudden collapse, high fever, shivering', 'Dr. Raj Kumar', 'BP 105/68, HR 108, SpO2 93%', 'Admitted to ICU', new Date().toISOString(), 'Shifted to ICU Bed-01');
      emgStmt.run('emg_003', 'hosp_techhanu_001', 'EMG-8103', 'Mohd. Arif', '+919812345693', 29, 'Male', 'Moderate', 'Road accident, knee abrasion & swelling', 'Dr. Raj Kumar', 'BP 122/80, HR 82, SpO2 99%', 'Stabilized', new Date().toISOString(), 'Dressing done, X-Ray cleared');
      emgStmt.finalize();
    }
  });

  // 3. Check bills
  db.get('SELECT count(*) as cnt FROM bills', (err, row) => {
    if (!err && row.cnt === 0) {
      console.log('Seeding bills & payments...');
      const billStmt = db.prepare(`INSERT INTO bills (id, hospital_id, bill_no, patient_name, patient_phone, bill_type, total_amount, discount_amount, paid_amount, balance_amount, payment_status, payment_mode, items_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      billStmt.run('bill_001', 'hosp_techhanu_001', 'INV-8001', 'Rohan Gupta', '+919876543210', 'OPD Consultation', 400, 0, 400, 0, 'paid', 'UPI', JSON.stringify([{ name: 'General Physician Consultation', price: 400, qty: 1 }]));
      billStmt.run('bill_002', 'hosp_techhanu_001', 'INV-8002', 'Pooja Verma', '+919812345679', 'OPD Consultation', 400, 0, 400, 0, 'paid', 'Cash', JSON.stringify([{ name: 'General Physician Consultation', price: 400, qty: 1 }]));
      billStmt.run('bill_003', 'hosp_techhanu_001', 'INV-8003', 'Suresh Yadav', '+919812345687', 'IPD Bed Stay & Pathology', 2400, 0, 2000, 400, 'partial', 'UPI', JSON.stringify([{ name: 'General Ward Stay (3 Days)', price: 1800, qty: 1 }, { name: 'CBC + Widal Test', price: 600, qty: 1 }]));
      billStmt.run('bill_004', 'hosp_techhanu_001', 'INV-8004', 'Abdul Samad', '+919812345685', 'ICU Critical Care Admission', 10500, 0, 10500, 0, 'paid', 'Card', JSON.stringify([{ name: 'ICU Bed Stay (3 Days)', price: 10500, qty: 1 }]));
      billStmt.run('bill_005', 'hosp_techhanu_001', 'INV-8005', 'Munni Devi', '+919812345692', 'Emergency Diagnostics', 1850, 0, 1850, 0, 'paid', 'Cash', JSON.stringify([{ name: 'Emergency Triage Care', price: 500, qty: 1 }, { name: 'Blood Pathology Panel', price: 1350, qty: 1 }]));
      billStmt.finalize();

      // Record payments
      db.run(`INSERT INTO payments (id, hospital_id, bill_id, amount, payment_mode, reference_no, notes) VALUES ('pay_01', 'hosp_techhanu_001', 'bill_001', 400, 'UPI', 'UPI/2026/89412', 'OPD Fee')`);
      db.run(`INSERT INTO payments (id, hospital_id, bill_id, amount, payment_mode, reference_no, notes) VALUES ('pay_02', 'hosp_techhanu_001', 'bill_002', 400, 'Cash', 'CASH/2026/01', 'OPD Fee')`);
      db.run(`INSERT INTO payments (id, hospital_id, bill_id, amount, payment_mode, reference_no, notes) VALUES ('pay_03', 'hosp_techhanu_001', 'bill_003', 2000, 'UPI', 'UPI/2026/89415', 'Advance IPD Payment')`);
      db.run(`INSERT INTO payments (id, hospital_id, bill_id, amount, payment_mode, reference_no, notes) VALUES ('pay_04', 'hosp_techhanu_001', 'bill_004', 10500, 'Card', 'POS/HDFC/9921', 'ICU Settlement')`);
      db.run(`INSERT INTO payments (id, hospital_id, bill_id, amount, payment_mode, reference_no, notes) VALUES ('pay_05', 'hosp_techhanu_001', 'bill_005', 1850, 'Cash', 'CASH/2026/02', 'Emergency Care')`);
    }
  });

  // 4. Check expenses
  db.get('SELECT count(*) as cnt FROM expenses', (err, row) => {
    if (!err && row.cnt === 0) {
      console.log('Seeding operational expenses...');
      const expStmt = db.prepare(`INSERT INTO expenses (id, hospital_id, expense_no, category, amount, description, payment_mode, approved_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
      expStmt.run('exp_001', 'hosp_techhanu_001', 'EXP-501', 'Medical Supplies', 4500, 'Medical Oxygen Cylinders Refill (5 units)', 'UPI', 'Dr. Amit Sharma');
      expStmt.run('exp_002', 'hosp_techhanu_001', 'EXP-502', 'Utilities', 3200, 'Diesel for 24x7 Emergency Generator Backup', 'Cash', 'Dr. Raj Kumar');
      expStmt.run('exp_003', 'hosp_techhanu_001', 'EXP-503', 'Sanitization', 1850, 'Hospital Campus Sterilization & Infection Control', 'UPI', 'Sister Sunita Rawat');
      expStmt.run('exp_004', 'hosp_techhanu_001', 'EXP-504', 'Laboratory Reagents', 6800, 'Pathology Test Kits & Calibrator Packs', 'Bank Transfer', 'Dr. Amit Sharma');
      expStmt.finalize();
    }
  });

  // 5. Check lab orders
  db.get('SELECT count(*) as cnt FROM lab_orders', (err, row) => {
    if (!err && row.cnt === 0) {
      console.log('Seeding lab orders...');
      const labStmt = db.prepare(`INSERT INTO lab_orders (id, hospital_id, order_no, patient_name, patient_phone, test_id, test_name, doctor_name, status, result_summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      labStmt.run('lo_001', 'hosp_techhanu_001', 'LAB-301', 'Suresh Yadav', '+919812345687', 'lab_cbc', 'Complete Blood Count (CBC) with ESR', 'Dr. Amit Sharma', 'Completed', 'Hb: 12.8 g/dL, Platelets: 1.15 Lac, TLC: 7400/cumm');
      labStmt.run('lo_002', 'hosp_techhanu_001', 'LAB-302', 'Meena Devi', '+919812345689', 'lab_widal', 'Typhoid Widal Slide & Tube Test', 'Dr. Amit Sharma', 'Completed', 'Widal Positive (S. Typhi O 1:160, H 1:160)');
      labStmt.run('lo_003', 'hosp_techhanu_001', 'LAB-303', 'Abdul Samad', '+919812345685', 'lab_kft', 'Kidney Function Test (KFT / RFT Profile)', 'Dr. Raj Kumar', 'Processing', 'Sample received in laboratory; under testing');
      labStmt.finalize();
    }
  });

  // 6. Check radiology orders
  db.get('SELECT count(*) as cnt FROM radiology_orders', (err, row) => {
    if (!err && row.cnt === 0) {
      console.log('Seeding radiology orders...');
      const radStmt = db.prepare(`INSERT INTO radiology_orders (id, hospital_id, order_no, patient_name, patient_phone, scan_type, doctor_name, status, findings) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      radStmt.run('ro_001', 'hosp_techhanu_001', 'RAD-201', 'Sunil Verma', '+919812345691', 'Digital Chest X-Ray PA View', 'Dr. Raj Kumar', 'Completed', 'Normal cardiac size, clear lung parenchyma, no focal consolidation');
      radStmt.run('ro_002', 'hosp_techhanu_001', 'RAD-202', 'Mohd. Arif', '+919812345693', 'Right Knee & Ankle X-Ray AP/LAT', 'Dr. Raj Kumar', 'Completed', 'No bony fracture or joint space irregularity detected');
      radStmt.finalize();
    }
  });

  console.log('Seeding complete.');
});

setTimeout(() => {
  db.close();
}, 1000);
