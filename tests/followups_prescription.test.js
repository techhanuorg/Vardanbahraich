const assert = require('assert');
const FollowupService = require('../backend/src/services/FollowupService');
const AppointmentService = require('../backend/src/services/AppointmentService');
const PatientService = require('../backend/src/services/PatientService');
const { mockDb } = require('../backend/src/db');

async function testFollowupPrescriptionSystem() {
  console.log('🧪 Starting Follow-up & WhatsApp Prescription Automated Test Suite...');

  const hospitalId = 'hosp_techhanu_001';

  // Step 1: Create test patient
  const patientRes = await PatientService.createPatient(hospitalId, {
    name: 'Sohan Lal',
    phone: '919876599999',
    age: 35,
    gender: 'male'
  });
  const patient = patientRes.patient;
  assert.ok(patient.id, 'Patient creation failed');
  console.log('  ✅ 1. Test Patient Registered');

  const doctorId = mockDb.doctors[0].id;

  // Step 2: Book Appointment & Complete it
  const apt = await AppointmentService.bookAppointment(hospitalId, {
    patientId: patient.id,
    doctorId: doctorId,
    appointmentDate: '2026-10-02',
    appointmentTime: '11:00:00',
    bookingSource: 'admin'
  });
  assert.strictEqual(apt.status, 'confirmed', 'Appointment booking failed');

  // Mark Completed -> Triggers Auto Prescription WhatsApp Request
  const completedApt = await AppointmentService.updateStatus(hospitalId, apt.id, 'completed');
  assert.strictEqual(completedApt.status, 'completed', 'Status update to completed failed');

  const pendingReq = mockDb.followups.find(f => f.patient_id === patient.id && f.status === 'prescription_requested');
  assert.ok(pendingReq, 'Prescription auto-request record missing');
  console.log('  ✅ 2. Appointment Visit Completion triggers Auto WhatsApp Prescription Request');

  // Step 3: Test Patient WhatsApp Reply Parsing ("7 din baad parcha photo")
  const replyText = "Doctor ne 7 din baad aane ko bola hai aur ye mera parcha hai";
  const replyRes = await FollowupService.processPrescriptionReply(hospitalId, patient.phone, replyText);
  assert.ok(replyRes.includes('Follow-up Schedule Registered'), 'Prescription reply response format invalid');

  const updatedFol = mockDb.followups.find(f => f.patient_id === patient.id && f.status === 'scheduled');
  assert.ok(updatedFol, 'Scheduled follow-up record missing after reply');
  assert.strictEqual(updatedFol.duration_days, 7, 'Duration days parsing failed');
  console.log('  ✅ 3. Patient Hinglish Reply ("7 din baad") Parsed & Follow-up Date Scheduled');

  // Step 4: Reception Manual Follow-up Setup
  const manualFol = await FollowupService.scheduleFollowup(hospitalId, {
    patientId: patient.id,
    doctorId: doctorId,
    durationDays: 14,
    reason: 'Reception Manual Post-Op Check'
  });
  assert.strictEqual(manualFol.duration_days, 14, 'Manual follow-up creation failed');
  console.log('  ✅ 4. Reception Manual Follow-up Creation Passed');

  // Step 5: Reception Edit Follow-up Date
  const editedFol = await FollowupService.updateFollowup(hospitalId, manualFol.id, {
    followupDate: '2026-10-25',
    status: 'completed',
    notes: 'Patient visited reception in person'
  });
  assert.strictEqual(editedFol.followup_date, '2026-10-25', 'Follow-up date edit failed');
  assert.strictEqual(editedFol.status, 'completed', 'Follow-up status edit failed');
  console.log('  ✅ 5. Reception Edit & Reschedule Follow-up Passed');

  console.log('\n🎉 ALL FOLLOW-UP & PRESCRIPTION SYSTEM TESTS PASSED SUCCESSFULLY!');
}

testFollowupPrescriptionSystem().catch(err => {
  console.error('❌ Follow-up Test Failed:', err);
  process.exit(1);
});
