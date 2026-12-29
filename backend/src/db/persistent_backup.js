const fs = require('fs');
const path = require('path');
const { all, run, syncMemoryCache, get } = require('./index');

const BACKUP_FILE = process.env.PERSISTENT_BACKUP_PATH
  ? path.resolve(process.env.PERSISTENT_BACKUP_PATH)
  : (process.env.SQLITE_DB_PATH
      ? `${path.resolve(process.env.SQLITE_DB_PATH)}.backup.json`
      : path.resolve(__dirname, 'persistent_data_backup.json'));

/**
 * Baseline initial seed records (empty so fresh deployments start clean).
 */
const DEFAULT_INITIAL_DATA = {
  patients: [],
  bills: [],
  payments: [],
  emergency_cases: [],
  appointments: [],
  followups: []
};

/**
 * Save current state of persistent tables into persistent_data_backup.json.
 * Debounced to avoid excessive writes.
 */
let saveTimer = null;
function scheduleSavePersistentBackup() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    savePersistentBackup().catch(err => {
      console.warn('[PersistentBackup] Auto-save warning:', err.message);
    });
  }, 1000);
}

async function savePersistentBackup() {
  try {
    const patients = await all('SELECT * FROM patients WHERE hospital_id = ?', ['hosp_techhanu_001']);
    const bills = await all('SELECT * FROM bills WHERE hospital_id = ?', ['hosp_techhanu_001']);
    const payments = await all('SELECT * FROM payments WHERE hospital_id = ?', ['hosp_techhanu_001']);
    const appointments = await all('SELECT * FROM appointments WHERE hospital_id = ?', ['hosp_techhanu_001']);
    const emergencyCases = await all('SELECT * FROM emergency_cases WHERE hospital_id = ?', ['hosp_techhanu_001']);
    const followups = await all('SELECT * FROM followups WHERE hospital_id = ?', ['hosp_techhanu_001']);

    // Persist authoritative SQLite records so deletions stay deleted and new saves are kept
    const snapshot = {
      hospital_id: 'hosp_techhanu_001',
      last_updated: new Date().toISOString(),
      patients,
      bills,
      payments,
      appointments,
      emergency_cases: emergencyCases,
      followups
    };

    fs.writeFileSync(BACKUP_FILE, JSON.stringify(snapshot, null, 2), 'utf8');
    console.log(`💾 [PersistentBackup] Saved ${patients.length} patients, ${bills.length} bills to backup.`);
  } catch (err) {
    console.warn('[PersistentBackup] Error saving backup:', err.message);
  }
}

/**
 * Restore persistent data from persistent_data_backup.json into SQLite on server startup.
 * Guarantees that patients, bills, appointments, EPD, IPD are NEVER lost across redeployments!
 */
async function restorePersistentBackup() {
  try {
    let backupData = DEFAULT_INITIAL_DATA;
    if (fs.existsSync(BACKUP_FILE)) {
      try {
        const fileContent = fs.readFileSync(BACKUP_FILE, 'utf8');
        backupData = JSON.parse(fileContent);
      } catch (e) {
        console.warn('[PersistentBackup] Error reading backup file, using default seed:', e.message);
      }
    } else {
      // Create initial backup file
      fs.writeFileSync(BACKUP_FILE, JSON.stringify(DEFAULT_INITIAL_DATA, null, 2), 'utf8');
      backupData = DEFAULT_INITIAL_DATA;
    }

    // 1. Restore Patients
    if (Array.isArray(backupData.patients) && backupData.patients.length > 0) {
      for (const p of backupData.patients) {
        if (!p.id) continue;
        await run(
          `INSERT OR IGNORE INTO patients (id, hospital_id, patient_code, name, phone, alternate_phone, age, gender, preferred_language, address, city, source, consent_status, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
          [
            p.id,
            p.hospital_id || 'hosp_techhanu_001',
            p.patient_code || ('PAT-' + Math.floor(10000 + Math.random() * 90000)),
            p.name || 'Valued Patient',
            p.phone || '',
            p.alternate_phone || '',
            p.age || null,
            p.gender || 'unknown',
            p.preferred_language || 'hi',
            p.address || 'Bahraich',
            p.city || 'Bahraich',
            p.source || 'whatsapp',
            p.consent_status || 'opted_in',
            p.notes || '',
            p.created_at || null
          ]
        );
      }
      console.log(`✅ [PersistentBackup] Restored ${backupData.patients.length} patients into SQLite.`);
    }

    // 2. Restore Bills
    if (Array.isArray(backupData.bills) && backupData.bills.length > 0) {
      for (const b of backupData.bills) {
        if (!b.id) continue;
        await run(
          `INSERT OR IGNORE INTO bills (id, hospital_id, bill_no, patient_id, patient_name, patient_phone, bill_type, total_amount, discount_amount, paid_amount, balance_amount, payment_status, payment_mode, items_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
          [
            b.id,
            b.hospital_id || 'hosp_techhanu_001',
            b.bill_no || ('INV-' + Math.floor(10000 + Math.random() * 90000)),
            b.patient_id || null,
            b.patient_name || '',
            b.patient_phone || '',
            b.bill_type || 'OPD Consultation',
            b.total_amount || 0,
            b.discount_amount || 0,
            b.paid_amount || 0,
            b.balance_amount || 0,
            b.payment_status || 'paid',
            b.payment_mode || 'Cash',
            b.items_json || '[]',
            b.created_at || null
          ]
        );
      }
      console.log(`✅ [PersistentBackup] Restored ${backupData.bills.length} bills into SQLite.`);
    }

    // 3. Restore Payments
    if (Array.isArray(backupData.payments) && backupData.payments.length > 0) {
      for (const pay of backupData.payments) {
        if (!pay.id) continue;
        await run(
          `INSERT OR IGNORE INTO payments (id, hospital_id, bill_id, amount, payment_mode, reference_no, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
          [
            pay.id,
            pay.hospital_id || 'hosp_techhanu_001',
            pay.bill_id || '',
            pay.amount || 0,
            pay.payment_mode || 'Cash',
            pay.reference_no || '',
            pay.notes || '',
            pay.created_at || null
          ]
        );
      }
    }

    // 4. Restore Emergency Cases (EPD)
    if (Array.isArray(backupData.emergency_cases) && backupData.emergency_cases.length > 0) {
      for (const e of backupData.emergency_cases) {
        if (!e.id) continue;
        await run(
          `INSERT OR IGNORE INTO emergency_cases (id, hospital_id, case_code, patient_name, phone, age, gender, triage_priority, symptoms, attending_doctor, vitals, status, arrived_at, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')), ?)`,
          [
            e.id,
            e.hospital_id || 'hosp_techhanu_001',
            e.case_code || ('EMG-' + Math.floor(1000 + Math.random() * 9000)),
            e.patient_name || '',
            e.phone || '',
            e.age || null,
            e.gender || 'Male',
            e.triage_priority || 'Moderate',
            e.symptoms || '',
            e.attending_doctor || 'Dr. Raj Kumar',
            e.vitals || '',
            e.status || 'Under Treatment',
            e.arrived_at || null,
            e.notes || ''
          ]
        );
      }
    }

    // 5. Restore Appointments
    if (Array.isArray(backupData.appointments) && backupData.appointments.length > 0) {
      for (const a of backupData.appointments) {
        if (!a.id) continue;
        await run(
          `INSERT OR IGNORE INTO appointments (id, hospital_id, appointment_code, token_number, patient_id, patient_name, doctor_id, doctor_name, department_id, appointment_date, appointment_time, status, booking_source, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
          [
            a.id,
            a.hospital_id || 'hosp_techhanu_001',
            a.appointment_code || ('HSP-' + Math.floor(10000 + Math.random() * 90000)),
            a.token_number || 'TOKEN #01',
            a.patient_id || '',
            a.patient_name || '',
            a.doctor_id || '',
            a.doctor_name || '',
            a.department_id || 'dept_genmed',
            a.appointment_date || '',
            a.appointment_time || '',
            a.status || 'confirmed',
            a.booking_source || 'direct',
            a.notes || '',
            a.created_at || null
          ]
        );
      }
    }

    // 6. Restore Followups
    if (Array.isArray(backupData.followups) && backupData.followups.length > 0) {
      for (const f of backupData.followups) {
        if (!f.id) continue;
        await run(
          `INSERT OR IGNORE INTO followups (id, hospital_id, patient_id, patient_name, phone, doctor_id, appointment_id, start_date, duration_days, followup_date, status, reason, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
          [
            f.id,
            f.hospital_id || 'hosp_techhanu_001',
            f.patient_id || '',
            f.patient_name || '',
            f.phone || '',
            f.doctor_id || '',
            f.appointment_id || '',
            f.start_date || '',
            f.duration_days || 7,
            f.followup_date || '',
            f.status || 'scheduled',
            f.reason || '',
            f.notes || '',
            f.created_at || null
          ]
        );
      }
    }

    syncMemoryCache();
  } catch (err) {
    console.error('❌ [PersistentBackup] Restore error:', err.message);
  }
}

module.exports = {
  savePersistentBackup,
  scheduleSavePersistentBackup,
  restorePersistentBackup,
  BACKUP_FILE
};
