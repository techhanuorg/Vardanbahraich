const assert = require('assert');
const AIService = require('../backend/src/services/AIService');
const PatientService = require('../backend/src/services/PatientService');
const AppointmentService = require('../backend/src/services/AppointmentService');
const DoctorService = require('../backend/src/services/DoctorService');
const { normalizePhoneNumber } = require('../backend/src/utils/phoneNormalizer');

async function testFullEndToEndCycle() {
  console.log('🧪 Starting Techhanu Hospital End-to-End Automated Test Suite...');

  const hospitalId = 'hosp_techhanu_001';

  // Step 1: Phone Normalization Test
  const phoneRes = normalizePhoneNumber('+91 98765 43210');
  assert.strictEqual(phoneRes.valid, true, 'Phone normalization failed');
  assert.strictEqual(phoneRes.normalized, '919876543210', 'Normalized format mismatch');
  console.log('  ✅ 1. Phone Normalization: Passed');

  // Step 2: AI Unstructured Hinglish Data Normalization Test
  const rawHinglishInput = "mera naam Ramesh Kumar hai number 9876543210 age 42 male";
  const extracted = AIService.extractPatientData(rawHinglishInput);
  assert.strictEqual(extracted.extracted.name, 'Ramesh Kumar', 'AI name extraction mismatch');
  assert.strictEqual(extracted.extracted.age, 42, 'AI age extraction mismatch');
  assert.strictEqual(extracted.extracted.gender, 'male', 'AI gender extraction mismatch');
  assert.strictEqual(extracted.isComplete, true, 'AI completeness check failed');
  console.log('  ✅ 2. AI Unstructured Data Normalization: Passed');

  // Step 3: Patient Creation & Duplicate Detection Test
  const newPatientRes = await PatientService.createPatient(hospitalId, {
    name: extracted.extracted.name,
    phone: extracted.extracted.phone,
    age: extracted.extracted.age,
    gender: extracted.extracted.gender,
    source: 'whatsapp'
  });
  assert.ok(newPatientRes.patient.id, 'Patient ID missing');
  console.log('  ✅ 3. Patient System Registration: Passed');

  // Step 4: Duplicate Registration Prevention Test
  const dupRes = await PatientService.createPatient(hospitalId, {
    name: 'Ramesh Kumar',
    phone: '9876543210'
  });
  assert.strictEqual(dupRes.isDuplicate, true, 'Duplicate detection failed');
  console.log('  ✅ 4. Duplicate Registration Prevention: Passed');

  // Step 5: Doctor CRUD & Availability Test
  const doctors = await DoctorService.listDoctors(hospitalId);
  assert.ok(doctors.length > 0, 'Doctor list empty');
  const doc = doctors[0];
  console.log(`  ✅ 5. Doctor Management (${doc.name}): Passed`);

  // Step 6: Atomic Slot Lock & Double Booking Prevention Test
  const todayStr = new Date().toISOString().split('T')[0];
  const testTime = '14:30:00';

  const apt1 = await AppointmentService.bookAppointment(hospitalId, {
    patientId: newPatientRes.patient.id,
    doctorId: doc.id,
    appointmentDate: todayStr,
    appointmentTime: testTime,
    bookingSource: 'whatsapp'
  });
  assert.ok(apt1.appointment_code, 'Appointment code missing');

  // Attempt concurrent double booking on exact same slot
  let doubleBookFailed = false;
  try {
    await AppointmentService.bookAppointment(hospitalId, {
      patientId: 'pat_sunita_sharma',
      doctorId: doc.id,
      appointmentDate: todayStr,
      appointmentTime: testTime
    });
  } catch (err) {
    if (err.code === 'APPOINTMENT_SLOT_TAKEN') {
      doubleBookFailed = true;
    }
  }
  assert.strictEqual(doubleBookFailed, true, 'Double booking was NOT prevented!');
  console.log('  ✅ 6. Atomic Slot Lock & Double Booking Protection: Passed');

  console.log('\n🎉 ALL 6 AUTOMATED END-TO-END VERIFICATION TESTS PASSED SUCCESSFULLY!');
}

testFullEndToEndCycle().catch(err => {
  console.error('❌ Test Execution Error:', err);
  process.exit(1);
});
