const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
dotenv.config();

const persistentDataDir = process.env.PERSISTENT_DATA_DIR
  ? path.resolve(process.env.PERSISTENT_DATA_DIR)
  : null;

const dbPath = process.env.SQLITE_DB_PATH
  ? (path.isAbsolute(process.env.SQLITE_DB_PATH)
      ? process.env.SQLITE_DB_PATH
      : path.resolve(__dirname, '../../../', process.env.SQLITE_DB_PATH))
  : persistentDataDir
  ? path.join(persistentDataDir, 'vardan_hospital.db')
  : path.resolve(__dirname, '../../../database/vardan_hospital.db');

const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  try {
    fs.mkdirSync(dbDir, { recursive: true });
    console.log(`[Database] Created missing database directory at: ${dbDir}`);
  } catch (e) {
    console.error(`[Database] Failed to create database directory: ${e.message}`);
  }
}

console.log(`[Database] Connecting to SQLite at: ${dbPath}`);

const sqliteDb = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('❌ Failed to open SQLite database:', err.message);
  } else {
    console.log('✅ SQLite persistent database connected successfully.');
  }
});

// Configure SQLite for high performance and integrity
sqliteDb.run('PRAGMA foreign_keys = ON;');
sqliteDb.run('PRAGMA journal_mode = WAL;');
sqliteDb.run('PRAGMA synchronous = NORMAL;');
sqliteDb.run('PRAGMA cache_size = -16000;');
sqliteDb.run('PRAGMA temp_store = MEMORY;');
sqliteDb.run('PRAGMA mmap_size = 67108864;');
sqliteDb.run('PRAGMA busy_timeout = 5000;');

// In-Memory Data Store (Synchronized with SQLite)
const mockDb = {
  hospitals: [],
  users: [],
  departments: [],
  doctors: [],
  patients: [],
  appointments: [],
  wards: [],
  beds: [],
  bed_allocations: [],
  emergency_cases: [],
  bills: [],
  payments: [],
  lab_tests: [],
  lab_orders: [],
  radiology_orders: [],
  expenses: [],
  staff: [],
  faqs: [],
  suggested_faqs: [],
  followups: [],
  prescriptions: [],
  pharmacy_items: [],
  pharmacy_sales: [],
  ipd_discharges: [],
  consent_logs: [],
  push_subscriptions: [],
  family_members: [],
  feedback_logs: [],
  reports_delivery: [],
  message_templates: [],
  messages: [],
  campaigns: [],
  campaign_recipients: [],
  wa_daily_usage: [],
  wa_outbound_queue: [],
  whatsapp_auth: [],
  imports: [],
  google_connections: [],
  whatsapp_sessions: [],
  human_handoffs: [],
  conversations: [],
  audit_logs: [],
  webhook_events: new Set()
};


/**
 * Safely parse JSON strings into objects/arrays
 */
function safeJsonParse(val, fallback) {
  if (!val) return fallback;
  if (typeof val !== 'string') return val;
  try {
    return JSON.parse(val);
  } catch (e) {
    return fallback;
  }
}

/**
 * Targeted asynchronous synchronization of a single SQLite table into mockDb
 */
function syncTable(tableName) {
  setImmediate(() => {
    sqliteDb.all(`SELECT * FROM ${tableName}`, [], (err, rows) => {
      if (err || !rows) return;

      if (tableName === 'doctors') {
        mockDb.doctors = rows.map((doc) => ({
          ...doc,
          languages: safeJsonParse(doc.languages, ['Hindi', 'English']),
          available_days: safeJsonParse(doc.available_days, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']),
          available_hours: safeJsonParse(doc.available_hours, { start: '09:00', end: '20:00', slot_duration_mins: 20 })
        }));
      } else if (tableName === 'hospitals') {
        mockDb.hospitals = rows.map((hosp) => ({
          ...hosp,
          settings: safeJsonParse(hosp.settings, { auto_reminder_hours: [24, 2], language_default: 'hi' })
        }));
      } else if (tableName === 'bills') {
        mockDb.bills = rows.map((b) => ({
          ...b,
          items: safeJsonParse(b.items_json, [])
        }));
      } else if (tableName === 'audit_logs') {
        mockDb.audit_logs = rows.map((a) => ({
          ...a,
          metadata: safeJsonParse(a.metadata || a.details, {}),
          timestamp: a.timestamp || a.created_at
        }));
      } else {
        mockDb[tableName] = rows;
      }
    });
  });
}

const ALL_SYNC_TABLES = [
  'hospitals', 'users', 'departments', 'doctors', 'patients', 'appointments',
  'wards', 'beds', 'bed_allocations', 'emergency_cases', 'bills', 'payments',
  'lab_tests', 'lab_orders', 'radiology_orders', 'expenses', 'staff', 'faqs',
  'suggested_faqs', 'followups', 'prescriptions', 'pharmacy_items', 'pharmacy_sales',
  'ipd_discharges', 'consent_logs', 'push_subscriptions', 'family_members', 'feedback_logs', 'reports_delivery', 'human_handoffs', 'messages',
  'campaigns', 'campaign_recipients', 'wa_daily_usage', 'wa_outbound_queue', 'conversations', 'audit_logs'
];

let fullSyncTimer = null;
/**
 * Synchronize SQLite records into mockDb (targeted or debounced)
 */
function syncMemoryCache(specificTable = null) {
  if (specificTable) {
    return syncTable(specificTable);
  }

  if (fullSyncTimer) return;
  fullSyncTimer = setTimeout(() => {
    fullSyncTimer = null;
    ALL_SYNC_TABLES.forEach((tbl) => syncTable(tbl));
  }, 300);
}

// Initial full sync on startup
ALL_SYNC_TABLES.forEach((tbl) => syncTable(tbl));


/**
 * Helper to ensure database operations never hang indefinitely
 */
function withTimeout(promise, ms = 4000) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Database operation timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

/**
 * Execute a query with support for both PostgreSQL ($1, $2) and SQLite (?) placeholders
 */
function query(sql, params = []) {
  return withTimeout(new Promise((resolve, reject) => {
    const normalizedSql = sql.replace(/\$\d+/g, '?');
    const trimmed = normalizedSql.trim().toUpperCase();
    const isReturning = /\bRETURNING\b/i.test(normalizedSql);

    if (trimmed.startsWith('SELECT') || trimmed.startsWith('PRAGMA') || isReturning) {
      sqliteDb.all(normalizedSql, params, (err, rows) => {
        if (err) return reject(err);
        resolve({ rows: rows || [], rowCount: (rows || []).length });
      });
    } else {
      sqliteDb.run(normalizedSql, params, function (err) {
        if (err) return reject(err);
        resolve({ rows: [], rowCount: this.changes, lastID: this.lastID });
      });
    }
  }));
}

/**
 * Fetch a single row
 */
function get(sql, params = []) {
  return withTimeout(new Promise((resolve, reject) => {
    const normalizedSql = sql.replace(/\$\d+/g, '?');
    sqliteDb.get(normalizedSql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  }));
}

/**
 * Fetch all matching rows
 */
function all(sql, params = []) {
  return withTimeout(new Promise((resolve, reject) => {
    const normalizedSql = sql.replace(/\$\d+/g, '?');
    sqliteDb.all(normalizedSql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows || []);
    });
  }));
}

let onWriteMutationHook = null;
let suspendWriteHook = false;

function registerWriteHook(fn) {
  onWriteMutationHook = typeof fn === 'function' ? fn : null;
}

function setSuspendWriteHook(flag) {
  suspendWriteHook = Boolean(flag);
}

function shouldTriggerPersist(sql) {
  if (suspendWriteHook || !onWriteMutationHook) return false;
  const s = String(sql || '').trim().toUpperCase();
  if (!/^(INSERT|UPDATE|DELETE|REPLACE)\b/.test(s)) return false;
  if (/\bINTO\s+audit_logs\b|\bINTO\s+wa_daily_usage\b/i.test(sql)) return false;
  return true;
}

/**
 * Execute INSERT/UPDATE/DELETE statement
 */
function run(sql, params = []) {
  return withTimeout(new Promise((resolve, reject) => {
    const normalizedSql = sql.replace(/\$\d+/g, '?');
    sqliteDb.run(normalizedSql, params, function (err) {
      if (err) return reject(err);
      if (shouldTriggerPersist(normalizedSql)) {
        try { onWriteMutationHook(); } catch (e) {}
      }
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  }));
}


/**
 * Atomic transaction wrapper
 */
async function transaction(callback) {
  await run('BEGIN TRANSACTION;');
  try {
    const result = await callback({ query, get, all, run });
    await run('COMMIT;');
    syncMemoryCache();
    return result;
  } catch (err) {
    try {
      await run('ROLLBACK;');
    } catch (rbErr) {}
    throw err;
  }
}

module.exports = {
  db: sqliteDb,
  sqliteDb,
  query,
  get,
  all,
  run,
  transaction,
  isPgConnected: () => true,
  isSqliteConnected: () => true,
  mockDb,
  syncMemoryCache,
  syncTable,
  safeJsonParse,
  registerWriteHook,
  setSuspendWriteHook,
  dbPath,
  persistentDataDir
};

