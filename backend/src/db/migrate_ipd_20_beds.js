const { db, run, all, get, syncMemoryCache } = require('./index');

async function ensureColumn(table, column, colDef) {
  try {
    const cols = await all(`PRAGMA table_info(${table})`);
    const exists = cols.some(c => c.name.toLowerCase() === column.toLowerCase());
    if (!exists) {
      console.log(`Adding missing column ${column} to ${table}...`);
      await run(`ALTER TABLE ${table} ADD COLUMN ${column} ${colDef}`);
    }
  } catch (err) {
    console.warn(`Column check note on ${table}.${column}:`, err.message);
  }
}

async function migrateTo20Beds() {
  try {
    console.log('🔄 Checking & updating wards/beds table schema...');

    // Ensure wards columns
    await ensureColumn('wards', 'type', "TEXT DEFAULT 'General'");
    await ensureColumn('wards', 'floor_number', 'INTEGER DEFAULT 1');
    await ensureColumn('wards', 'total_beds', 'INTEGER DEFAULT 0');
    await ensureColumn('wards', 'occupied_beds', 'INTEGER DEFAULT 0');
    await ensureColumn('wards', 'charge_per_day', 'REAL DEFAULT 1000');
    await ensureColumn('wards', 'daily_rate', 'REAL DEFAULT 1000');
    await ensureColumn('wards', 'status', "TEXT DEFAULT 'active'");

    // Ensure beds columns
    await ensureColumn('beds', 'ward_name', 'TEXT');
    await ensureColumn('beds', 'bed_type', "TEXT DEFAULT 'General'");
    await ensureColumn('beds', 'status', "TEXT DEFAULT 'available'");
    await ensureColumn('beds', 'is_occupied', 'INTEGER DEFAULT 0');
    await ensureColumn('beds', 'patient_id', 'TEXT');
    await ensureColumn('beds', 'patient_name', 'TEXT');
    await ensureColumn('beds', 'patient_phone', 'TEXT');
    await ensureColumn('beds', 'allocated_at', 'TEXT');
    await ensureColumn('beds', 'expected_discharge', 'TEXT');
    await ensureColumn('beds', 'notes', 'TEXT');

    // Check if there are any occupied beds currently
    const occupied = await all("SELECT * FROM beds WHERE status = 'occupied'");
    if (occupied.length > 0) {
      console.log(`⚠️ Note: ${occupied.length} occupied bed(s) detected. Preserving existing records.`);
      return;
    }

    console.log('🌱 Setting up default 20 beds across 5 wards for Vardan Hospital...');

    // Clear existing vacant beds & wards to establish the exact 20 default beds
    await run('DELETE FROM beds');
    await run('DELETE FROM wards');

    const defaultWards = [
      {
        id: 'ward_gen_male',
        hospital_id: 'hosp_techhanu_001',
        name: 'General Ward (Male)',
        type: 'General',
        floor_number: 1,
        total_beds: 6,
        occupied_beds: 0,
        charge_per_day: 600,
        daily_rate: 600,
        status: 'active'
      },
      {
        id: 'ward_gen_female',
        hospital_id: 'hosp_techhanu_001',
        name: 'General Ward (Female)',
        type: 'General',
        floor_number: 1,
        total_beds: 6,
        occupied_beds: 0,
        charge_per_day: 600,
        daily_rate: 600,
        status: 'active'
      },
      {
        id: 'ward_private',
        hospital_id: 'hosp_techhanu_001',
        name: 'Private Deluxe Rooms',
        type: 'Private',
        floor_number: 2,
        total_beds: 4,
        occupied_beds: 0,
        charge_per_day: 2000,
        daily_rate: 2000,
        status: 'active'
      },
      {
        id: 'ward_icu',
        hospital_id: 'hosp_techhanu_001',
        name: 'ICU (Intensive Care Unit)',
        type: 'ICU',
        floor_number: 2,
        total_beds: 2,
        occupied_beds: 0,
        charge_per_day: 3500,
        daily_rate: 3500,
        status: 'active'
      },
      {
        id: 'ward_emergency',
        hospital_id: 'hosp_techhanu_001',
        name: 'Emergency Ward',
        type: 'Emergency',
        floor_number: 1,
        total_beds: 2,
        occupied_beds: 0,
        charge_per_day: 1500,
        daily_rate: 1500,
        status: 'active'
      }
    ];

    for (const w of defaultWards) {
      await run(
        `INSERT INTO wards (id, hospital_id, name, type, floor_number, total_beds, occupied_beds, charge_per_day, daily_rate, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [w.id, w.hospital_id, w.name, w.type, w.floor_number, w.total_beds, w.occupied_beds, w.charge_per_day, w.daily_rate, w.status]
      );
    }

    const defaultBeds = [
      // Male General: 6 beds
      ...Array.from({ length: 6 }, (_, i) => ({
        id: `bed_gwm_${String(i + 1).padStart(2, '0')}`,
        hospital_id: 'hosp_techhanu_001',
        ward_id: 'ward_gen_male',
        ward_name: 'General Ward (Male)',
        bed_number: `GWM-${String(i + 1).padStart(2, '0')}`,
        bed_type: 'General',
        status: 'available',
        is_occupied: 0
      })),
      // Female General: 6 beds
      ...Array.from({ length: 6 }, (_, i) => ({
        id: `bed_gwf_${String(i + 1).padStart(2, '0')}`,
        hospital_id: 'hosp_techhanu_001',
        ward_id: 'ward_gen_female',
        ward_name: 'General Ward (Female)',
        bed_number: `GWF-${String(i + 1).padStart(2, '0')}`,
        bed_type: 'General',
        status: 'available',
        is_occupied: 0
      })),
      // Private Deluxe: 4 beds
      ...Array.from({ length: 4 }, (_, i) => ({
        id: `bed_pvt_${String(i + 1).padStart(2, '0')}`,
        hospital_id: 'hosp_techhanu_001',
        ward_id: 'ward_private',
        ward_name: 'Private Deluxe Rooms',
        bed_number: `PVT-${String(i + 1).padStart(2, '0')}`,
        bed_type: 'Private',
        status: 'available',
        is_occupied: 0
      })),
      // ICU: 2 beds
      ...Array.from({ length: 2 }, (_, i) => ({
        id: `bed_icu_${String(i + 1).padStart(2, '0')}`,
        hospital_id: 'hosp_techhanu_001',
        ward_id: 'ward_icu',
        ward_name: 'ICU (Intensive Care Unit)',
        bed_number: `ICU-${String(i + 1).padStart(2, '0')}`,
        bed_type: 'ICU',
        status: 'available',
        is_occupied: 0
      })),
      // Emergency: 2 beds
      ...Array.from({ length: 2 }, (_, i) => ({
        id: `bed_emg_${String(i + 1).padStart(2, '0')}`,
        hospital_id: 'hosp_techhanu_001',
        ward_id: 'ward_emergency',
        ward_name: 'Emergency Ward',
        bed_number: `EMG-${String(i + 1).padStart(2, '0')}`,
        bed_type: 'Emergency',
        status: 'available',
        is_occupied: 0
      }))
    ];

    for (const b of defaultBeds) {
      await run(
        `INSERT INTO beds (id, hospital_id, ward_id, ward_name, bed_number, bed_type, status, is_occupied)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [b.id, b.hospital_id, b.ward_id, b.ward_name, b.bed_number, b.bed_type, b.status, b.is_occupied]
      );
    }

    try {
      await run('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch (e) {}

    syncMemoryCache();

    const checkTotal = await get('SELECT count(*) as c FROM beds');
    const checkWards = await all('SELECT id, name, type, total_beds FROM wards');
    console.log(`✅ Migration successful! Total Beds: ${checkTotal.c}`);
    console.log('Wards setup:', checkWards);
  } catch (err) {
    console.error('❌ Migration failed:', err);
  }
}

if (require.main === module) {
  migrateTo20Beds().then(() => process.exit(0));
}

module.exports = { migrateTo20Beds, ensureColumn };
