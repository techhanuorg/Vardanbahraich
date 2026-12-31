const { Pool } = require('pg');

let pool = null;
let pgAvailable = false;
let pgLastError = null;

function isEnabled() {
  if (!process.env.DATABASE_URL) return false;
  if (process.env.NODE_ENV === 'test' && process.env.FORCE_CLOUD_SYNC_TEST !== 'true') return false;
  return true;
}

function getPool() {
  if (!isEnabled()) return null;
  if (pool) return pool;

  const connStr = process.env.DATABASE_URL;
  const isLocal = /localhost|127\.0\.0\.1/i.test(connStr);
  pool = new Pool({
    connectionString: connStr,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 3,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 6000
  });
  pool.on('error', (err) => {
    pgLastError = err.message;
  });
  return pool;
}

async function ensureSnapshotTable(p) {
  await p.query(`
    CREATE TABLE IF NOT EXISTS vardan_cloud_snapshots (
      id TEXT PRIMARY KEY,
      snapshot_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
}

async function loadCloudSnapshot(hospitalId = 'hosp_techhanu_001') {
  const p = getPool();
  if (!p) return null;

  try {
    await ensureSnapshotTable(p);
    const res = await p.query(
      `SELECT snapshot_json, updated_at FROM vardan_cloud_snapshots WHERE id = $1 LIMIT 1`,
      [hospitalId]
    );
    pgAvailable = true;
    pgLastError = null;
    if (!res.rows || res.rows.length === 0) return null;
    return JSON.parse(res.rows[0].snapshot_json);
  } catch (err) {
    pgLastError = err.message;
    console.warn('[CloudPersistence] Load warning:', err.message);
    return null;
  }
}

async function saveCloudSnapshot(snapshot) {
  const p = getPool();
  if (!p || !snapshot) return false;

  try {
    await ensureSnapshotTable(p);
    const jsonStr = JSON.stringify(snapshot);
    const updatedAt = snapshot.last_updated || new Date().toISOString();
    await p.query(
      `INSERT INTO vardan_cloud_snapshots (id, snapshot_json, updated_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET snapshot_json = EXCLUDED.snapshot_json, updated_at = EXCLUDED.updated_at`,
      [snapshot.hospital_id || 'hosp_techhanu_001', jsonStr, updatedAt]
    );
    pgAvailable = true;
    pgLastError = null;
    return true;
  } catch (err) {
    pgLastError = err.message;
    console.warn('[CloudPersistence] Save warning:', err.message);
    return false;
  }
}

function getCloudStatus() {
  return {
    pgConfigured: Boolean(process.env.DATABASE_URL),
    pgConnected: pgAvailable,
    pgLastError,
    persistentDir: process.env.PERSISTENT_DATA_DIR || null
  };
}

module.exports = {
  isEnabled,
  loadCloudSnapshot,
  saveCloudSnapshot,
  getCloudStatus
};
