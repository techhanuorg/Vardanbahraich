const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
dotenv.config();

const dbPath = process.env.SQLITE_DB_PATH
  ? (path.isAbsolute(process.env.SQLITE_DB_PATH)
      ? process.env.SQLITE_DB_PATH
      : path.resolve(__dirname, '../../../', process.env.SQLITE_DB_PATH))
  : path.resolve(__dirname, '../../../database/vardan_hospital.db');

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
 * Synchronize SQLite records into mockDb
 */
function syncMemoryCache() {
  const tableNames = [
    'hospitals', 'users', 'departments', 'doctors', 'patients', 'appointments',
    'wards', 'beds', 'bed_allocations', 'emergency_cases', 'bills', 'payments',
    'lab_tests', 'lab_orders', 'radiology_orders', 'expenses', 'staff', 'faqs',
    'followups', 'human_handoffs', 'messages', 'audit_logs'
  ];

  tableNames.forEach((tableName) => {
    sqliteDb.all(`SELECT * FROM ${tableName}`, [], (err, rows) => {
      if (err) {
        // Table might not exist yet or failed
        return;
      }
      if (!rows) rows = [];

      // Special field hydration for doctors, hospitals, etc.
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
      } else {
        mockDb[tableName] = rows;
      }
    });
  });
}

// Initial sync on startup
syncMemoryCache();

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

/**
 * Execute INSERT/UPDATE/DELETE statement
 */
function run(sql, params = []) {
  return withTimeout(new Promise((resolve, reject) => {
    const normalizedSql = sql.replace(/\$\d+/g, '?');
    sqliteDb.run(normalizedSql, params, function (err) {
      if (err) return reject(err);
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
  safeJsonParse
};
