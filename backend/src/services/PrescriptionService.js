const { mockDb, run, get, all, syncMemoryCache } = require('../db');
const { scheduleSavePersistentBackup } = require('../db/persistent_backup');
const HospitalInfoService = require('./HospitalInfoService');
const FollowupService = require('./FollowupService');
const WhatsAppService = require('./WhatsAppService');
const TTSService = require('./TTSService');

class PrescriptionService {
  normalizeMedicines(medicinesInput) {
    if (Array.isArray(medicinesInput)) {
      return medicinesInput
        .filter((m) => m && (m.name || '').trim())
        .map((m) => ({
          name: String(m.name).trim(),
          dosage: String(m.dosage || '1 tab').trim(),
          frequency: String(m.frequency || '1-0-1').trim(),
          durationDays: Math.max(1, parseInt(m.durationDays || m.duration_days || 5, 10) || 5),
          instructions: String(m.instructions || 'Khane ke baad').trim()
        }));
    }
    if (typeof medicinesInput === 'string' && medicinesInput.trim()) {
      return medicinesInput
        .split(/\r?\n|;/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => ({
          name: line,
          dosage: 'As advised',
          frequency: 'As directed',
          durationDays: 5,
          instructions: ''
        }));
    }
    return [];
  }

  async listPrescriptions(hospitalId, { patientId = '', doctorId = '' } = {}) {
    try {
      let sql = 'SELECT * FROM prescriptions WHERE hospital_id = ?';
      const params = [hospitalId];
      if (patientId) {
        sql += ' AND patient_id = ?';
        params.push(patientId);
      }
      if (doctorId) {
        sql += ' AND doctor_id = ?';
        params.push(doctorId);
      }
      sql += ' ORDER BY created_at DESC LIMIT 200';
      const rows = await all(sql, params);
      return rows.map((r) => ({
        ...r,
        medicines: typeof r.medicines_json === 'string' ? JSON.parse(r.medicines_json || '[]') : (r.medicines_json || [])
      }));
    } catch (err) {
      return (mockDb.prescriptions || [])
        .filter((r) => r.hospital_id === hospitalId && (!patientId || r.patient_id === patientId) && (!doctorId || r.doctor_id === doctorId))
        .map((r) => ({
          ...r,
          medicines: typeof r.medicines_json === 'string' ? JSON.parse(r.medicines_json || '[]') : (r.medicines_json || [])
        }));
    }
  }

  async getById(hospitalId, id) {
    const row = await get('SELECT * FROM prescriptions WHERE hospital_id = ? AND id = ?', [hospitalId, id]);
    if (!row) return null;
    return {
      ...row,
      medicines: typeof row.medicines_json === 'string' ? JSON.parse(row.medicines_json || '[]') : []
    };
  }

  async createPrescription(hospitalId, data) {
    const medicines = this.normalizeMedicines(data.medicines || data.medicinesText);
    const maxMedDays = medicines.reduce((max, m) => Math.max(max, Number(m.durationDays || 0)), 0);
    const followupDays = parseInt(data.followupDays ?? data.followup_days ?? maxMedDays, 10) || 0;

    let followupDate = data.followupDate || data.followup_date || null;
    if (!followupDate && followupDays > 0) {
      const target = new Date(Date.now() + followupDays * 86400000);
      followupDate = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(target);
    }

    const id = 'rx_' + Date.now() + Math.floor(Math.random() * 100);
    const rxCode = 'RX-' + Math.floor(10000 + Math.random() * 90000);
    const medicinesJson = JSON.stringify(medicines);

    await run(
      `INSERT INTO prescriptions (id, hospital_id, rx_code, patient_id, patient_name, patient_phone, doctor_id, doctor_name, appointment_id, diagnosis, medicines_json, lab_tests, advice, followup_days, followup_date, ocr_source, whatsapp_sent, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, datetime('now'))`,
      [
        id,
        hospitalId,
        rxCode,
        data.patientId || data.patient_id || null,
        data.patientName || data.patient_name || 'Patient',
        data.patientPhone || data.patient_phone || '',
        data.doctorId || data.doctor_id || null,
        data.doctorName || data.doctor_name || 'Medical Officer',
        data.appointmentId || data.appointment_id || null,
        data.diagnosis || '',
        medicinesJson,
        data.labTests || data.lab_tests || '',
        data.advice || '',
        followupDays,
        followupDate,
        data.ocrSource || data.ocr_source || 'manual'
      ]
    );

    if (followupDays > 0 && data.autoScheduleFollowup !== false) {
      try {
        await FollowupService.scheduleFollowup(hospitalId, {
          patientId: data.patientId || data.patient_id || null,
          patientName: data.patientName || data.patient_name || 'Patient',
          patientPhone: data.patientPhone || data.patient_phone || '',
          doctorId: data.doctorId || data.doctor_id || null,
          appointmentId: data.appointmentId || data.appointment_id || null,
          durationDays: followupDays,
          followupDate,
          reason: data.diagnosis ? `Rx Follow-up: ${data.diagnosis}` : 'Prescription Course Follow-up',
          notes: `Auto-scheduled from ${rxCode}`,
          sendWhatsAppRequest: false
        });
      } catch (folErr) {
        console.warn('[PrescriptionService] Followup schedule warning:', folErr.message);
      }
    }

    syncMemoryCache('prescriptions');
    scheduleSavePersistentBackup();
    return this.getById(hospitalId, id);
  }

  formatWhatsAppPrescription(rx) {
    const meds = rx.medicines || [];
    const medLines = meds.length
      ? meds.map((m, i) => `${i + 1}. *${m.name}* — ${m.dosage} (${m.frequency}) × ${m.durationDays} din${m.instructions ? ` [${m.instructions}]` : ''}`).join('\n')
      : 'Doctor ki salah ke anusar dawai lein.';

    return [
      `🏥 *VARDAN HOSPITAL BAHRAICH — DIGITAL PRESCRIPTION (${rx.rx_code})*`,
      `👤 Patient: *${rx.patient_name}*`,
      `🩺 Doctor: *${rx.doctor_name || 'Medical Officer'}*`,
      rx.diagnosis ? `📋 Diagnosis: ${rx.diagnosis}` : null,
      `\n💊 *Medicines / Dawaiyan:*\n${medLines}`,
      rx.lab_tests ? `\n🧪 *Recommended Tests:* ${rx.lab_tests}` : null,
      rx.advice ? `\n📝 *Advice:* ${rx.advice}` : null,
      rx.followup_date ? `\n📅 *Next Follow-up Date:* ${rx.followup_date}` : null,
      `\n📍 RTO Office Road, Next to Adnan Complex, Bahraich\n📞 Helpline: +91 83181 41915`
    ].filter(Boolean).join('\n');
  }

  async sendPrescriptionViaWhatsApp(hospitalId, rxId, { includeVoiceNote = false } = {}) {
    const rx = await this.getById(hospitalId, rxId);
    if (!rx) throw new Error('Prescription not found');
    if (!rx.patient_phone) throw new Error('Patient phone number is missing on prescription');

    const textMsg = this.formatWhatsAppPrescription(rx);
    const sendRes = await WhatsAppService.sendText(rx.patient_phone, textMsg, {
      hospitalId,
      patientId: rx.patient_id,
      respectOptOut: false
    });

    let voiceResult = null;
    if (includeVoiceNote) {
      const medsSummary = (rx.medicines || [])
        .slice(0, 4)
        .map((m) => `${m.name} ${m.frequency} ${m.durationDays} din`)
        .join(', ');
      const hindiText = `Namaste ${rx.patient_name} ji, Vardan Hospital se Doctor ${rx.doctor_name || ''} ka parcha taiyar hai. Dawaiyan: ${medsSummary || 'parche ke anusar'}. ${rx.followup_date ? `Agla checkup ${rx.followup_date} ko hai.` : ''} Dhanyawad.`;
      const tts = await TTSService.synthesizeHindiMp3(hindiText);
      if (tts.success && tts.buffer) {
        voiceResult = await WhatsAppService.sendAudio(rx.patient_phone, tts.buffer, {
          hospitalId,
          patientId: rx.patient_id,
          mimeType: tts.mimeType,
          ptt: Boolean(tts.isOggOpus),
          seconds: tts.seconds,
          waveform: tts.waveform,
          summaryText: tts.summaryText
        });
      }
    }

    await run(`UPDATE prescriptions SET whatsapp_sent = 1 WHERE id = ? AND hospital_id = ?`, [rxId, hospitalId]);
    syncMemoryCache('prescriptions');
    scheduleSavePersistentBackup();

    return {
      rxId,
      rxCode: rx.rx_code,
      textResult: sendRes,
      voiceResult
    };
  }
}

module.exports = new PrescriptionService();
