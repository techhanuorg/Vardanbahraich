const { run, get } = require('../src/db');
const { savePersistentBackup } = require('../src/db/persistent_backup');

async function resetCleanProduction() {
  console.log('🧹 [Clean Production Reset] Clearing all operational data to 0...');

  await run('DELETE FROM bills');
  await run('DELETE FROM payments');
  await run('DELETE FROM expenses');
  await run('DELETE FROM lab_orders');
  await run('DELETE FROM radiology_orders');
  await run('DELETE FROM emergency_cases');
  await run('DELETE FROM bed_allocations');
  await run('DELETE FROM appointments');
  await run('DELETE FROM patients');
  await run('DELETE FROM followups');
  await run("UPDATE beds SET status = 'available', is_occupied = 0, patient_id = NULL, patient_name = NULL, patient_phone = NULL, allocated_at = NULL, expected_discharge = NULL, notes = NULL");
  await savePersistentBackup();

  const bCount = await get('SELECT count(*) as c FROM bills');
  const eCount = await get('SELECT count(*) as c FROM expenses');
  const pCount = await get('SELECT count(*) as c FROM patients');
  const aCount = await get('SELECT count(*) as c FROM appointments');
  const occBeds = await get("SELECT count(*) as c FROM beds WHERE status = 'occupied'");
  const totalBeds = await get('SELECT count(*) as c FROM beds');
  const docCount = await get('SELECT count(*) as c FROM doctors');

  console.log('✅ [Clean Reset Complete]');
  console.log(`- Bills & Revenue: ${bCount.c} (₹0.00)`);
  console.log(`- Expenses: ${eCount.c} (₹0.00)`);
  console.log(`- Registered Patients: ${pCount.c}`);
  console.log(`- Scheduled Appointments: ${aCount.c}`);
  console.log(`- Occupied Beds: ${occBeds.c} / ${totalBeds.c} (0% occupancy)`);
  console.log(`- Official Doctors Preserved: ${docCount.c}`);
  process.exit(0);
}

resetCleanProduction().catch(err => {
  console.error('Reset error:', err);
  process.exit(1);
});
