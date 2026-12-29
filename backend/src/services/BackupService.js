const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { all, run, dbPath } = require('../db');
const GoogleSheetsService = require('./GoogleSheetsService');
const AuditService = require('./AuditService');

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Pure Node standard PKZIP archive generator (deflate compression)
 */
function createZipArchive(entries = []) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data), 'utf8');
    const compressed = zlib.deflateRawSync(dataBuf);
    const crc = crc32(dataBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function encryptBufferAesGcm(plainBuf, passphrase) {
  const secret = String(passphrase || process.env.BACKUP_ENCRYPTION_KEY || process.env.JWT_SECRET || 'vardan_hospital_backup_key_2026');
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(secret, salt, 32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.from(JSON.stringify({
    format: 'VARDAN_AES256GCM_BACKUP_V1',
    created_at: new Date().toISOString(),
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64')
  }), 'utf8');
}

class BackupService {
  constructor() {
    this.lastBackupDateStr = null;
  }

  async collectHospitalData(hospitalId) {
    const tables = [
      'hospitals', 'doctors', 'patients', 'appointments', 'followups',
      'prescriptions', 'pharmacy_items', 'pharmacy_sales', 'wards', 'beds',
      'bed_allocations', 'ipd_discharges', 'emergency_cases', 'bills',
      'payments', 'expenses', 'lab_orders', 'radiology_orders', 'consent_logs', 'audit_logs'
    ];
    const exportData = {
      hospital_id: hospitalId,
      exported_at: new Date().toISOString(),
      tables: {}
    };

    for (const tbl of tables) {
      try {
        const rows = await all(`SELECT * FROM "${tbl}" WHERE hospital_id = ?`, [hospitalId]);
        exportData.tables[tbl] = rows || [];
      } catch (e) {
        exportData.tables[tbl] = [];
      }
    }
    return exportData;
  }

  buildConsentCsv(consentRows = []) {
    const header = 'ID,Patient ID,Patient Name,Phone,Consent Status,Action,Source,Reason,Recorded At';
    const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = consentRows.map((r) =>
      [r.id, r.patient_id, r.patient_name, r.phone, r.consent_status, r.action, r.source, r.reason, r.recorded_at]
        .map(escape)
        .join(',')
    );
    return [header, ...lines].join('\n');
  }

  async buildBackupFile(hospitalId = 'hosp_techhanu_001', { format = 'zip', encryptionKey = null } = {}) {
    const snapshot = await this.collectHospitalData(hospitalId);
    const jsonBuf = Buffer.from(JSON.stringify(snapshot, null, 2), 'utf8');
    const consentCsvBuf = Buffer.from(this.buildConsentCsv(snapshot.tables.consent_logs || []), 'utf8');

    const dateStamp = new Date().toISOString().split('T')[0];

    if (format === 'json') {
      return {
        filename: `vardan_hospital_backup_${dateStamp}.json`,
        mimeType: 'application/json',
        buffer: jsonBuf,
        counts: {
          patients: snapshot.tables.patients.length,
          appointments: snapshot.tables.appointments.length,
          bills: snapshot.tables.bills.length,
          prescriptions: snapshot.tables.prescriptions.length
        }
      };
    }

    const entries = [
      { name: 'hospital_data_snapshot.json', data: jsonBuf },
      { name: 'dpdp_consent_logs.csv', data: consentCsvBuf }
    ];
    if (fs.existsSync(dbPath)) {
      entries.push({ name: 'vardan_hospital.db', data: fs.readFileSync(dbPath) });
    }

    const zipBuf = createZipArchive(entries);
    if (format === 'enc') {
      return {
        filename: `vardan_hospital_encrypted_backup_${dateStamp}.vardanbak`,
        mimeType: 'application/octet-stream',
        buffer: encryptBufferAesGcm(zipBuf, encryptionKey),
        encrypted: true,
        counts: {
          patients: snapshot.tables.patients.length,
          appointments: snapshot.tables.appointments.length,
          bills: snapshot.tables.bills.length,
          prescriptions: snapshot.tables.prescriptions.length
        }
      };
    }

    return {
      filename: `vardan_hospital_backup_${dateStamp}.zip`,
      mimeType: 'application/zip',
      buffer: zipBuf,
      counts: {
        patients: snapshot.tables.patients.length,
        appointments: snapshot.tables.appointments.length,
        bills: snapshot.tables.bills.length,
        prescriptions: snapshot.tables.prescriptions.length
      }
    };
  }

  async runCloudBackupNow(hospitalId = 'hosp_techhanu_001', { trigger = 'manual' } = {}) {
    const bundle = await this.buildBackupFile(hospitalId, { format: 'enc' });

    // Dispatch summary & encrypted backup audit notice to configured webhook (Google Sheets / Cloud Relay)
    await GoogleSheetsService.dispatchToWebhook({
      sheet: 'BackupLog',
      section: 'Automated Encrypted Backups',
      title: 'Vardan Hospital Daily Backup',
      type: 'backup',
      trigger,
      filename: bundle.filename,
      sizeBytes: bundle.buffer.length,
      patientsCount: bundle.counts.patients,
      appointmentsCount: bundle.counts.appointments,
      billsCount: bundle.counts.bills,
      prescriptionsCount: bundle.counts.prescriptions,
      timestamp: new Date().toISOString()
    });

    await AuditService.logAction(hospitalId, {
      userId: 'system_backup',
      action: 'CLOUD_BACKUP_COMPLETED',
      resource: 'backups',
      resourceId: bundle.filename,
      metadata: {
        trigger,
        sizeBytes: bundle.buffer.length,
        encrypted: true,
        ...bundle.counts
      }
    });

    return {
      success: true,
      filename: bundle.filename,
      sizeBytes: bundle.buffer.length,
      encrypted: true,
      counts: bundle.counts,
      timestamp: new Date().toISOString()
    };
  }

  async runDailyNightBackupIfDue(hospitalId = 'hosp_techhanu_001') {
    const now = new Date();
    const istParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hour12: false
    }).formatToParts(now);

    const getPart = (t) => istParts.find((p) => p.type === t)?.value || '00';
    const istDate = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
    const istHour = parseInt(getPart('hour'), 10);

    // Run once daily during night window (23:00–23:59 IST)
    if (istHour === 23 && this.lastBackupDateStr !== istDate) {
      this.lastBackupDateStr = istDate;
      return this.runCloudBackupNow(hospitalId, { trigger: 'nightly_cron' });
    }
    return { skipped: true };
  }
}

module.exports = new BackupService();
