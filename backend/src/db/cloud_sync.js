const crypto = require('crypto');
const zlib = require('zlib');
const axios = require('axios');
const { Pool } = require('pg');

const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbw3xK055rUXYmX7Lzrt4PjQN6hcGTfMQIG_4NQJla569Ju-LGeEc0IZjR9XIXjqrKLI/exec';
const CHUNK_SIZE = 40000;
const APPS_SCRIPT_MIN_INTERVAL_MS = 5000;

let pool = null;
let pgAvailable = false;
let pgLastError = null;

let appsScriptAvailable = false;
let appsScriptLastError = null;
let appsScriptInitialLoadFailed = false;
let lastAppsScriptHash = null;
let lastAppsScriptPushAt = 0;
let appsScriptTrailingTimer = null;
let pendingAppsScriptSnapshot = null;

function isPgEnabled() {
  if (!process.env.DATABASE_URL) return false;
  if (process.env.NODE_ENV === 'test' && process.env.FORCE_CLOUD_SYNC_TEST !== 'true') return false;
  return true;
}

function getAppsScriptUrl() {
  return (
    process.env.APPS_SCRIPT_SNAPSHOT_URL ||
    process.env.GOOGLE_SCRIPT_WEBHOOK_URL ||
    DEFAULT_APPS_SCRIPT_URL
  );
}

function isAppsScriptEnabled() {
  if (process.env.DISABLE_APPS_SCRIPT_SYNC === 'true') return false;
  if (process.env.NODE_ENV === 'test' && process.env.FORCE_APPS_SCRIPT_SYNC_TEST !== 'true') {
    return false;
  }
  return Boolean(getAppsScriptUrl());
}

function isEnabled() {
  return isPgEnabled() || isAppsScriptEnabled();
}

function getSyncAuthToken() {
  const seed = process.env.SNAPSHOT_SYNC_TOKEN || 'vardan-cloud-snapshot-v1-AKfycbw3xK055';
  return crypto.createHash('sha256').update(seed).digest('hex');
}

function deriveKey(secret) {
  return crypto.createHash('sha256').update(String(secret)).digest();
}

function getCandidateKeys() {
  const secrets = [
    process.env.SNAPSHOT_ENCRYPTION_KEY,
    process.env.JWT_SECRET,
    'vardan_super_secure_jwt_secret_2026',
    'techhanu_super_secure_jwt_secret_2026'
  ].filter(Boolean);
  const seen = new Set();
  const keys = [];
  for (const s of secrets) {
    const str = String(s);
    if (!seen.has(str)) {
      seen.add(str);
      keys.push(deriveKey(str));
    }
  }
  return keys;
}

function packEncryptedSnapshot(snapshot) {
  const jsonBuf = Buffer.from(JSON.stringify(snapshot), 'utf8');
  const compressed = zlib.gzipSync(jsonBuf);
  const key = getCandidateKeys()[0];
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const tag = cipher.getAuthTag();
  const packed = `VGZ1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;

  const chunks = [];
  for (let i = 0; i < packed.length; i += CHUNK_SIZE) {
    chunks.push(packed.slice(i, i + CHUNK_SIZE));
  }
  return { packed, chunks };
}

function unpackEncryptedSnapshot(packed) {
  if (!packed || typeof packed !== 'string' || !packed.startsWith('VGZ1:')) {
    return null;
  }
  const parts = packed.split(':');
  if (parts.length !== 4) return null;
  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const ciphertext = Buffer.from(parts[3], 'base64');

  for (const key of getCandidateKeys()) {
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const compressed = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      const jsonBuf = zlib.gunzipSync(compressed);
      return JSON.parse(jsonBuf.toString('utf8'));
    } catch (e) {
      // Try next candidate key cleanly
    }
  }
  throw new Error('Unable to decrypt cloud snapshot payload');
}

function computeSnapshotContentHash(snapshot) {
  const comparable = { ...snapshot, last_updated: '' };
  return crypto.createHash('sha256').update(JSON.stringify(comparable)).digest('hex');
}

function getPool() {
  if (!isPgEnabled()) return null;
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

async function loadFromAppsScript(hospitalId = 'hosp_techhanu_001') {
  if (!isAppsScriptEnabled()) return null;
  const url = getAppsScriptUrl();
  try {
    const res = await axios.post(
      url,
      JSON.stringify({
        action: 'cloud_snapshot_load',
        authKey: getSyncAuthToken(),
        hospitalId
      }),
      {
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        maxRedirects: 5,
        timeout: 15000
      }
    );
    const data = res?.data;
    if (!data || typeof data !== 'object' || data.ok !== true) {
      if (data && typeof data === 'object' && data.error) {
        appsScriptLastError = String(data.error);
      } else {
        appsScriptLastError = 'Apps Script snapshot handler not deployed yet';
      }
      appsScriptInitialLoadFailed = true;
      return null;
    }

    appsScriptAvailable = true;
    appsScriptLastError = null;
    appsScriptInitialLoadFailed = false;
    const packed =
      typeof data.payload === 'string' && data.payload
        ? data.payload
        : Array.isArray(data.chunks)
        ? data.chunks.join('')
        : '';
    if (!packed) return null;

    const decoded = unpackEncryptedSnapshot(packed);
    if (decoded) {
      lastAppsScriptHash = computeSnapshotContentHash(decoded);
    }
    return decoded;
  } catch (err) {
    appsScriptLastError = err.message;
    appsScriptInitialLoadFailed = true;
    console.warn('[CloudPersistence AppsScript] Load warning:', err.message);
    return null;
  }
}

async function pushToAppsScript(snapshot) {
  const url = getAppsScriptUrl();
  const contentHash = computeSnapshotContentHash(snapshot);
  if (contentHash === lastAppsScriptHash && appsScriptAvailable) {
    return true;
  }

  const { chunks } = packEncryptedSnapshot(snapshot);
  const res = await axios.post(
    url,
    JSON.stringify({
      action: 'cloud_snapshot_save',
      authKey: getSyncAuthToken(),
      hospitalId: snapshot.hospital_id || 'hosp_techhanu_001',
      updatedAt: snapshot.last_updated || new Date().toISOString(),
      chunks
    }),
    {
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      maxRedirects: 5,
      timeout: 18000
    }
  );
  const data = res?.data;
  if (data && typeof data === 'object' && data.ok === true) {
    appsScriptAvailable = true;
    appsScriptLastError = null;
    lastAppsScriptHash = contentHash;
    lastAppsScriptPushAt = Date.now();
    return true;
  }

  appsScriptLastError =
    (data && typeof data === 'object' && data.error) ||
    'Apps Script snapshot endpoint did not confirm save';
  return false;
}

async function saveToAppsScript(snapshot, options = {}) {
  if (!isAppsScriptEnabled() || !snapshot) return false;
  if (options.fromBootstrap && appsScriptInitialLoadFailed) {
    console.warn('[CloudPersistence AppsScript] Skipping boot-time overwrite because initial cloud load failed.');
    return false;
  }
  const contentHash = computeSnapshotContentHash(snapshot);
  if (contentHash === lastAppsScriptHash && appsScriptAvailable) {
    return true;
  }

  const elapsed = Date.now() - lastAppsScriptPushAt;
  if (!options.immediate && elapsed < APPS_SCRIPT_MIN_INTERVAL_MS) {
    pendingAppsScriptSnapshot = snapshot;
    if (!appsScriptTrailingTimer) {
      const waitMs = Math.max(500, APPS_SCRIPT_MIN_INTERVAL_MS - elapsed + 250);
      appsScriptTrailingTimer = setTimeout(() => {
        appsScriptTrailingTimer = null;
        const latest = pendingAppsScriptSnapshot;
        pendingAppsScriptSnapshot = null;
        if (latest) {
          pushToAppsScript(latest).catch((err) => {
            appsScriptLastError = err.message;
          });
        }
      }, waitMs);
      if (typeof appsScriptTrailingTimer.unref === 'function') {
        appsScriptTrailingTimer.unref();
      }
    }
    return true;
  }

  if (appsScriptTrailingTimer) {
    clearTimeout(appsScriptTrailingTimer);
    appsScriptTrailingTimer = null;
  }
  pendingAppsScriptSnapshot = null;

  try {
    return await pushToAppsScript(snapshot);
  } catch (err) {
    appsScriptLastError = err.message;
    console.warn('[CloudPersistence AppsScript] Save warning:', err.message);
    return false;
  }
}

async function loadCloudSnapshot(hospitalId = 'hosp_techhanu_001') {
  const p = getPool();
  if (p) {
    try {
      await ensureSnapshotTable(p);
      const res = await p.query(
        `SELECT snapshot_json, updated_at FROM vardan_cloud_snapshots WHERE id = $1 LIMIT 1`,
        [hospitalId]
      );
      pgAvailable = true;
      pgLastError = null;
      if (res.rows && res.rows.length > 0) {
        return JSON.parse(res.rows[0].snapshot_json);
      }
    } catch (err) {
      pgLastError = err.message;
      console.warn('[CloudPersistence] Load warning:', err.message);
    }
  }

  return await loadFromAppsScript(hospitalId);
}

async function saveCloudSnapshot(snapshot, options = {}) {
  if (!snapshot) return false;
  let savedAny = false;

  const p = getPool();
  if (p) {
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
      savedAny = true;
    } catch (err) {
      pgLastError = err.message;
      console.warn('[CloudPersistence] Save warning:', err.message);
    }
  }

  if (isAppsScriptEnabled()) {
    const okApps = await saveToAppsScript(snapshot, options);
    if (okApps) savedAny = true;
  }

  return savedAny;
}

function getCloudStatus() {
  return {
    pgConfigured: Boolean(process.env.DATABASE_URL),
    pgConnected: pgAvailable,
    pgLastError,
    appsScriptConfigured: isAppsScriptEnabled(),
    appsScriptConnected: appsScriptAvailable,
    appsScriptLastError,
    persistentDir: process.env.PERSISTENT_DATA_DIR || null
  };
}

module.exports = {
  isEnabled,
  isPgEnabled,
  isAppsScriptEnabled,
  packEncryptedSnapshot,
  unpackEncryptedSnapshot,
  loadCloudSnapshot,
  saveCloudSnapshot,
  getCloudStatus
};
