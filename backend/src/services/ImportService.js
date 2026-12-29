const xlsx = require('xlsx');
const { mockDb } = require('../db');
const { normalizePhoneNumber } = require('../utils/phoneNormalizer');
const PatientService = require('./PatientService');

/**
 * Strip UTF-8 BOM from string
 */
function stripBOM(content) {
  if (typeof content === 'string' && content.charCodeAt(0) === 0xFEFF) {
    return content.slice(1);
  }
  return content;
}

/**
 * Automatically detect CSV delimiter (comma, semicolon, tab)
 */
function detectDelimiter(text) {
  const sample = text.split(/\r?\n/)[0] || '';
  const commas = (sample.match(/,/g) || []).length;
  const semicolons = (sample.match(/;/g) || []).length;
  const tabs = (sample.match(/\t/g) || []).length;

  if (semicolons > commas && semicolons > tabs) return ';';
  if (tabs > commas && tabs > semicolons) return '\t';
  return ',';
}

/**
 * Header Normalization Dictionary
 */
function normalizeHeaderKey(key) {
  if (!key) return '';
  let k = String(key).replace(/^\uFEFF/, '').trim();
  const cleaned = k.toLowerCase().replace(/[^a-z0-9]/g, '');

  if (['name', 'patientname', 'fullname', 'patient', 'fn', 'formattedname'].includes(cleaned)) return 'name';
  if (['phone', 'mobile', 'mobilenumber', 'phonenumber', 'whatsappnumber', 'contact', 'tel', 'cell'].includes(cleaned)) return 'phone';
  if (['age', 'umar', 'patientage', 'years'].includes(cleaned)) return 'age';
  if (['gender', 'sex'].includes(cleaned)) return 'gender';
  if (['dob', 'dateofbirth', 'birthdate'].includes(cleaned)) return 'date_of_birth';
  if (['address', 'pata', 'location', 'city', 'fulladdress', 'adr'].includes(cleaned)) return 'address';
  if (['doctor', 'doctorname', 'assigneddoctor'].includes(cleaned)) return 'doctor';
  if (['department', 'dept'].includes(cleaned)) return 'department';
  if (['appointmentdate', 'aptdate'].includes(cleaned)) return 'appointment_date';
  if (['appointmenttime', 'apttime'].includes(cleaned)) return 'appointment_time';
  if (['patientid', 'patientcode', 'patid'].includes(cleaned)) return 'patient_code';

  return k;
}

/**
 * Parse vCard (.vcf / .vcard) text format
 */
function parseVCardText(vcardText) {
  const text = stripBOM(vcardText);
  const blocks = text.split(/BEGIN:VCARD/i).filter(b => b.trim().length > 0);
  const rows = [];

  for (const block of blocks) {
    let name = '';
    let phone = '';
    let age = null;
    let gender = 'unknown';
    let address = '';

    const lines = block.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();

      // Extract Formatted Name (FN) or Name (N)
      if (/^FN[;: ]/i.test(trimmed) || /^FN:/i.test(trimmed)) {
        name = trimmed.replace(/^FN[;: ]+|^FN:/i, '').replace(/;/g, ' ').trim();
      } else if (!name && (/^N[;: ]/i.test(trimmed) || /^N:/i.test(trimmed))) {
        const parts = trimmed.replace(/^N[;: ]+|^N:/i, '').split(';').filter(Boolean);
        name = parts.reverse().join(' ').trim();
      }

      // Extract Telephone Number (TEL)
      if (/^TEL[;: ]/i.test(trimmed) || /^TEL:/i.test(trimmed)) {
        const phoneVal = trimmed.replace(/^TEL.*?:/i, '').replace(/[^\d\+]/g, '').trim();
        if (phoneVal && !phone) {
          phone = phoneVal;
        }
      }

      // Extract Address (ADR)
      if (/^ADR[;: ]/i.test(trimmed) || /^ADR:/i.test(trimmed)) {
        address = trimmed.replace(/^ADR.*?:/i, '').replace(/;/g, ' ').trim();
      }

      // Extract Note for Age/Gender
      if (/^NOTE[;: ]/i.test(trimmed) || /^NOTE:/i.test(trimmed)) {
        const noteVal = trimmed.replace(/^NOTE.*?:/i, '');
        const ageM = noteVal.match(/(?:age|umar|saal)\s*[:=]?\s*(\d{1,3})/i);
        if (ageM) age = parseInt(ageM[1], 10);
        if (/female|mahila/i.test(noteVal)) gender = 'female';
        else if (/male|purush/i.test(noteVal)) gender = 'male';
      }
    }

    if (name || phone) {
      rows.push({
        Name: name || 'vCard Contact',
        Phone: phone,
        Age: age,
        Gender: gender,
        Address: address
      });
    }
  }

  return rows;
}

class ImportService {
  /**
   * Parse CSV / XLSX / XLS / VCF Buffer or Raw Text into normalized objects
   */
  parseFileData(fileBufferOrText, filename = 'import.csv') {
    const ext = filename.toLowerCase().substring(filename.lastIndexOf('.'));
    let rawRows = [];

    if (ext === '.vcf' || ext === '.vcard') {
      const vcardStr = typeof fileBufferOrText === 'string' ? fileBufferOrText : fileBufferOrText.toString('utf-8');
      rawRows = parseVCardText(vcardStr);
    } else if (ext === '.xlsx' || ext === '.xls') {
      const workbook = xlsx.read(fileBufferOrText, { type: Buffer.isBuffer(fileBufferOrText) ? 'buffer' : 'base64' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      rawRows = xlsx.utils.sheet_to_json(worksheet, { defval: '' });
    } else {
      // CSV or plain text handling
      let text = typeof fileBufferOrText === 'string' ? fileBufferOrText : fileBufferOrText.toString('utf-8');
      text = stripBOM(text);

      if (text.includes('BEGIN:VCARD')) {
        return parseVCardText(text);
      }

      const delimiter = detectDelimiter(text);
      const lines = text.split(/\r?\n/).filter(line => line.trim().length > 0);

      if (lines.length > 0) {
        const headers = lines[0].split(delimiter).map(h => h.trim().replace(/^["']|["']$/g, ''));
        
        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i].split(delimiter).map(c => c.trim().replace(/^["']|["']$/g, ''));
          const rowObj = {};
          headers.forEach((h, idx) => {
            rowObj[h] = cols[idx] !== undefined ? cols[idx] : '';
          });
          rawRows.push(rowObj);
        }
      }
    }

    return rawRows;
  }

  /**
   * Process raw CSV/XLSX/VCF text/JSON data, normalize rows, detect duplicates & invalid phone numbers
   */
  async processAndPreview(hospitalId, filename, rawInput, sourceType = 'csv') {
    let rawRows = [];
    if (Array.isArray(rawInput)) {
      rawRows = rawInput;
    } else if (typeof rawInput === 'string' || Buffer.isBuffer(rawInput)) {
      rawRows = this.parseFileData(rawInput, filename);
    }

    const importId = 'imp_' + Date.now();
    let validCount = 0;
    let invalidCount = 0;
    let duplicateCount = 0;

    const { all, run, syncMemoryCache } = require('../db');
    let dbPatients = [];
    try {
      dbPatients = await all('SELECT * FROM patients WHERE hospital_id = ?', [hospitalId]);
    } catch (e) {}
    const allKnownPatients = dbPatients.length > 0 ? dbPatients : mockDb.patients.filter(p => p.hospital_id === hospitalId);

    const processedRows = rawRows.map((row, idx) => {
      // Normalize row keys using header dictionary
      const normalizedRow = {};
      Object.keys(row).forEach(key => {
        const normKey = normalizeHeaderKey(key);
        normalizedRow[normKey] = row[key];
      });

      const name = (normalizedRow.name || 'vCard Patient').trim();
      const rawPhone = (normalizedRow.phone || '').trim();
      const ageRaw = normalizedRow.age;
      const gender = (normalizedRow.gender || 'unknown').toLowerCase().trim();
      const address = (normalizedRow.address || '').trim();
      const doctor = (normalizedRow.doctor || '').trim();
      const department = (normalizedRow.department || '').trim();

      const phoneNorm = normalizePhoneNumber(rawPhone);

      let rowStatus = 'valid';
      let errorDetails = '';

      if (!phoneNorm.valid) {
        rowStatus = 'invalid';
        errorDetails = 'Invalid Indian phone number format';
        invalidCount++;
      } else {
        const existingPatient =
          allKnownPatients.find(p => p.phone === phoneNorm.normalized || p.phone === '+' + phoneNorm.normalized) ||
          mockDb.patients.find(p => p.hospital_id === hospitalId && (p.phone === phoneNorm.normalized || p.phone === '+' + phoneNorm.normalized));
        if (existingPatient) {
          rowStatus = 'duplicate';
          errorDetails = `Patient phone already registered (${existingPatient.name})`;
          duplicateCount++;
        } else {
          validCount++;
        }
      }

      return {
        id: 'impr_' + Date.now() + '_' + idx,
        import_id: importId,
        row_number: idx + 1,
        raw_data: row,
        normalized_data: {
          name,
          phone: phoneNorm.normalized || rawPhone,
          formattedPhone: phoneNorm.formatted || rawPhone,
          age: ageRaw ? parseInt(ageRaw, 10) : null,
          gender: gender || 'unknown',
          address,
          doctor,
          department
        },
        status: rowStatus,
        error_details: errorDetails
      };
    });

    const newImport = {
      id: importId,
      hospital_id: hospitalId,
      filename,
      source_type: sourceType,
      total_rows: rawRows.length,
      valid_rows: validCount,
      invalid_rows: invalidCount,
      duplicate_rows: duplicateCount,
      imported_rows: 0,
      status: 'pending',
      rows: processedRows,
      created_at: new Date()
    };

    mockDb.imports.unshift(newImport);

    return {
      importId,
      summary: {
        totalRows: rawRows.length,
        validRows: validCount,
        invalidRows: invalidCount,
        duplicateRows: duplicateCount
      },
      previewRows: processedRows.slice(0, 50)
    };
  }

  /**
   * Confirm and execute import of valid records
   */
  async confirmImport(hospitalId, importId, { mergeDuplicates = true } = {}) {
    const importRecord = mockDb.imports.find(i => i.hospital_id === hospitalId && i.id === importId);
    if (!importRecord) return { success: false, message: 'Import job not found' };

    let importedCount = 0;
    let mergedCount = 0;

    for (const row of importRecord.rows) {
      if (row.status === 'valid') {
        await PatientService.createPatient(hospitalId, {
          name: row.normalized_data.name,
          phone: row.normalized_data.phone,
          age: row.normalized_data.age,
          gender: row.normalized_data.gender,
          address: row.normalized_data.address,
          source: importRecord.source_type + '_import'
        });
        row.status = 'imported';
        importedCount++;
      } else if (row.status === 'duplicate' && mergeDuplicates) {
        let existingPatient = mockDb.patients.find(p => p.hospital_id === hospitalId && p.phone === row.normalized_data.phone);
        if (!existingPatient) {
          existingPatient = await PatientService.findByPhone(hospitalId, row.normalized_data.phone);
          if (existingPatient) mockDb.patients.unshift(existingPatient);
        }
        if (existingPatient) {
          if (!existingPatient.name || existingPatient.name === 'Unknown Patient' || existingPatient.name === 'vCard Contact') {
            if (row.normalized_data.name) existingPatient.name = row.normalized_data.name;
          }
          if (!existingPatient.age && row.normalized_data.age) {
            existingPatient.age = row.normalized_data.age;
          }
          if ((!existingPatient.gender || existingPatient.gender === 'unknown') && row.normalized_data.gender) {
            existingPatient.gender = row.normalized_data.gender;
          }
          if (!existingPatient.address && row.normalized_data.address) {
            existingPatient.address = row.normalized_data.address;
          }
          existingPatient.updated_at = new Date();
          try {
            const { run, syncMemoryCache } = require('../db');
            await run(
              `UPDATE patients SET name = ?, age = ?, gender = ?, address = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND hospital_id = ?`,
              [existingPatient.name, existingPatient.age, existingPatient.gender, existingPatient.address, existingPatient.id, hospitalId]
            );
            syncMemoryCache('patients');
          } catch (e) {}
          row.status = 'merged';
          mergedCount++;
        }
      }
    }

    importRecord.status = 'completed';
    importRecord.imported_rows = importedCount + mergedCount;

    return {
      success: true,
      importId,
      importedCount,
      mergedCount,
      totalRows: importRecord.total_rows
    };
  }
}

module.exports = new ImportService();
