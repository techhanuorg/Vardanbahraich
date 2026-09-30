const { mockDb } = require('../db');
const { normalizePhoneNumber } = require('../utils/phoneNormalizer');
const PatientService = require('./PatientService');

class ImportService {
  /**
   * Process raw CSV/XLSX text/JSON data, normalize rows, detect duplicates & invalid phone numbers
   */
  async processAndPreview(hospitalId, filename, rawRows, sourceType = 'csv') {
    const importId = 'imp_' + Date.now();
    let validCount = 0;
    let invalidCount = 0;
    let duplicateCount = 0;

    const processedRows = rawRows.map((row, idx) => {
      const name = row['Name'] || row['name'] || row['Full Name'] || row['Patient Name'] || 'Unknown';
      const rawPhone = row['Phone'] || row['phone'] || row['Mobile'] || row['Contact'] || '';
      const age = row['Age'] || row['age'] || null;
      const gender = (row['Gender'] || row['gender'] || 'unknown').toLowerCase();
      const address = row['Address'] || row['address'] || '';

      const phoneNorm = normalizePhoneNumber(rawPhone);

      let rowStatus = 'valid';
      let errorDetails = '';

      if (!phoneNorm.valid) {
        rowStatus = 'invalid';
        errorDetails = 'Invalid Indian phone number format';
        invalidCount++;
      } else {
        const isDup = mockDb.patients.some(p => p.hospital_id === hospitalId && p.phone === phoneNorm.normalized);
        if (isDup) {
          rowStatus = 'duplicate';
          errorDetails = 'Patient phone already exists in hospital records';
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
          phone: phoneNorm.normalized,
          formattedPhone: phoneNorm.formatted,
          age: age ? parseInt(age, 10) : null,
          gender,
          address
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
  async confirmImport(hospitalId, importId) {
    const importRecord = mockDb.imports.find(i => i.hospital_id === hospitalId && i.id === importId);
    if (!importRecord) return { success: false, message: 'Import job not found' };

    let importedCount = 0;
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
      }
    }

    importRecord.status = 'completed';
    importRecord.imported_rows = importedCount;

    return {
      success: true,
      importId,
      importedCount,
      totalRows: importRecord.total_rows
    };
  }
}

module.exports = new ImportService();
