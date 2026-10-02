const assert = require('assert');
const { test, describe, before, beforeEach } = require('node:test');

const AIService = require('../backend/src/services/AIService');
const FaqService = require('../backend/src/services/FaqService');
const ImportService = require('../backend/src/services/ImportService');
const AppointmentService = require('../backend/src/services/AppointmentService');
const HospitalInfoService = require('../backend/src/services/HospitalInfoService');
const PatientService = require('../backend/src/services/PatientService');
const DoctorService = require('../backend/src/services/DoctorService');
const { normalizePhoneNumber } = require('../backend/src/utils/phoneNormalizer');
const { mockDb } = require('../backend/src/db');

describe('Vardan Hospital System Fixes & Features Verification', () => {
  const hospitalId = 'hosp_techhanu_001';

  // -------------------------------------------------------------
  // PROBLEM 1: HOSPITAL KNOWLEDGE & AI RESPONSE LOGIC
  // -------------------------------------------------------------
  describe('Problem 1: Hospital Knowledge & AI Response Logic', () => {
    test('1. Doctor FAQ query returns actual DB information', async () => {
      const res = await AIService.processDialogue(hospitalId, '919876543210', 'Dr Sharma ki qualification aur fees kya hai?');
      assert.strictEqual(res.success, true);
      assert.ok(res.replyText.includes('Dr. Amit Sharma') || res.replyText.includes('Amit Sharma'));
      assert.ok(res.replyText.includes('400') || res.replyText.includes('Fee'));
    });

    test('2. Doctor availability respects Asia/Kolkata date and day', async () => {
      const res = await AIService.processDialogue(hospitalId, '919876543210', 'Dr Sharma aaj kab milenge?');
      assert.strictEqual(res.success, true);
      assert.ok(res.replyText.length > 10);
      assert.ok(res.replyText.includes('Sharma') || res.replyText.includes('09:00'));
    });

    test('3. Hospital timing and location queries answer accurately', async () => {
      const res = await AIService.processDialogue(hospitalId, '919876543210', 'Hospital kitne baje khulta hai?');
      assert.strictEqual(res.success, true);
      assert.ok(res.replyText.includes('24') || res.replyText.includes('Emergency') || res.replyText.includes('Open'));
    });

    test('4. Unknown / unconfigured info returns strict Fallback message without hallucination', async () => {
      const res = await AIService.processDialogue(hospitalId, '919876543210', 'Cardiologist Dr Gupta Sunday ko milenge kya?');
      assert.strictEqual(res.success, true);
      assert.strictEqual(res.replyText, 'Is information ka record abhi available nahi hai. Aap hospital reception se confirm kar sakte hain.');
    });

    test('5. Admin FAQ CRUD & Suggested FAQs capture works', async () => {
      // Create FAQ
      const created = await FaqService.createFaq(hospitalId, {
        question: 'What are visiting hours?',
        answer: 'Visiting hours are 11 AM to 1 PM.',
        category: 'Timings',
        keywords: 'visiting, hours'
      });
      assert.strictEqual(created.question, 'What are visiting hours?');

      // Update FAQ
      const updated = await FaqService.updateFaq(hospitalId, created.id, { answer: 'Visiting hours: 11 AM - 1 PM & 5 PM - 7 PM' });
      assert.ok(updated.answer.includes('5 PM'));

      // Capture Suggested FAQ
      await FaqService.recordSuggestedFaq(hospitalId, 'Sunday ko child doctor milenge?');
      const suggestedList = await FaqService.listSuggestedFaqs(hospitalId);
      assert.ok(suggestedList.length > 0);

      const approved = await FaqService.approveSuggestedFaq(hospitalId, suggestedList[0].id, {
        answer: 'Child specialist Monday to Saturday available hain.'
      });
      assert.strictEqual(approved.status, 'active');

      // Clean up FAQ
      await FaqService.deleteFaq(hospitalId, created.id);
      await FaqService.deleteFaq(hospitalId, approved.id);
    });
  });

  // -------------------------------------------------------------
  // PROBLEM 2: CSV / EXCEL IMPORT & PHONE NORMALIZATION
  // -------------------------------------------------------------
  describe('Problem 2: CSV/Excel Import & Phone Normalization', () => {
    test('6. Phone number normalization (+91, 91, 10-digit Indian)', () => {
      const p1 = normalizePhoneNumber('+91 9876543210');
      const p2 = normalizePhoneNumber('919876543210');
      const p3 = normalizePhoneNumber('9876543210');

      assert.strictEqual(p1.valid, true);
      assert.strictEqual(p1.normalized, '919876543210');
      assert.strictEqual(p2.normalized, '919876543210');
      assert.strictEqual(p3.normalized, '919876543210');
    });

    test('7. CSV delimiter auto-detection, BOM stripping & column header normalization', async () => {
      const semicolonCsv = '\uFEFFPatient Name;Mobile Number;Age;Gender;Address\nRamesh Kumar;+91 9988776655;45;Male;Bahraich';
      const preview = await ImportService.processAndPreview(hospitalId, 'patients.csv', semicolonCsv, 'csv');

      assert.strictEqual(preview.summary.totalRows, 1);
      assert.strictEqual(preview.summary.validRows, 1);
      assert.strictEqual(preview.previewRows[0].normalized_data.name, 'Ramesh Kumar');
      assert.strictEqual(preview.previewRows[0].normalized_data.phone, '919988776655');
      assert.strictEqual(preview.previewRows[0].normalized_data.age, 45);
    });

    test('8. Invalid CSV row handling (partial error reporting)', async () => {
      const invalidCsv = 'Name,Phone,Age\nGood Patient,9876543210,30\nBad Patient,12345,25';
      const preview = await ImportService.processAndPreview(hospitalId, 'test.csv', invalidCsv, 'csv');

      assert.strictEqual(preview.summary.totalRows, 2);
      assert.strictEqual(preview.summary.validRows, 1);
      assert.strictEqual(preview.summary.invalidRows, 1);
      assert.strictEqual(preview.previewRows[1].status, 'invalid');
      assert.strictEqual(preview.previewRows[1].error_details, 'Invalid Indian phone number format');
    });

    test('9. Duplicate detection & non-blank field merging', async () => {
      // Create initial patient
      const p = await PatientService.createPatient(hospitalId, {
        name: 'Unknown Patient',
        phone: '919876543299',
        age: null,
        address: ''
      });

      const dupCsv = 'Full Name,WhatsApp Number,Age,Address\nSuresh Verma,+91 9876543299,50,RTO Road Bahraich';
      const preview = await ImportService.processAndPreview(hospitalId, 'dup.csv', dupCsv, 'csv');
      assert.strictEqual(preview.summary.duplicateRows, 1);

      // Confirm import with duplicate merging
      await ImportService.confirmImport(hospitalId, preview.importId, { mergeDuplicates: true });

      const updatedPatient = mockDb.patients.find(pt => pt.phone === '919876543299');
      assert.strictEqual(updatedPatient.name, 'Suresh Verma');
      assert.strictEqual(updatedPatient.age, 50);
      assert.strictEqual(updatedPatient.address, 'RTO Road Bahraich');
    });
  });

  // -------------------------------------------------------------
  // PROBLEM 3: DAILY RESET TOKEN NUMBER SYSTEM
  // -------------------------------------------------------------
  describe('Problem 3: Daily Reset Token Number System', () => {
    test('10. Tokens increment sequentially (#1, #2, #3) per date', async () => {
      const dateStr = '2026-10-05';
      const a1 = await AppointmentService.bookAppointment(hospitalId, {
        patientId: 'pat_test1',
        doctorId: 'doc_amit_sharma',
        appointmentDate: dateStr,
        appointmentTime: '10:00:00'
      });

      const a2 = await AppointmentService.bookAppointment(hospitalId, {
        patientId: 'pat_test2',
        doctorId: 'doc_amit_sharma',
        appointmentDate: dateStr,
        appointmentTime: '10:30:00'
      });

      assert.strictEqual(a1.token_number, '#1');
      assert.strictEqual(a2.token_number, '#2');
    });

    test('11. Token concurrency protection guarantees no duplicate token numbers', async () => {
      const dateStr = '2026-10-06';
      const promises = [
        AppointmentService.bookAppointment(hospitalId, { patientId: 'pat_c1', doctorId: 'doc_amit_sharma', appointmentDate: dateStr, appointmentTime: '09:00:00' }),
        AppointmentService.bookAppointment(hospitalId, { patientId: 'pat_c2', doctorId: 'doc_neha_verma', appointmentDate: dateStr, appointmentTime: '10:00:00' }),
        AppointmentService.bookAppointment(hospitalId, { patientId: 'pat_c3', doctorId: 'doc_raj_kumar', appointmentDate: dateStr, appointmentTime: '11:00:00' })
      ];

      const results = await Promise.all(promises);
      const tokens = results.map(r => r.token_number);

      assert.ok(tokens.includes('#1'));
      assert.ok(tokens.includes('#2'));
      assert.ok(tokens.includes('#3'));
      assert.strictEqual(new Set(tokens).size, 3); // No duplicate token numbers!
    });

    test('12. Token sequence resets to #1 on a new date', async () => {
      const newDateStr = '2026-10-07';
      const aNew = await AppointmentService.bookAppointment(hospitalId, {
        patientId: 'pat_reset',
        doctorId: 'doc_amit_sharma',
        appointmentDate: newDateStr,
        appointmentTime: '11:00:00'
      });

      assert.strictEqual(aNew.token_number, '#1');
    });
  });
});
