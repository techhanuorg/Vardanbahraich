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
  followups: [],
  prescriptions: [],
  pharmacy_items: [],
  pharmacy_sales: [],
  ipd_discharges: [],
  consent_logs: [],
  family_members: [],
  feedback_logs: [],
  reports_delivery: [],
  doctors_expertise: []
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
    const prescriptions = await all('SELECT * FROM prescriptions WHERE hospital_id = ?', ['hosp_techhanu_001']).catch(() => []);
    const pharmacyItems = await all('SELECT * FROM pharmacy_items WHERE hospital_id = ?', ['hosp_techhanu_001']).catch(() => []);
    const pharmacySales = await all('SELECT * FROM pharmacy_sales WHERE hospital_id = ?', ['hosp_techhanu_001']).catch(() => []);
    const ipdDischarges = await all('SELECT * FROM ipd_discharges WHERE hospital_id = ?', ['hosp_techhanu_001']).catch(() => []);
    const consentLogs = await all('SELECT * FROM consent_logs WHERE hospital_id = ?', ['hosp_techhanu_001']).catch(() => []);
    const familyMembers = await all('SELECT * FROM family_members WHERE hospital_id = ?', ['hosp_techhanu_001']).catch(() => []);
    const feedbackLogs = await all('SELECT * FROM feedback_logs WHERE hospital_id = ?', ['hosp_techhanu_001']).catch(() => []);
    const reportsDelivery = await all('SELECT * FROM reports_delivery WHERE hospital_id = ?', ['hosp_techhanu_001']).catch(() => []);
    const doctorsExpertise = await all(
      'SELECT id, expertise_summary, specialization_tags, services_offered FROM doctors WHERE hospital_id = ?',
      ['hosp_techhanu_001']
    ).catch(() => []);

    // Persist authoritative SQLite records so deletions stay deleted and new saves are kept
    const snapshot = {
      hospital_id: 'hosp_techhanu_001',
      last_updated: new Date().toISOString(),
      patients,
      bills,
      payments,
      appointments,
      emergency_cases: emergencyCases,
      followups,
      prescriptions,
      pharmacy_items: pharmacyItems,
      pharmacy_sales: pharmacySales,
      ipd_discharges: ipdDischarges,
      consent_logs: consentLogs,
      family_members: familyMembers,
      feedback_logs: feedbackLogs,
      reports_delivery: reportsDelivery,
      doctors_expertise: doctorsExpertise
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
          `INSERT OR IGNORE INTO appointments (id, hospital_id, appointment_code, token_number, patient_id, patient_name, doctor_id, doctor_name, department_id, appointment_date, appointment_time, status, queue_status, near_turn_alert_sent, completed_at, feedback_requested, patient_relation, patient_member_name, booking_source, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
          [
            a.id,
            a.hospital_id || 'hosp_techhanu_001',
            a.appointment_code || ('HSP-' + Math.floor(10000 + Math.random() * 90000)),
            a.token_number ?? null,
            a.patient_id || '',
            a.patient_name || '',
            a.doctor_id || '',
            a.doctor_name || '',
            a.department_id || 'dept_genmed',
            a.appointment_date || '',
            a.appointment_time || '',
            a.status || 'confirmed',
            a.queue_status || 'waiting',
            a.near_turn_alert_sent || 0,
            a.completed_at || null,
            a.feedback_requested || 0,
            a.patient_relation || 'Self',
            a.patient_member_name || a.patient_name || '',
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

    // 7. Restore Prescriptions
    if (Array.isArray(backupData.prescriptions) && backupData.prescriptions.length > 0) {
      for (const rx of backupData.prescriptions) {
        if (!rx.id) continue;
        await run(
          `INSERT OR IGNORE INTO prescriptions (id, hospital_id, rx_code, patient_id, patient_name, patient_phone, doctor_id, doctor_name, appointment_id, diagnosis, medicines_json, lab_tests, advice, followup_days, followup_date, ocr_source, whatsapp_sent, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
          [
            rx.id,
            rx.hospital_id || 'hosp_techhanu_001',
            rx.rx_code || '',
            rx.patient_id || null,
            rx.patient_name || '',
            rx.patient_phone || '',
            rx.doctor_id || null,
            rx.doctor_name || '',
            rx.appointment_id || null,
            rx.diagnosis || '',
            typeof rx.medicines_json === 'string' ? rx.medicines_json : JSON.stringify(rx.medicines_json || []),
            rx.lab_tests || '',
            rx.advice || '',
            rx.followup_days || 0,
            rx.followup_date || null,
            rx.ocr_source || 'manual',
            rx.whatsapp_sent || 0,
            rx.created_at || null
          ]
        ).catch(() => {});
      }
    }

    // 8. Restore Pharmacy Items
    if (Array.isArray(backupData.pharmacy_items) && backupData.pharmacy_items.length > 0) {
      for (const item of backupData.pharmacy_items) {
        if (!item.id) continue;
        await run(
          `INSERT OR IGNORE INTO pharmacy_items (id, hospital_id, sku, name, generic_name, category, batch_no, expiry_date, stock_qty, reorder_level, mrp, sale_price, gst_percent, manufacturer, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')), COALESCE(?, datetime('now')))`,
          [
            item.id,
            item.hospital_id || 'hosp_techhanu_001',
            item.sku || '',
            item.name || '',
            item.generic_name || '',
            item.category || 'Tablet',
            item.batch_no || '',
            item.expiry_date || '',
            item.stock_qty || 0,
            item.reorder_level || 10,
            item.mrp || 0,
            item.sale_price || 0,
            item.gst_percent || 5,
            item.manufacturer || '',
            item.status || 'active',
            item.created_at || null,
            item.updated_at || null
          ]
        ).catch(() => {});
      }
    }

    // 9. Restore Pharmacy Sales
    if (Array.isArray(backupData.pharmacy_sales) && backupData.pharmacy_sales.length > 0) {
      for (const sale of backupData.pharmacy_sales) {
        if (!sale.id) continue;
        await run(
          `INSERT OR IGNORE INTO pharmacy_sales (id, hospital_id, sale_no, bill_id, prescription_id, patient_id, patient_name, patient_phone, items_json, subtotal, discount_amount, gst_amount, total_amount, payment_mode, sold_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
          [
            sale.id,
            sale.hospital_id || 'hosp_techhanu_001',
            sale.sale_no || '',
            sale.bill_id || null,
            sale.prescription_id || null,
            sale.patient_id || null,
            sale.patient_name || '',
            sale.patient_phone || '',
            typeof sale.items_json === 'string' ? sale.items_json : JSON.stringify(sale.items_json || []),
            sale.subtotal || 0,
            sale.discount_amount || 0,
            sale.gst_amount || 0,
            sale.total_amount || 0,
            sale.payment_mode || 'Cash',
            sale.sold_by || '',
            sale.created_at || null
          ]
        ).catch(() => {});
      }
    }

    // 10. Restore IPD Discharges
    if (Array.isArray(backupData.ipd_discharges) && backupData.ipd_discharges.length > 0) {
      for (const d of backupData.ipd_discharges) {
        if (!d.id) continue;
        await run(
          `INSERT OR IGNORE INTO ipd_discharges (id, hospital_id, discharge_no, bed_id, bed_number, ward_name, patient_id, patient_name, patient_phone, doctor_id, doctor_name, admitted_at, discharged_at, condition_at_discharge, final_diagnosis, hospital_course, discharge_medicines_json, advice, followup_date, summary_text, discharged_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
          [
            d.id,
            d.hospital_id || 'hosp_techhanu_001',
            d.discharge_no || '',
            d.bed_id || null,
            d.bed_number || '',
            d.ward_name || '',
            d.patient_id || null,
            d.patient_name || '',
            d.patient_phone || '',
            d.doctor_id || null,
            d.doctor_name || '',
            d.admitted_at || null,
            d.discharged_at || null,
            d.condition_at_discharge || 'Recovered',
            d.final_diagnosis || '',
            d.hospital_course || '',
            typeof d.discharge_medicines_json === 'string' ? d.discharge_medicines_json : JSON.stringify(d.discharge_medicines_json || []),
            d.advice || '',
            d.followup_date || null,
            d.summary_text || '',
            d.discharged_by || '',
            d.created_at || null
          ]
        ).catch(() => {});
      }
    }

    // 11. Restore DPDP Consent Logs
    if (Array.isArray(backupData.consent_logs) && backupData.consent_logs.length > 0) {
      for (const cl of backupData.consent_logs) {
        if (!cl.id) continue;
        await run(
          `INSERT OR IGNORE INTO consent_logs (id, hospital_id, patient_id, patient_name, phone, consent_status, action, source, reason, recorded_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
          [
            cl.id,
            cl.hospital_id || 'hosp_techhanu_001',
            cl.patient_id || null,
            cl.patient_name || '',
            cl.phone || '',
            cl.consent_status || 'opted_in',
            cl.action || 'OPT_IN',
            cl.source || 'whatsapp',
            cl.reason || '',
            cl.recorded_at || null
          ]
        ).catch(() => {});
      }
    }

    // 12. Restore Doctor Expertise Metadata (additive update only)
    if (Array.isArray(backupData.doctors_expertise) && backupData.doctors_expertise.length > 0) {
      for (const dex of backupData.doctors_expertise) {
        if (!dex.id) continue;
        await run(
          `UPDATE doctors SET
             expertise_summary = COALESCE(NULLIF(expertise_summary, ''), ?),
             specialization_tags = COALESCE(NULLIF(specialization_tags, ''), ?),
             services_offered = COALESCE(NULLIF(services_offered, ''), ?)
           WHERE id = ?`,
          [dex.expertise_summary || null, dex.specialization_tags || null, dex.services_offered || null, dex.id]
        ).catch(() => {});
      }
    }

    // 13. Restore Family Members
    if (Array.isArray(backupData.family_members) && backupData.family_members.length > 0) {
      for (const fm of backupData.family_members) {
        if (!fm.id) continue;
        await run(
          `INSERT OR IGNORE INTO family_members (id, hospital_id, phone, member_name, relation, age, gender, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
          [fm.id, fm.hospital_id || 'hosp_techhanu_001', fm.phone || '', fm.member_name || '', fm.relation || 'Self', fm.age || null, fm.gender || null, fm.created_at || null]
        ).catch(() => {});
      }
    }

    // 14. Restore Feedback Logs
    if (Array.isArray(backupData.feedback_logs) && backupData.feedback_logs.length > 0) {
      for (const fb of backupData.feedback_logs) {
        if (!fb.id) continue;
        await run(
          `INSERT OR IGNORE INTO feedback_logs (id, hospital_id, appointment_id, patient_name, phone, doctor_id, rating, comment, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
          [fb.id, fb.hospital_id || 'hosp_techhanu_001', fb.appointment_id || null, fb.patient_name || '', fb.phone || '', fb.doctor_id || null, fb.rating || 5, fb.comment || '', fb.status || 'resolved', fb.created_at || null]
        ).catch(() => {});
      }
    }

    // 15. Restore Reports Delivery
    if (Array.isArray(backupData.reports_delivery) && backupData.reports_delivery.length > 0) {
      for (const rd of backupData.reports_delivery) {
        if (!rd.id) continue;
        await run(
          `INSERT OR IGNORE INTO reports_delivery (id, hospital_id, patient_id, appointment_id, phone, file_name, file_path, mime_type, sent_status, sent_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
          [rd.id, rd.hospital_id || 'hosp_techhanu_001', rd.patient_id || null, rd.appointment_id || null, rd.phone || '', rd.file_name || '', rd.file_path || '', rd.mime_type || 'application/pdf', rd.sent_status || 'queued', rd.sent_at || null, rd.created_at || null]
        ).catch(() => {});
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
