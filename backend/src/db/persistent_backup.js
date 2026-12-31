const fs = require('fs');
const path = require('path');
const { all, run, syncMemoryCache, registerWriteHook, setSuspendWriteHook, persistentDataDir } = require('./index');
const CloudSync = require('./cloud_sync');

const HOSP_ID = 'hosp_techhanu_001';

const BACKUP_FILE = process.env.PERSISTENT_BACKUP_PATH
  ? path.resolve(process.env.PERSISTENT_BACKUP_PATH)
  : process.env.SQLITE_DB_PATH
  ? `${path.resolve(process.env.SQLITE_DB_PATH)}.backup.json`
  : persistentDataDir
  ? path.join(persistentDataDir, 'persistent_data_backup.json')
  : path.resolve(__dirname, 'persistent_data_backup.json');

const DEFAULT_INITIAL_DATA = {
  version: 2,
  hospital_id: HOSP_ID,
  patients: [],
  family_members: [],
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
  feedback_logs: [],
  reports_delivery: [],
  doctors: [],
  departments: [],
  wards: [],
  beds: [],
  bed_allocations: [],
  expenses: [],
  staff: [],
  lab_orders: [],
  radiology_orders: [],
  faqs: [],
  suggested_faqs: [],
  messages: [],
  human_handoffs: [],
  campaigns: [],
  campaign_recipients: [],
  conversations: [],
  wa_outbound_queue: [],
  users: [],
  hospitals: [],
  whatsapp_auth: []
};

let saveTimer = null;
let activeSavePromise = null;
let queuedSaveOptions = null;

function scheduleSavePersistentBackup(delayMs = 1000) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    savePersistentBackup().catch((err) => {
      console.warn('[PersistentBackup] Auto-save warning:', err.message);
    });
  }, delayMs);
  if (typeof saveTimer.unref === 'function') saveTimer.unref();
}

// Automatically persist ANY SQLite write across all tables cleanly!
registerWriteHook(() => scheduleSavePersistentBackup(1000));

async function safeAll(sql, params = []) {
  try {
    return await all(sql, params);
  } catch (e) {
    return [];
  }
}

async function upsertGenericRows(tableName, rows = [], pkColumn = 'id') {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const colsInfo = await safeAll(`PRAGMA table_info(${tableName})`);
  const validCols = new Set(colsInfo.map((c) => c.name));
  if (validCols.size === 0) return;

  for (const row of rows) {
    if (!row || row[pkColumn] === undefined || row[pkColumn] === null) continue;
    const keys = Object.keys(row).filter((k) => validCols.has(k));
    if (keys.length === 0) continue;
    const placeholders = keys.map(() => '?').join(', ');
    const quotedCols = keys.map((k) => `"${k}"`).join(', ');
    const vals = keys.map((k) => {
      const v = row[k];
      if (v !== null && typeof v === 'object') return JSON.stringify(v);
      return v;
    });
    await run(
      `INSERT OR IGNORE INTO "${tableName}" (${quotedCols}) VALUES (${placeholders})`,
      vals
    ).catch(() => {});
  }
}

async function executeSavePersistentBackup(options = {}) {
  try {
    const existingLocal = fs.existsSync(BACKUP_FILE)
      ? (() => {
          try {
            return JSON.parse(fs.readFileSync(BACKUP_FILE, 'utf8'));
          } catch (e) {
            return null;
          }
        })()
      : null;
    const manualResetAt = options.manualReset
      ? new Date().toISOString()
      : options.clearManualReset
      ? null
      : existingLocal?.manual_reset_at || null;

    const snapshot = {
      version: 2,
      hospital_id: HOSP_ID,
      last_updated: new Date().toISOString(),
      manual_reset_at: manualResetAt,
      hospitals: await safeAll('SELECT * FROM hospitals WHERE id = ?', [HOSP_ID]),
      users: await safeAll('SELECT * FROM users WHERE hospital_id = ?', [HOSP_ID]),
      departments: await safeAll('SELECT * FROM departments WHERE hospital_id = ?', [HOSP_ID]),
      doctors: await safeAll('SELECT * FROM doctors WHERE hospital_id = ?', [HOSP_ID]),
      wards: await safeAll('SELECT * FROM wards WHERE hospital_id = ?', [HOSP_ID]),
      beds: await safeAll('SELECT * FROM beds WHERE hospital_id = ?', [HOSP_ID]),
      bed_allocations: await safeAll('SELECT * FROM bed_allocations WHERE hospital_id = ?', [HOSP_ID]),
      patients: await safeAll('SELECT * FROM patients WHERE hospital_id = ?', [HOSP_ID]),
      family_members: await safeAll('SELECT * FROM family_members WHERE hospital_id = ?', [HOSP_ID]),
      appointments: await safeAll('SELECT * FROM appointments WHERE hospital_id = ?', [HOSP_ID]),
      followups: await safeAll('SELECT * FROM followups WHERE hospital_id = ?', [HOSP_ID]),
      prescriptions: await safeAll('SELECT * FROM prescriptions WHERE hospital_id = ?', [HOSP_ID]),
      pharmacy_items: await safeAll('SELECT * FROM pharmacy_items WHERE hospital_id = ?', [HOSP_ID]),
      pharmacy_sales: await safeAll('SELECT * FROM pharmacy_sales WHERE hospital_id = ?', [HOSP_ID]),
      ipd_discharges: await safeAll('SELECT * FROM ipd_discharges WHERE hospital_id = ?', [HOSP_ID]),
      emergency_cases: await safeAll('SELECT * FROM emergency_cases WHERE hospital_id = ?', [HOSP_ID]),
      bills: await safeAll('SELECT * FROM bills WHERE hospital_id = ?', [HOSP_ID]),
      payments: await safeAll('SELECT * FROM payments WHERE hospital_id = ?', [HOSP_ID]),
      expenses: await safeAll('SELECT * FROM expenses WHERE hospital_id = ?', [HOSP_ID]),
      staff: await safeAll('SELECT * FROM staff WHERE hospital_id = ?', [HOSP_ID]),
      lab_orders: await safeAll('SELECT * FROM lab_orders WHERE hospital_id = ?', [HOSP_ID]),
      radiology_orders: await safeAll('SELECT * FROM radiology_orders WHERE hospital_id = ?', [HOSP_ID]),
      faqs: await safeAll('SELECT * FROM faqs WHERE hospital_id = ?', [HOSP_ID]),
      suggested_faqs: await safeAll('SELECT * FROM suggested_faqs WHERE hospital_id = ?', [HOSP_ID]),
      consent_logs: await safeAll('SELECT * FROM consent_logs WHERE hospital_id = ?', [HOSP_ID]),
      feedback_logs: await safeAll('SELECT * FROM feedback_logs WHERE hospital_id = ?', [HOSP_ID]),
      reports_delivery: await safeAll('SELECT * FROM reports_delivery WHERE hospital_id = ?', [HOSP_ID]),
      human_handoffs: await safeAll('SELECT * FROM human_handoffs WHERE hospital_id = ?', [HOSP_ID]),
      messages: await safeAll('SELECT * FROM messages WHERE hospital_id = ? ORDER BY created_at DESC LIMIT 2000', [HOSP_ID]),
      campaigns: await safeAll('SELECT * FROM campaigns WHERE hospital_id = ?', [HOSP_ID]),
      campaign_recipients: await safeAll('SELECT * FROM campaign_recipients WHERE hospital_id = ?', [HOSP_ID]),
      conversations: await safeAll('SELECT * FROM conversations WHERE hospital_id = ?', [HOSP_ID]),
      wa_outbound_queue: await safeAll("SELECT * FROM wa_outbound_queue WHERE hospital_id = ? AND status = 'pending'", [HOSP_ID]),
      whatsapp_auth: await safeAll('SELECT key, value, updated_at FROM whatsapp_auth')
    };

    // Atomic file write so partial writes never corrupt persistent JSON
    const dir = path.dirname(BACKUP_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmpFile = `${BACKUP_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(snapshot, null, 2), 'utf8');
    fs.renameSync(tmpFile, BACKUP_FILE);

    // Sync full snapshot (including WhatsApp session auth & all user records) to Postgres / Apps Script Cloud
    await CloudSync.saveCloudSnapshot(snapshot, options);

    console.log(
      `💾 [PersistentBackup] Saved ${snapshot.patients.length} patients, ${snapshot.appointments.length} appts, ${snapshot.doctors.length} doctors, ${snapshot.whatsapp_auth.length} WA auth keys.`
    );
  } catch (err) {
    console.warn('[PersistentBackup] Error saving backup:', err.message);
  }
}

async function savePersistentBackup(options = {}) {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }

  if (activeSavePromise) {
    queuedSaveOptions = { ...(queuedSaveOptions || {}), ...options };
    await activeSavePromise;
    if (queuedSaveOptions) {
      const nextOpts = queuedSaveOptions;
      queuedSaveOptions = null;
      return savePersistentBackup(nextOpts);
    }
    return;
  }

  activeSavePromise = executeSavePersistentBackup(options).finally(() => {
    activeSavePromise = null;
  });

  await activeSavePromise;
  if (queuedSaveOptions) {
    const nextOpts = queuedSaveOptions;
    queuedSaveOptions = null;
    return savePersistentBackup(nextOpts);
  }
}

async function restorePersistentBackup() {
  setSuspendWriteHook(true);
  try {
    let localData = null;
    if (fs.existsSync(BACKUP_FILE)) {
      try {
        localData = JSON.parse(fs.readFileSync(BACKUP_FILE, 'utf8'));
      } catch (e) {
        console.warn('[PersistentBackup] Error reading local backup JSON:', e.message);
      }
    }

    const cloudData = await CloudSync.loadCloudSnapshot(HOSP_ID);

    let backupData = localData || DEFAULT_INITIAL_DATA;
    if (cloudData) {
      const localTs = localData?.last_updated ? new Date(localData.last_updated).getTime() : 0;
      const cloudTs = cloudData?.last_updated ? new Date(cloudData.last_updated).getTime() : 0;
      const localHasOps =
        (localData?.patients?.length || 0) +
        (localData?.appointments?.length || 0) +
        (localData?.whatsapp_auth?.length || 0) > 0;
      const cloudHasOps =
        (cloudData?.patients?.length || 0) +
        (cloudData?.appointments?.length || 0) +
        (cloudData?.whatsapp_auth?.length || 0) > 0;
      const localExplicitReset = Boolean(localData?.manual_reset_at && localTs > cloudTs);

      if (!localData || cloudTs >= localTs || (!localHasOps && cloudHasOps && !localExplicitReset)) {
        backupData = cloudData;
        console.log('☁️ [PersistentBackup] Using external Cloud snapshot as authoritative state.');
      }
    }

    if (!fs.existsSync(BACKUP_FILE)) {
      const dir = path.dirname(BACKUP_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(BACKUP_FILE, JSON.stringify(backupData, null, 2), 'utf8');
    }

    // Restore Hospital Settings (update settings/profile cleanly without clobbering existing if empty)
    if (Array.isArray(backupData.hospitals)) {
      for (const h of backupData.hospitals) {
        if (!h.id) continue;
        const existingH = await safeAll('SELECT id FROM hospitals WHERE id = ?', [h.id]);
        if (existingH.length === 0) {
          await upsertGenericRows('hospitals', [h]);
        } else if (h.settings) {
          await run('UPDATE hospitals SET settings = ? WHERE id = ?', [
            typeof h.settings === 'string' ? h.settings : JSON.stringify(h.settings),
            h.id
          ]).catch(() => {});
        }
      }
    }

    // Restore WhatsApp Auth first so linked session survives deploys & restarts without re-scanning QR!
    if (Array.isArray(backupData.whatsapp_auth) && backupData.whatsapp_auth.length > 0) {
      for (const row of backupData.whatsapp_auth) {
        if (!row.key || !row.value) continue;
        await run(
          `INSERT OR IGNORE INTO whatsapp_auth (key, value, updated_at) VALUES (?, ?, COALESCE(?, CURRENT_TIMESTAMP))`,
          [row.key, row.value, row.updated_at || null]
        ).catch(() => {});
      }
      console.log(`🔐 [PersistentBackup] Restored ${backupData.whatsapp_auth.length} WhatsApp auth keys.`);
    }

    const orderedTables = [
      'users',
      'departments',
      'doctors',
      'wards',
      'beds',
      'patients',
      'family_members',
      'appointments',
      'followups',
      'prescriptions',
      'pharmacy_items',
      'pharmacy_sales',
      'bed_allocations',
      'ipd_discharges',
      'emergency_cases',
      'bills',
      'payments',
      'expenses',
      'staff',
      'lab_orders',
      'radiology_orders',
      'faqs',
      'suggested_faqs',
      'consent_logs',
      'feedback_logs',
      'reports_delivery',
      'human_handoffs',
      'messages',
      'campaigns',
      'campaign_recipients',
      'conversations',
      'wa_outbound_queue'
    ];

    for (const tbl of orderedTables) {
      if (Array.isArray(backupData[tbl]) && backupData[tbl].length > 0) {
        await upsertGenericRows(tbl, backupData[tbl]);
      }
    }

    // Legacy v1 compatibility for doctors_expertise field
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

    syncMemoryCache();
    return backupData;
  } catch (err) {
    console.error('❌ [PersistentBackup] Restore error:', err.message);
    return null;
  } finally {
    setSuspendWriteHook(false);
  }
}

module.exports = {
  savePersistentBackup,
  scheduleSavePersistentBackup,
  restorePersistentBackup,
  BACKUP_FILE
};
