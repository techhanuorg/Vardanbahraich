const { mockDb } = require('../db');
const DoctorService = require('./DoctorService');

/**
 * Hospital Knowledge & Information System (Single Source of Truth)
 * Timezone: Asia/Kolkata
 */
class HospitalInfoService {
  constructor() {
    this.hospitalDetails = {
      name: 'Vardan Hospital',
      tagline: '24x7 Multi-Specialty Hospital & Emergency Care',
      code: 'VARDAN_BAHRAICH',
      address: 'RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich, Uttar Pradesh - 271801',
      city: 'Bahraich',
      state: 'Uttar Pradesh',
      pincode: '271801',
      landmarks: 'Adnan Complex ke paas, RTO Office Road, Nazir Pura',
      phone: '+91 83181 41915',
      emergencyPhone: '+91 83181 41915',
      email: 'admin@vardanhospital.com',
      website: 'https://vardanhospital.com',
      hospitalHours: {
        open: '24x7',
        description: 'Vardan Hospital 24 Ghante, 7 Din Khula Rehta Hai (24x7 Emergency Care & Admission Available)'
      },
      opdHours: {
        generalOpd: 'Monday to Saturday: 09:00 AM to 08:00 PM',
        sundayOpd: 'Emergency Services Only (Specialty Camps on Selected Sundays)'
      },
      emergencyAvailable: true,
      emergencyDetails: '24x7 Emergency Medical Care, ICU, Trauma Care & Emergency Ambulance Available.',
      departments: [
        { id: 'dept_genmed', name: 'General Medicine', description: 'Primary Care, Fever, Diabetes, Hypertension, General Physician Clinic' },
        { id: 'dept_neuro', name: 'Neurology', description: 'Brain, Spine & Nerve Care (Specialist Camps by Senior Neurologists)' },
        { id: 'dept_pedia', name: 'Pediatrics', description: 'Child Care, Newborn & Vaccinations' },
        { id: 'dept_urology', name: 'Urology & Renal', description: 'Kidney Stone, Prostate (BPH), UTI & Renal Care' },
        { id: 'dept_ortho', name: 'Orthopedics', description: 'Bone, Joint, Spine & Joint Replacement Surgery' },
        { id: 'dept_surgery', name: 'Surgery & Laparoscopy', description: 'General & Minimally Invasive Laparoscopic Surgery' }
      ],
      facilities: [
        '24x7 Emergency & Trauma Care',
        '24x7 Pathology Laboratory & Blood Tests (CBC, LFT, KFT, Blood Sugar, ECG)',
        '24x7 Digital X-Ray Facility',
        'Spacious Wheelchair & Ramp Access',
        'Car & Bike Parking Lot',
        'Ayushman Bharat & Cashless TPA Health Insurance Desk'
      ],
      services: [
        'Doctor Consultations & Appointments',
        'Emergency Medical Care',
        'Pathology & Diagnostic Testing',
        'Digital X-Ray & ECG',
        'Neurology Consultation Camps',
        'Patient Transport / Ambulance Service'
      ],
      labInfo: '24x7 Pathology Lab for Routine Blood Tests, CBC, LFT, KFT, Lipid Profile, Urine & Digital X-Ray.',
      appointmentRules: 'Appointments can be booked online via WhatsApp or at reception desk. Emergency patients are prioritized.'
    };
  }

  /**
   * Get Current Kolkata Date & Day Info
   */
  getKolkataCurrentDateInfo() {
    const optionsDate = { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' };
    const optionsDay = { timeZone: 'Asia/Kolkata', weekday: 'long' };
    const now = new Date();

    const dateStrKolkata = new Intl.DateTimeFormat('en-CA', optionsDate).format(now); // YYYY-MM-DD
    const dayNameKolkata = new Intl.DateTimeFormat('en-US', optionsDay).format(now); // e.g. Wednesday

    return {
      dateStr: dateStrKolkata,
      dayName: dayNameKolkata,
      timestamp: now
    };
  }

  /**
   * Get Current Kolkata Time Info (Hour, Minute, and Total Minutes from midnight)
   */
  getKolkataCurrentTimeInfo() {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(now);
    const hour = parseInt(parts.find(p => p.type === 'hour')?.value || '0', 10);
    const minute = parseInt(parts.find(p => p.type === 'minute')?.value || '0', 10);
    return {
      hour,
      minute,
      totalMinutes: hour * 60 + minute
    };
  }

  /**
   * Get Day Name for specific date string YYYY-MM-DD in Asia/Kolkata
   */
  getDayNameForDate(dateStr) {
    if (!dateStr) return this.getKolkataCurrentDateInfo().dayName;
    const [y, m, d] = dateStr.split('-').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    return new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'long' }).format(utcDate);
  }

  /**
   * Get Full Hospital Structured Info
   */
  getHospitalSummary(hospitalId = 'hosp_techhanu_001') {
    return this.hospitalDetails;
  }

  /**
   * Get Active Doctors with Live DB Information
   */
  async getLiveDoctorsInfo(hospitalId = 'hosp_techhanu_001') {
    return await DoctorService.listDoctors(hospitalId, { status: 'active' });
  }

  /**
   * Query Doctor Schedule for a given day/date (Defaults to Asia/Kolkata current day)
   */
  async queryDoctorSchedule(hospitalId = 'hosp_techhanu_001', doctorQuery = '', targetDateStr = null) {
    const doctors = await this.getLiveDoctorsInfo(hospitalId);
    const dayName = targetDateStr ? this.getDayNameForDate(targetDateStr) : this.getKolkataCurrentDateInfo().dayName;

    const matchedDoc = doctors.find(d => 
      d.name.toLowerCase().includes(doctorQuery.toLowerCase()) ||
      d.specialization.toLowerCase().includes(doctorQuery.toLowerCase()) ||
      d.department_id.toLowerCase().includes(doctorQuery.toLowerCase())
    );

    if (!matchedDoc) {
      return { found: false, doctor: null, message: `Dr. ${doctorQuery} hospital records mein nahi mile.` };
    }

    const isAvailableOnDay = matchedDoc.available_days.some(day => day.toLowerCase() === dayName.toLowerCase());
    
    return {
      found: true,
      doctor: matchedDoc,
      targetDay: dayName,
      targetDate: targetDateStr || this.getKolkataCurrentDateInfo().dateStr,
      isAvailableToday: isAvailableOnDay,
      schedule: matchedDoc.available_hours,
      availableDays: matchedDoc.available_days,
      consultationFee: matchedDoc.consultation_fee
    };
  }
}

module.exports = new HospitalInfoService();
