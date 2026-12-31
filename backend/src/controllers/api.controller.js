const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { JWT_SECRET, ROLES } = require('../middleware/auth.middleware');
const { mockDb, query, get, all, run, syncMemoryCache, safeJsonParse, dbPath, persistentDataDir } = require('../db');
const { scheduleSavePersistentBackup, savePersistentBackup, BACKUP_FILE } = require('../db/persistent_backup');
const CloudSync = require('../db/cloud_sync');
const PatientService = require('../services/PatientService');
const DoctorService = require('../services/DoctorService');
const AppointmentService = require('../services/AppointmentService');
const FollowupService = require('../services/FollowupService');
const ImportService = require('../services/ImportService');
const GoogleSheetsService = require('../services/GoogleSheetsService');
const CampaignService = require('../services/CampaignService');
const HandoffService = require('../services/HandoffService');
const WhatsAppService = require('../services/WhatsAppService');
const AIService = require('../services/AIService');
const FaqService = require('../services/FaqService');
const AuditService = require('../services/AuditService');
const HealthService = require('../services/HealthService');
const HospitalInfoService = require('../services/HospitalInfoService');
const AlertService = require('../services/AlertService');
const PrescriptionService = require('../services/PrescriptionService');
const PharmacyService = require('../services/PharmacyService');
const PushNotificationService = require('../services/PushNotificationService');
const TTSService = require('../services/TTSService');
const BackupService = require('../services/BackupService');

// --- AUTH CONTROLLERS ---
async function login(req, res) {
  const { email, username, password } = req.body || {};
  const identifier = String(username || email || '').trim().toLowerCase();
  if (!identifier || !password) {
    return res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'Username and password are required' } });
  }

  let user = mockDb.users.find(
    u => String(u.email || '').trim().toLowerCase() === identifier && (u.status || 'active') === 'active'
  );
  try {
    if (!user) {
      user = await get(
        "SELECT * FROM users WHERE LOWER(email) = ? AND COALESCE(status, 'active') = 'active' LIMIT 1",
        [identifier]
      );
    }
  } catch (e) {}

  if (!user) {
    return res.status(401).json({ success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid username or password' } });
  }

  const hasValidBcryptHash =
    typeof user.password_hash === 'string' &&
    /^\$2[aby]\$\d{2}\$/.test(user.password_hash) &&
    user.password_hash.length === 60;

  if (!hasValidBcryptHash || !bcrypt.compareSync(String(password), user.password_hash)) {
    return res.status(401).json({ success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid username or password' } });
  }

  const token = jwt.sign(
    { id: user.id, hospital_id: user.hospital_id, email: user.email, role: user.role, name: user.name, doctor_id: user.doctor_id || null },
    JWT_SECRET,
    { expiresIn: '24h' }
  );

  res.json({
    success: true,
    data: {
      token,
      user: {
        id: user.id,
        hospital_id: user.hospital_id,
        name: user.name,
        email: user.email,
        role: user.role,
        doctor_id: user.doctor_id || null
      }
    },
    message: 'Login successful'
  });
}

// --- WHATSAPP PAIRING & GATEWAY CONTROLLERS ---
async function getWhatsAppStatus(req, res) {
  const status = await WhatsAppService.getSessionStatus();
  res.json(status);
}

async function getWhatsAppQuota(req, res) {
  const quota = await WhatsAppService.getDailyQuotaStatus(req.hospitalId);
  res.json({ success: true, data: quota });
}

async function listWhatsAppMessages(req, res) {
  const messages = await WhatsAppService.listMessages(req.hospitalId, {
    phone: req.query.phone || '',
    limit: req.query.limit || 200
  });
  res.json({ success: true, data: messages });
}

async function sendWhatsAppMessage(req, res) {
  try {
    const { phone, text, patientId = null, bypassOptOut = false, withVoiceNote = false } = req.body || {};
    if (!phone || !text) {
      return res.status(400).json({ success: false, message: 'Phone and message text are required' });
    }
    const result = await WhatsAppService.sendText(phone, text, {
      hospitalId: req.hospitalId,
      patientId,
      respectOptOut: !bypassOptOut,
      withVoiceNote: Boolean(withVoiceNote)
    });
    await AuditService.logAction(req.hospitalId, {
      userId: req.user?.id,
      action: 'WHATSAPP_MANUAL_SEND',
      resource: 'whatsapp',
      resourceId: phone
    });
    res.json({
      success: result.success || result.queued || false,
      queued: Boolean(result.queued),
      data: result
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function sendWhatsAppVoiceNote(req, res) {
  try {
    const { phone, text, patientId = null } = req.body || {};
    if (!phone || !text) {
      return res.status(400).json({ success: false, message: 'Phone and text for Hindi voice note are required' });
    }
    const tts = await TTSService.synthesizeHindiMp3(text);
    if (!tts.success || !tts.buffer) {
      return res.status(502).json({ success: false, message: tts.error || 'Could not synthesize Hindi audio' });
    }
    const result = await WhatsAppService.sendAudio(phone, tts.buffer, {
      hospitalId: req.hospitalId,
      patientId,
      mimeType: tts.mimeType,
      ptt: Boolean(tts.isOggOpus),
      seconds: tts.seconds,
      waveform: tts.waveform,
      summaryText: tts.summaryText
    });
    await AuditService.logAction(req.hospitalId, {
      userId: req.user?.id,
      action: 'WHATSAPP_VOICE_NOTE_SEND',
      resource: 'whatsapp',
      resourceId: phone
    });
    res.json({
      success: result.success || false,
      data: { ...result, summaryText: tts.summaryText },
      message: result.success ? 'Hindi voice note delivered via WhatsApp' : (result.error || 'WhatsApp not connected')
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function flushWhatsAppQueue(req, res) {
  const result = await WhatsAppService.flushOutboundQueue(req.hospitalId);
  res.json({ success: true, data: result });
}

async function generateWhatsAppQR(req, res) {
  try {
    const forceRefresh = req.body?.refresh === true || req.query?.refresh === 'true';
    const qr = await WhatsAppService.generateQRCode(forceRefresh);
    res.json(qr);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function generateWhatsAppPairingCode(req, res) {
  try {
    const { phone } = req.body;
    if (!phone) {
      return res.status(400).json({ success: false, message: 'Phone number is required' });
    }
    const pairing = await WhatsAppService.generatePairingCode(phone);
    res.json(pairing);
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function connectWhatsAppSession(req, res) {
  const { phone } = req.body || {};
  const conn = await WhatsAppService.connectSession(phone);
  await AuditService.logAction(req.hospitalId, {
    userId: req.user?.id,
    action: 'WHATSAPP_CONNECT',
    resource: 'whatsapp',
    resourceId: conn.phoneNumber || conn.connectedPhone || conn.status || 'main'
  });
  res.json(conn);
}

async function disconnectWhatsAppSession(req, res) {
  const disc = await WhatsAppService.disconnectSession();
  await AuditService.logAction(req.hospitalId, { userId: req.user?.id, action: 'WHATSAPP_DISCONNECT', resource: 'whatsapp', resourceId: 'main' });
  res.json(disc);
}

async function testWhatsAppChat(req, res) {
  const { phone = '919451183429', text = '' } = req.body;
  if (!text) return res.status(400).json({ success: false, message: 'Message text is required' });

  const ConversationManager = require('../services/ConversationManager');
  await WhatsAppService.recordMessage({
    hospitalId: req.hospitalId || 'hosp_techhanu_001',
    senderPhone: '+' + String(phone).replace(/[^\d]/g, ''),
    direction: 'inbound',
    messageText: text,
    status: 'received'
  });
  const replyText = await ConversationManager.processIncomingMessage(req.hospitalId || 'hosp_techhanu_001', phone, text);
  if (replyText) {
    await WhatsAppService.recordMessage({
      hospitalId: req.hospitalId || 'hosp_techhanu_001',
      senderPhone: '+' + String(phone).replace(/[^\d]/g, ''),
      direction: 'outbound',
      messageText: replyText,
      status: 'simulated'
    });
  }

  res.json({
    success: true,
    phone,
    userMessage: text,
    replyText: replyText || 'No reply generated',
    timestamp: new Date().toISOString()
  });
}

// --- PATIENT CONTROLLERS ---
async function listPatients(req, res) {
  const result = await PatientService.listPatients(req.hospitalId, req.query);
  res.json({ success: true, data: result });
}

async function createPatient(req, res) {
  const result = await PatientService.createPatient(req.hospitalId, req.body);
  await AuditService.logAction(req.hospitalId, { userId: req.user?.id, action: 'PATIENT_CREATE', resource: 'patients', resourceId: result.patient?.id });
  res.status(201).json({ success: true, data: result, message: result.isDuplicate ? 'Patient already exists' : 'Patient created successfully' });
}

async function getPatientProfile(req, res) {
  const profile = await PatientService.getPatientProfile(req.hospitalId, req.params.id);
  if (!profile) return res.status(404).json({ success: false, error: { code: 'PATIENT_NOT_FOUND', message: 'Patient not found' } });
  res.json({ success: true, data: profile });
}

async function deletePatient(req, res) {
  try {
    const success = await PatientService.deletePatient(req.hospitalId, req.params.id);
    if (!success) return res.status(404).json({ success: false, message: 'Patient not found' });
    await AuditService.logAction(req.hospitalId, { userId: req.user?.id, action: 'PATIENT_DELETE', resource: 'patients', resourceId: req.params.id });
    res.json({ success: true, message: 'Patient deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- DOCTOR CONTROLLERS ---
async function listDoctors(req, res) {
  const doctors = await DoctorService.listDoctors(req.hospitalId, req.query);
  res.json({ success: true, data: doctors });
}

async function createDoctor(req, res) {
  try {
    const doc = await DoctorService.createDoctor(req.hospitalId || 'hosp_techhanu_001', req.body);
    if (doc?.id) {
      try {
        await AuditService.logAction(req.hospitalId || 'hosp_techhanu_001', { userId: req.user?.id, action: 'DOCTOR_CREATE', resource: 'doctors', resourceId: doc.id });
      } catch (aErr) {}
    }
    res.status(201).json({ success: true, data: doc, message: 'Doctor added successfully' });
  } catch (err) {
    console.error('[createDoctor Controller Error]', err);
    res.status(500).json({ success: false, message: err.message || 'Failed to create doctor' });
  }
}

async function updateDoctor(req, res) {
  const doc = await DoctorService.updateDoctor(req.hospitalId, req.params.id, req.body);
  res.json({ success: true, data: doc, message: 'Doctor updated' });
}

async function deleteDoctor(req, res) {
  await DoctorService.deleteDoctor(req.hospitalId, req.params.id);
  await AuditService.logAction(req.hospitalId, { userId: req.user?.id, action: 'DOCTOR_DELETE', resource: 'doctors', resourceId: req.params.id });
  res.json({ success: true, message: 'Doctor deleted successfully' });
}

// --- APPOINTMENT CONTROLLERS ---
async function getAvailableSlots(req, res) {
  const { doctor_id, date, include_booked } = req.query;
  const includeBooked = include_booked === '1' || include_booked === 'true';
  const slots = await AppointmentService.getAvailableSlots(req.hospitalId, doctor_id, date, { includeBooked });
  res.json({ success: true, data: slots });
}

async function listAppointments(req, res) {
  const filters = { ...req.query };
  if (req.user?.role === ROLES.DOCTOR && req.user?.doctor_id) {
    filters.doctorId = req.user.doctor_id;
  } else if (req.query.doctor_id && !filters.doctorId) {
    filters.doctorId = req.query.doctor_id;
  }
  const appointments = await AppointmentService.listAppointments(req.hospitalId, filters);
  res.json({ success: true, data: appointments });
}

async function bookAppointment(req, res) {
  try {
    const apt = await AppointmentService.bookAppointment(req.hospitalId || 'hosp_techhanu_001', req.body);
    try {
      await AuditService.logAction(req.hospitalId || 'hosp_techhanu_001', { userId: req.user?.id, action: 'APPOINTMENT_CREATE', resource: 'appointments', resourceId: apt.id });
    } catch (aErr) {}
    
    // Sync to Google Sheets department tab
    try {
      const docObj = mockDb.doctors.find(d => d.id === apt.doctor_id);
      const deptObj = mockDb.departments.find(dep => dep.id === docObj?.department_id);
      const deptName = deptObj?.name || docObj?.specialization || 'General Medicine';

      await GoogleSheetsService.appendAppointmentRow({
        tokenNumber: apt.token_number || 'TOKEN #01',
        appointmentCode: apt.appointment_code,
        patientName: apt.patient_name || req.body.patientName || 'Patient',
        patientPhone: req.body.patientPhone || req.body.phone || '',
        age: req.body.age || 30,
        gender: req.body.gender || 'Male',
        doctorName: apt.doctor_name,
        department: deptName,
        date: apt.appointment_date,
        time: apt.appointment_time
      });
    } catch (err) {
      console.warn('[Admin BookAppointment Sync Error]', err.message);
    }
    scheduleSavePersistentBackup();

    res.status(201).json({ success: true, data: apt, message: 'Appointment booked successfully' });
  } catch (err) {
    console.error('[bookAppointment Controller Error]', err);
    const status = err.statusCode || 400;
    res.status(status).json({
      success: false,
      code: err.code || 'BOOKING_FAILED',
      message: err.message || 'Failed to book appointment',
      alternativeSlots: err.alternativeSlots || []
    });
  }
}

async function updateAppointmentStatus(req, res) {
  const { status, cancel_reason } = req.body;
  const apt = await AppointmentService.updateStatus(req.hospitalId, req.params.id, status, cancel_reason);
  res.json({ success: true, data: apt, message: 'Appointment status updated' });
}

// --- FOLLOWUP CONTROLLERS ---
async function listFollowups(req, res) {
  const list = await FollowupService.listFollowups(req.hospitalId, req.query);
  res.json({ success: true, data: list });
}

async function createFollowup(req, res) {
  const fol = await FollowupService.scheduleFollowup(req.hospitalId, req.body);
  try {
    GoogleSheetsService.syncFollowup(fol).catch(() => {});
    scheduleSavePersistentBackup();
  } catch (e) {}
  res.status(201).json({ success: true, data: fol, message: 'Follow-up scheduled' });
}

async function updateFollowup(req, res) {
  try {
    const fol = await FollowupService.updateFollowup(req.hospitalId, req.params.id, req.body);
    res.json({ success: true, data: fol, message: 'Follow-up updated successfully' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function requestPrescriptionFollowup(req, res) {
  try {
    const { patientId, doctorId, appointmentId, phone } = req.body;
    const fol = await FollowupService.requestPrescriptionFollowup(req.hospitalId, { patientId, doctorId, appointmentId, phone });
    res.json({ success: true, data: fol, message: 'WhatsApp Prescription Request sent successfully' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function triggerFollowupReminder(req, res) {
  const fol = await FollowupService.triggerReminder(req.hospitalId, req.params.id);
  res.json({ success: true, data: fol, message: 'Follow-up reminder dispatched' });
}

// --- IMPORT CONTROLLERS ---
async function previewImport(req, res) {
  try {
    let filename = req.body?.filename || 'import.csv';
    let rowsOrBuffer = req.body?.rows || req.body?.content || req.body?.fileData;
    let sourceType = req.body?.sourceType || 'csv';

    if (req.file) {
      filename = req.file.originalname;
      rowsOrBuffer = req.file.buffer;
      if (filename.endsWith('.xlsx') || filename.endsWith('.xls')) sourceType = 'excel';
      else if (filename.endsWith('.vcf') || filename.endsWith('.vcard')) sourceType = 'vcard';
    }

    const result = await ImportService.processAndPreview(req.hospitalId || 'hosp_techhanu_001', filename, rowsOrBuffer, sourceType);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function confirmImport(req, res) {
  const result = await ImportService.confirmImport(req.hospitalId || 'hosp_techhanu_001', req.params.id, req.body || {});
  await AuditService.logAction(req.hospitalId || 'hosp_techhanu_001', { userId: req.user?.id, action: 'PATIENT_IMPORT', resource: 'imports', resourceId: req.params.id });
  res.json({ success: true, data: result, message: 'Patients imported successfully' });
}

// --- GOOGLE SHEETS CONTROLLERS ---
async function getGoogleConnection(req, res) {
  const conn = await GoogleSheetsService.getConnection(req.hospitalId);
  res.json({ success: true, data: conn });
}

async function syncGoogleSheets(req, res) {
  const result = await GoogleSheetsService.syncNow(req.hospitalId);
  res.json({ success: true, data: result, message: 'Google Sheets synced' });
}

// --- CAMPAIGN CONTROLLERS ---
async function listCampaigns(req, res) {
  const campaigns = await CampaignService.listCampaigns(req.hospitalId);
  res.json({ success: true, data: campaigns });
}

async function getCampaignDetails(req, res) {
  const campaign = await CampaignService.getCampaignDetails(req.hospitalId, req.params.id);
  if (!campaign) return res.status(404).json({ success: false, message: 'Campaign not found' });
  res.json({ success: true, data: campaign });
}

async function createCampaign(req, res) {
  try {
    const campaign = await CampaignService.createCampaign(req.hospitalId, req.body);
    await AuditService.logAction(req.hospitalId, { userId: req.user?.id, action: 'CAMPAIGN_CREATE', resource: 'campaigns', resourceId: campaign.id });
    res.status(201).json({ success: true, data: campaign });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function dispatchCampaign(req, res) {
  try {
    const result = await CampaignService.dispatchCampaign(req.hospitalId, req.params.id);
    await AuditService.logAction(req.hospitalId, { userId: req.user?.id, action: 'CAMPAIGN_DISPATCH', resource: 'campaigns', resourceId: req.params.id });
    res.json({ success: true, data: result, message: result.message || 'Campaign anti-ban broadcast queue started' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function pauseCampaign(req, res) {
  try {
    const result = await CampaignService.pauseCampaign(req.hospitalId, req.params.id);
    await AuditService.logAction(req.hospitalId, { userId: req.user?.id, action: 'CAMPAIGN_PAUSE', resource: 'campaigns', resourceId: req.params.id });
    res.json({ success: true, data: result, message: 'Campaign paused safely' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function resumeCampaign(req, res) {
  try {
    const result = await CampaignService.resumeCampaign(req.hospitalId, req.params.id);
    await AuditService.logAction(req.hospitalId, { userId: req.user?.id, action: 'CAMPAIGN_RESUME', resource: 'campaigns', resourceId: req.params.id });
    res.json({ success: true, data: result, message: result.message || 'Campaign resumed safely' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function getPendingCampaignBatch(req, res) {
  const batch = await CampaignService.getPendingBatchForN8n(req.hospitalId, req.query.limit || 10);
  res.json({ success: true, data: batch });
}

async function runAppointmentReminders(req, res) {
  const ReminderScheduler = require('../services/ReminderScheduler');
  const result = await ReminderScheduler.checkAndSendReminders(req.hospitalId, req.body || {});
  res.json({ success: true, data: result });
}

// --- MESSAGES & HUMAN HANDOFF CONTROLLERS ---
async function getHandoffQueue(req, res) {
  const queue = await HandoffService.listHandoffQueue(req.hospitalId, req.query.status || 'all');
  res.json({ success: true, data: queue });
}

async function resolveHandoff(req, res) {
  const result = await HandoffService.resolveHandoff(req.hospitalId, req.params.id, req.body?.phone || null);
  res.json({ success: true, data: result, message: 'Human handoff resolved. AI auto-reply resumed.' });
}

// --- HEALTH & REPORTS CONTROLLERS ---
async function getSystemHealth(req, res) {
  const health = await HealthService.getSystemHealth();
  res.json({ success: true, data: health });
}

async function getDashboardSummary(req, res) {
  const hospitalId = req.hospitalId || 'hosp_techhanu_001';
  const kolkataInfo = HospitalInfoService.getKolkataCurrentDateInfo();
  const todayStr = kolkataInfo.dateStr;

  const targetDate = req.query.date || todayStr;
  const startDate = req.query.start_date || targetDate;
  const endDate = req.query.end_date || targetDate;

  try {
    const totalPatientsRow = await get('SELECT count(*) as c FROM patients WHERE hospital_id = ?', [hospitalId]);
    const totalPatients = totalPatientsRow ? totalPatientsRow.c : 0;

    const newPatientsRow = await get(
      'SELECT count(*) as c FROM patients WHERE hospital_id = ? AND date(created_at) >= date(?) AND date(created_at) <= date(?)',
      [hospitalId, startDate, endDate]
    );
    const newPatientsCount = newPatientsRow ? newPatientsRow.c : 0;

    // Appointments for selected date / range
    let appointmentsSql = 'SELECT * FROM appointments WHERE hospital_id = ?';
    const appointmentsParams = [hospitalId];
    if (startDate === endDate) {
      appointmentsSql += ' AND appointment_date = ?';
      appointmentsParams.push(startDate);
    } else {
      appointmentsSql += ' AND appointment_date >= ? AND appointment_date <= ?';
      appointmentsParams.push(startDate, endDate);
    }
    appointmentsSql += ' ORDER BY appointment_time ASC';
    const selectedAppointments = await all(appointmentsSql, appointmentsParams);

    const bedsTotalRow = await get('SELECT count(*) as c FROM beds WHERE hospital_id = ?', [hospitalId]);
    const bedsOccupiedRow = await get("SELECT count(*) as c FROM beds WHERE hospital_id = ? AND status = 'occupied'", [hospitalId]);
    const totalBeds = bedsTotalRow ? bedsTotalRow.c : 22;
    const occupiedBeds = bedsOccupiedRow ? bedsOccupiedRow.c : 0;
    const bedOccupancyRate = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

    // Revenue for selected date / range from bills (never deleted)
    const revenueRow = await get(
      'SELECT sum(paid_amount) as s, count(*) as c FROM bills WHERE hospital_id = ? AND date(created_at) >= date(?) AND date(created_at) <= date(?)',
      [hospitalId, startDate, endDate]
    );
    const revenue = revenueRow && revenueRow.s ? Math.round(revenueRow.s) : 0;

    // Total Invoiced and Outstanding for selected date / range
    const billStatsRow = await get(
      'SELECT sum(total_amount) as t, sum(balance_amount) as b FROM bills WHERE hospital_id = ? AND date(created_at) >= date(?) AND date(created_at) <= date(?)',
      [hospitalId, startDate, endDate]
    );
    const totalBilled = billStatsRow && billStatsRow.t ? Math.round(billStatsRow.t) : 0;
    const totalOutstanding = billStatsRow && billStatsRow.b ? Math.round(billStatsRow.b) : 0;

    // Expenses for selected date / range (never deleted)
    const expenseRow = await get(
      'SELECT sum(amount) as s, count(*) as c FROM expenses WHERE hospital_id = ? AND date(expense_date) >= date(?) AND date(expense_date) <= date(?)',
      [hospitalId, startDate, endDate]
    );
    const expense = expenseRow && expenseRow.s ? Math.round(expenseRow.s) : 0;

    // Net Profit = Revenue - Expense
    const netProfit = revenue - expense;

    const pendingFollowups = await all(
      "SELECT * FROM followups WHERE hospital_id = ? AND status = 'scheduled' LIMIT 5",
      [hospitalId]
    );

    const wards = await all('SELECT * FROM wards WHERE hospital_id = ?', [hospitalId]);
    for (const w of wards) {
      const occ = await get("SELECT count(*) as c FROM beds WHERE ward_id = ? AND status = 'occupied'", [w.id]);
      w.occupied_beds = occ ? occ.c : 0;
      w.occupancy_percent = w.total_beds > 0 ? Math.round((w.occupied_beds / w.total_beds) * 100) : 0;
    }

    const emergencyCases = await all("SELECT * FROM emergency_cases WHERE hospital_id = ? AND status != 'Discharged' ORDER BY arrived_at DESC LIMIT 5", [hospitalId]);

    // 24h Patient Vitals telemetry baseline (normal range reference)
    const vitalsMonitor = [
      { time: '00:00', heartRate: 72, bloodPressure: 118, spo2: 98 },
      { time: '03:00', heartRate: 70, bloodPressure: 116, spo2: 98 },
      { time: '06:00', heartRate: 74, bloodPressure: 120, spo2: 98 },
      { time: '09:00', heartRate: 78, bloodPressure: 122, spo2: 99 },
      { time: '12:00', heartRate: 76, bloodPressure: 121, spo2: 98 },
      { time: '15:00', heartRate: 75, bloodPressure: 120, spo2: 98 },
      { time: '18:00', heartRate: 79, bloodPressure: 124, spo2: 99 },
      { time: '21:00', heartRate: 73, bloodPressure: 118, spo2: 98 }
    ];

    // Real Department Workload calculated strictly from active database appointments and emergency cases
    const depts = [
      { name: 'Emergency & Trauma', id: 'dept_emergency', color: 'bg-rose-500' },
      { name: 'General Medicine', id: 'dept_genmed', color: 'bg-blue-600' },
      { name: 'Pediatrics', id: 'dept_pedia', color: 'bg-emerald-500' },
      { name: 'Urology & Renal', id: 'dept_urology', color: 'bg-cyan-600' },
      { name: 'Orthopedics', id: 'dept_ortho', color: 'bg-amber-500' },
      { name: 'Surgery & Laparoscopy', id: 'dept_surgery', color: 'bg-indigo-500' },
      { name: 'Neurology (Visiting)', id: 'dept_neuro', color: 'bg-purple-500' }
    ];

    const totalActiveCases = selectedAppointments.length + emergencyCases.length;
    const deptWorkload = depts.map(d => {
      let count = 0;
      if (d.name.includes('Emergency')) {
        count = emergencyCases.length;
      } else {
        count = selectedAppointments.filter(a => a.department_id === d.id).length;
      }
      const percentage = totalActiveCases > 0 ? Math.round((count / totalActiveCases) * 100) : 0;
      return { name: d.name, count, percentage, color: d.color };
    });

    const revenueFormatted = revenue > 0 ? `₹${revenue.toLocaleString('en-IN')}` : '₹0';
    const expenseFormatted = expense > 0 ? `₹${expense.toLocaleString('en-IN')}` : '₹0';
    const netProfitFormatted = netProfit >= 0 ? `₹${netProfit.toLocaleString('en-IN')}` : `-₹${Math.abs(netProfit).toLocaleString('en-IN')}`;

    res.json({
      success: true,
      data: {
        metrics: {
          totalPatients,
          newPatientsCount,
          todayAppointmentsCount: selectedAppointments.length,
          bedOccupancyRate,
          totalBeds,
          occupiedBeds,
          revenue,
          revenueFormatted,
          expense,
          expenseFormatted,
          netProfit,
          netProfitFormatted,
          totalBilled,
          totalOutstanding,
          selectedDate: targetDate,
          startDate,
          endDate,
          pendingFollowupsCount: pendingFollowups.length,
          emergencyCasesCount: emergencyCases.length,
          messagesSentToday: (mockDb.messages || []).length
        },
        todayAppointments: selectedAppointments,
        upcomingAppointments: selectedAppointments.slice(0, 6),
        pendingFollowups,
        wards,
        emergencyCases,
        vitalsMonitor,
        deptWorkload,
        systemStatus: 'CONNECTED'
      }
    });
  } catch (err) {
    console.warn('[getDashboardSummary Fallback]', err.message);
    res.json({
      success: true,
      data: {
        metrics: {
          totalPatients: 0,
          newPatientsCount: 0,
          todayAppointmentsCount: 0,
          bedOccupancyRate: 0,
          totalBeds: 22,
          occupiedBeds: 0,
          revenue: 0,
          revenueFormatted: '₹0',
          expense: 0,
          expenseFormatted: '₹0',
          netProfit: 0,
          netProfitFormatted: '₹0',
          totalBilled: 0,
          totalOutstanding: 0,
          selectedDate: targetDate,
          startDate,
          endDate,
          pendingFollowupsCount: 0,
          emergencyCasesCount: 0,
          messagesSentToday: 0
        },
        todayAppointments: [],
        upcomingAppointments: [],
        pendingFollowups: [],
        wards: [],
        emergencyCases: [],
        vitalsMonitor: [],
        deptWorkload: [],
        systemStatus: 'CONNECTED'
      }
    });
  }
}


async function getReportsSummary(req, res) {
  const hospitalId = req.hospitalId || 'hosp_techhanu_001';
  const kolkataDate = HospitalInfoService.getKolkataCurrentDateInfo().dateStr;

  const hospitalPatients = (await all('SELECT * FROM patients WHERE hospital_id = ?', [hospitalId])) || mockDb.patients.filter(p => p.hospital_id === hospitalId);
  const totalPatients = hospitalPatients.length;

  const now = new Date();
  const currentMonthYear = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const newPatientsThisMonth = hospitalPatients.filter(p => p.created_at && p.created_at.startsWith(currentMonthYear)).length;

  const hospitalAppointments = (await all('SELECT * FROM appointments WHERE hospital_id = ?', [hospitalId])) || mockDb.appointments.filter(a => a.hospital_id === hospitalId);
  const totalAppointments = hospitalAppointments.length;
  const completedCount = hospitalAppointments.filter(a => a.status === 'completed').length;
  const confirmedCount = hospitalAppointments.filter(a => a.status === 'confirmed').length;
  const cancelledCount = hospitalAppointments.filter(a => a.status === 'cancelled').length;
  const noShowCount = hospitalAppointments.filter(
    a => a.status === 'no_show' || a.status === 'no-show' || (a.status === 'confirmed' && a.appointment_date && a.appointment_date < kolkataDate)
  ).length;
  const explicitNoShowCount = hospitalAppointments.filter(a => a.status === 'no_show' || a.status === 'no-show').length;
  const completedAppointments = completedCount + confirmedCount;
  const fulfillmentRate = totalAppointments > 0 ? Math.round((completedAppointments / totalAppointments) * 100) : 100;
  const noShowRate = totalAppointments > 0 ? Math.round((noShowCount / totalAppointments) * 100) : 0;

  // Patient Retention Analytics (patients with >=2 visits or appointments + Rx/bills)
  const visitCounts = new Map();
  hospitalAppointments.forEach((a) => {
    if (a.patient_id) visitCounts.set(a.patient_id, (visitCounts.get(a.patient_id) || 0) + 1);
  });
  const visitedPatientsCount = visitCounts.size;
  const returningPatientsCount = Array.from(visitCounts.values()).filter((c) => c >= 2).length;
  const retentionRate = visitedPatientsCount > 0 ? Math.round((returningPatientsCount / visitedPatientsCount) * 100) : 0;

  const hospitalFollowups = (await all('SELECT * FROM followups WHERE hospital_id = ?', [hospitalId])) || mockDb.followups.filter(f => f.hospital_id === hospitalId);
  const totalFollowups = hospitalFollowups.length;
  const completedFollowups = hospitalFollowups.filter(f => f.status === 'completed').length;
  const followupResponseRate = totalFollowups > 0 ? Math.round((completedFollowups / totalFollowups) * 100) : 100;

  const hospitalMessages = (mockDb.messages || []).filter(m => m.hospital_id === hospitalId);
  const totalMessages = hospitalMessages.length;

  const doctors = (await all("SELECT * FROM doctors WHERE hospital_id = ? AND COALESCE(status, 'active') = 'active'", [hospitalId])) || mockDb.doctors.filter(d => d.hospital_id === hospitalId);
  const deptCounts = {};

  doctors.forEach(doc => {
    const dept = doc.department || doc.specialty || doc.specialization || 'General Medicine';
    if (!deptCounts[dept]) deptCounts[dept] = 0;
  });

  if (Object.keys(deptCounts).length === 0) {
    deptCounts['General Medicine'] = 0;
    deptCounts['Neurology'] = 0;
    deptCounts['Emergency Care'] = 0;
  }

  hospitalAppointments.forEach(app => {
    const doc = doctors.find(d => d.id === app.doctor_id);
    const dept = doc ? (doc.department || doc.specialty || doc.specialization || 'General Medicine') : 'General Medicine';
    deptCounts[dept] = (deptCounts[dept] || 0) + 1;
  });

  const maxDeptCount = Math.max(...Object.values(deptCounts), 1);
  const appointmentsByDepartment = Object.keys(deptCounts).map(dept => ({
    dept,
    count: deptCounts[dept],
    percent: Math.round((deptCounts[dept] / maxDeptCount) * 100)
  }));

  // Per-Doctor Slot Utilization Analytics (daily 16-slot baseline + overall share)
  const doctorUtilization = doctors.map((doc) => {
    const docApps = hospitalAppointments.filter((a) => a.doctor_id === doc.id);
    const docCompleted = docApps.filter((a) => a.status === 'completed').length;
    const docNoShow = docApps.filter((a) => a.status === 'no_show' || a.status === 'no-show' || (a.status === 'confirmed' && a.appointment_date && a.appointment_date < kolkataDate)).length;
    const docCancelled = docApps.filter((a) => a.status === 'cancelled').length;
    const bookedToday = docApps.filter((a) => a.appointment_date === kolkataDate && a.status !== 'cancelled').length;
    const todayCapacity = 16;
    const sharePercent = totalAppointments > 0 ? Math.round((docApps.length / totalAppointments) * 100) : 0;
    const todayUtilPercent = Math.min(100, Math.round((bookedToday / todayCapacity) * 100));
    return {
      id: doc.id,
      name: doc.name,
      specialization: doc.specialization || 'General',
      totalBooked: docApps.length,
      completed: docCompleted,
      noShow: docNoShow,
      cancelled: docCancelled,
      bookedToday,
      todayCapacity,
      todayUtilPercent,
      sharePercent
    };
  }).sort((a, b) => b.totalBooked - a.totalBooked);

  // DPDP Consent summary
  const consentLogs = await all('SELECT count(*) as c FROM consent_logs WHERE hospital_id = ?', [hospitalId]).catch(() => []);
  const optedOutCount = hospitalPatients.filter((p) => p.consent_status === 'opted_out').length;

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyTrend = [];

  for (let i = 4; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const mName = monthNames[d.getMonth()];
    const count = hospitalPatients.filter(p => p.created_at && p.created_at.startsWith(monthKey)).length;
    monthlyTrend.push({ month: mName, val: count });
  }

  res.json({
    success: true,
    data: {
      totalAppointments,
      completedCount,
      confirmedCount,
      cancelledCount,
      noShowCount,
      explicitNoShowCount,
      noShowRate,
      fulfillmentRate,
      totalPatients,
      newPatientsThisMonth,
      visitedPatientsCount,
      returningPatientsCount,
      retentionRate,
      totalFollowups,
      followupResponseRate,
      totalMessages,
      appointmentsByDepartment,
      doctorUtilization,
      monthlyPatientRegistrationTrend: monthlyTrend,
      consentSummary: {
        totalLogs: Number(consentLogs?.[0]?.c || 0),
        optedOutPatients: optedOutCount,
        optedInPatients: Math.max(0, totalPatients - optedOutCount)
      }
    }
  });
}

// --- SUPER ADMIN CONTROLLERS ---
async function listHospitals(req, res) {
  res.json({ success: true, data: mockDb.hospitals });
}

async function getAuditLogs(req, res) {
  const logs = await AuditService.getLogs(req.hospitalId);
  res.json({ success: true, data: logs });
}

// --- FAQ CONTROLLERS ---
async function listFaqs(req, res) {
  try {
    const { category, search, status } = req.query;
    const faqs = await FaqService.listFaqs(req.hospitalId, { category, search, status });
    res.json({ success: true, data: faqs, total: faqs.length });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function createFaq(req, res) {
  try {
    const faq = await FaqService.createFaq(req.hospitalId, req.body);
    res.status(201).json({ success: true, data: faq, message: 'FAQ created successfully' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function updateFaq(req, res) {
  try {
    const faq = await FaqService.updateFaq(req.hospitalId, req.params.id, req.body);
    res.json({ success: true, data: faq, message: 'FAQ updated successfully' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function deleteFaq(req, res) {
  try {
    const deleted = await FaqService.deleteFaq(req.hospitalId, req.params.id);
    res.json({ success: true, data: deleted, message: 'FAQ deleted successfully' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function listSuggestedFaqs(req, res) {
  try {
    const suggested = await FaqService.listSuggestedFaqs(req.hospitalId);
    res.json({ success: true, data: suggested, total: suggested.length });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function approveSuggestedFaq(req, res) {
  try {
    const approvedFaq = await FaqService.approveSuggestedFaq(req.hospitalId, req.params.id, req.body);
    res.json({ success: true, data: approvedFaq, message: 'Suggested FAQ approved and added to active FAQs' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function rejectSuggestedFaq(req, res) {
  try {
    const rejected = await FaqService.rejectSuggestedFaq(req.hospitalId, req.params.id);
    res.json({ success: true, data: rejected, message: 'Suggested FAQ rejected' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

// --- BED & WARD CONTROLLERS ---
async function listWards(req, res) {
  try {
    const wards = await all('SELECT * FROM wards WHERE hospital_id = ? ORDER BY charge_per_day DESC', [req.hospitalId]);
    for (const w of wards) {
      const occRow = await get("SELECT count(*) as c FROM beds WHERE ward_id = ? AND status = 'occupied'", [w.id]);
      w.occupied_beds = occRow ? occRow.c : 0;
      w.occupancy_percent = w.total_beds > 0 ? Math.round((w.occupied_beds / w.total_beds) * 100) : 0;
    }
    res.json({ success: true, data: wards });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function listBeds(req, res) {
  try {
    const { ward_id, status } = req.query;
    let sql = 'SELECT * FROM beds WHERE hospital_id = ?';
    const params = [req.hospitalId];
    if (ward_id) {
      sql += ' AND ward_id = ?';
      params.push(ward_id);
    }
    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }
    sql += ' ORDER BY bed_number ASC';
    const beds = await all(sql, params);
    res.json({ success: true, data: beds });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function allocateBed(req, res) {
  try {
    const { bed_id, patient_id, patient_name, patient_phone, notes, expected_discharge } = req.body;
    const bed = await get('SELECT * FROM beds WHERE id = ? AND hospital_id = ?', [bed_id, req.hospitalId]);
    if (!bed) return res.status(404).json({ success: false, message: 'Bed not found' });
    if (bed.status === 'occupied') return res.status(400).json({ success: false, message: 'Bed is already occupied' });

    const now = new Date().toISOString();
    await run(
      `UPDATE beds SET status = 'occupied', patient_id = ?, patient_name = ?, patient_phone = ?, allocated_at = ?, expected_discharge = ?, notes = ? WHERE id = ?`,
      [patient_id || null, patient_name, patient_phone || null, now, expected_discharge || null, notes || null, bed_id]
    );

    const allocId = 'alloc_' + Date.now();
    await run(
      `INSERT INTO bed_allocations (id, hospital_id, bed_id, ward_id, patient_id, patient_name, allocated_at, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
      [allocId, req.hospitalId, bed_id, bed.ward_id, patient_id || null, patient_name, now, notes || null]
    );

    await run(`UPDATE wards SET occupied_beds = (SELECT count(*) FROM beds WHERE ward_id = ? AND status = 'occupied') WHERE id = ?`, [bed.ward_id, bed.ward_id]);
    syncMemoryCache();

    try {
      GoogleSheetsService.syncIpd({
        bed_number: bed.bed_number,
        ward_name: bed.ward_name,
        bed_type: bed.bed_type,
        patient_name,
        patient_phone,
        notes,
        expected_discharge
      }).catch(() => {});
      scheduleSavePersistentBackup();
    } catch (e) {}

    res.json({ success: true, message: `Bed ${bed.bed_number} successfully allocated to ${patient_name}` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function dischargeBed(req, res) {
  try {
    const { id } = req.params;
    const bed = await get('SELECT * FROM beds WHERE id = ? AND hospital_id = ?', [id, req.hospitalId]);
    if (!bed) return res.status(404).json({ success: false, message: 'Bed not found' });

    const activeAlloc = await get(
      `SELECT * FROM bed_allocations WHERE bed_id = ? AND status = 'active' ORDER BY allocated_at DESC LIMIT 1`,
      [id]
    );

    const {
      final_diagnosis = '',
      hospital_course = '',
      condition_at_discharge = 'Recovered & Stable',
      discharge_medicines = [],
      advice = '',
      followup_date = '',
      doctor_id = null,
      doctor_name = '',
      send_whatsapp = false,
      include_voice_note = false
    } = req.body || {};

    const now = new Date().toISOString();
    await run(
      `UPDATE beds SET status = 'available', patient_id = NULL, patient_name = NULL, patient_phone = NULL, allocated_at = NULL, expected_discharge = NULL, notes = NULL WHERE id = ?`,
      [id]
    );

    await run(
      `UPDATE bed_allocations SET status = 'discharged', discharged_at = ? WHERE bed_id = ? AND status = 'active'`,
      [now, id]
    );

    await run(`UPDATE wards SET occupied_beds = (SELECT count(*) FROM beds WHERE ward_id = ? AND status = 'occupied') WHERE id = ?`, [bed.ward_id, bed.ward_id]);

    const normalizedMeds = PrescriptionService.normalizeMedicines(discharge_medicines);
    const dischargeId = 'dsc_' + Date.now();
    const dischargeNo = 'DSC-' + Math.floor(10000 + Math.random() * 90000);
    const patientName = bed.patient_name || activeAlloc?.patient_name || req.body?.patient_name || 'IPD Patient';
    const patientPhone = bed.patient_phone || activeAlloc?.patient_phone || req.body?.patient_phone || '';
    const summaryLines = [
      `🏥 *VARDAN HOSPITAL BAHRAICH — IPD DISCHARGE SUMMARY (${dischargeNo})*`,
      `👤 Patient: *${patientName}*`,
      `🛏️ Ward/Bed: ${bed.ward_name || activeAlloc?.ward_name || 'General'} / ${bed.bed_number}`,
      doctor_name ? `🩺 Attending Doctor: ${doctor_name}` : null,
      `📅 Admitted: ${(bed.allocated_at || activeAlloc?.allocated_at || now).slice(0, 10)} | Discharged: ${now.slice(0, 10)}`,
      `✅ Condition at Discharge: *${condition_at_discharge}*`,
      final_diagnosis ? `📋 Final Diagnosis: ${final_diagnosis}` : null,
      hospital_course ? `📝 Hospital Course: ${hospital_course}` : null,
      normalizedMeds.length ? `\n💊 *Discharge Medicines:*\n${normalizedMeds.map((m, i) => `${i + 1}. ${m.name} — ${m.dosage} (${m.frequency}) × ${m.durationDays}d`).join('\n')}` : null,
      advice ? `\n📌 Advice: ${advice}` : null,
      followup_date ? `\n📆 Follow-up Visit: *${followup_date}*` : null,
      `\n📞 24x7 Helpline: +91 83181 41915`
    ].filter(Boolean).join('\n');

    await run(
      `INSERT INTO ipd_discharges (id, hospital_id, discharge_no, bed_id, bed_number, ward_name, patient_id, patient_name, patient_phone, doctor_id, doctor_name, admitted_at, discharged_at, condition_at_discharge, final_diagnosis, hospital_course, discharge_medicines_json, advice, followup_date, summary_text, discharged_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        dischargeId,
        req.hospitalId,
        dischargeNo,
        bed.id,
        bed.bed_number,
        bed.ward_name || activeAlloc?.ward_name || '',
        bed.patient_id || activeAlloc?.patient_id || null,
        patientName,
        patientPhone,
        doctor_id || activeAlloc?.doctor_id || null,
        doctor_name || 'Attending Physician',
        bed.allocated_at || activeAlloc?.allocated_at || now,
        now,
        condition_at_discharge,
        final_diagnosis || activeAlloc?.provisional_diagnosis || '',
        hospital_course,
        JSON.stringify(normalizedMeds),
        advice,
        followup_date || '',
        summaryLines,
        req.user?.name || 'Hospital Staff'
      ]
    );

    if (followup_date && patientName) {
      try {
        await FollowupService.scheduleFollowup(req.hospitalId, {
          patientId: bed.patient_id || activeAlloc?.patient_id || null,
          patientName,
          patientPhone,
          doctorId: doctor_id || activeAlloc?.doctor_id || null,
          followupDate: followup_date,
          reason: final_diagnosis ? `Post-Discharge Follow-up: ${final_diagnosis}` : 'IPD Post-Discharge Checkup',
          notes: `Auto-scheduled from ${dischargeNo}`,
          sendWhatsAppRequest: false
        });
      } catch (fErr) {}
    }

    if (send_whatsapp && patientPhone) {
      WhatsAppService.sendText(patientPhone, summaryLines, {
        hospitalId: req.hospitalId,
        patientId: bed.patient_id || null,
        respectOptOut: false,
        withVoiceNote: Boolean(include_voice_note)
      }).catch(() => {});
    }

    syncMemoryCache();
    scheduleSavePersistentBackup();
    const createdDischarge = await get('SELECT * FROM ipd_discharges WHERE id = ?', [dischargeId]);

    res.json({
      success: true,
      data: {
        ...createdDischarge,
        discharge_medicines: normalizedMeds
      },
      message: `Patient discharged from Bed ${bed.bed_number} (${dischargeNo})`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function listIpdDischarges(req, res) {
  try {
    const rows = await all('SELECT * FROM ipd_discharges WHERE hospital_id = ? ORDER BY created_at DESC LIMIT 200', [req.hospitalId]);
    res.json({
      success: true,
      data: rows.map((r) => ({
        ...r,
        discharge_medicines: safeJsonParse(r.discharge_medicines_json, [])
      }))
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function createWard(req, res) {
  try {
    const { name, type = 'General', floor_number = 1, daily_rate = 1000, charge_per_day, initial_beds = 0 } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Ward name is required' });
    }

    const wardId = 'ward_' + Date.now() + Math.random().toString(36).substr(2, 3);
    const rate = parseFloat(daily_rate || charge_per_day || 1000);
    const floor = parseInt(floor_number || 1, 10);
    const bedCount = parseInt(initial_beds || 0, 10);

    await run(
      `INSERT INTO wards (id, hospital_id, name, type, floor_number, total_beds, occupied_beds, charge_per_day, daily_rate, status)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 'active')`,
      [wardId, req.hospitalId || 'hosp_techhanu_001', name.trim(), type, floor, bedCount, rate, rate]
    );

    // Auto-create initial beds if specified
    if (bedCount > 0) {
      const cleanPrefix = name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'BED';
      for (let i = 1; i <= bedCount; i++) {
        const bedId = `bed_${wardId}_${i}`;
        const bedNumber = `${cleanPrefix}-${String(i).padStart(2, '0')}`;
        await run(
          `INSERT INTO beds (id, hospital_id, ward_id, ward_name, bed_number, bed_type, status, is_occupied)
           VALUES (?, ?, ?, ?, ?, ?, 'available', 0)`,
          [bedId, req.hospitalId || 'hosp_techhanu_001', wardId, name.trim(), bedNumber, type]
        );
      }
    }

    syncMemoryCache();
    res.status(201).json({ success: true, message: `Ward "${name}" created successfully`, data: { id: wardId } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function updateWard(req, res) {
  try {
    const { id } = req.params;
    const { name, type, daily_rate, charge_per_day, floor_number } = req.body;

    const existing = await get('SELECT * FROM wards WHERE id = ? AND hospital_id = ?', [id, req.hospitalId || 'hosp_techhanu_001']);
    if (!existing) return res.status(404).json({ success: false, message: 'Ward not found' });

    const updatedName = name !== undefined ? name.trim() : existing.name;
    const updatedType = type !== undefined ? type : existing.type;
    const rateVal = daily_rate !== undefined ? daily_rate : (charge_per_day !== undefined ? charge_per_day : existing.charge_per_day);
    const updatedRate = parseFloat(rateVal || 1000);
    const updatedFloor = floor_number !== undefined ? parseInt(floor_number, 10) : existing.floor_number;

    await run(
      `UPDATE wards SET name = ?, type = ?, charge_per_day = ?, daily_rate = ?, floor_number = ? WHERE id = ?`,
      [updatedName, updatedType, updatedRate, updatedRate, updatedFloor, id]
    );

    // Update ward_name and bed_type for beds in this ward
    await run(`UPDATE beds SET ward_name = ?, bed_type = ? WHERE ward_id = ?`, [updatedName, updatedType, id]);

    syncMemoryCache();
    res.json({ success: true, message: `Ward updated successfully` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function deleteWard(req, res) {
  try {
    const { id } = req.params;
    const occupiedCheck = await get("SELECT count(*) as cnt FROM beds WHERE ward_id = ? AND status = 'occupied'", [id]);
    if (occupiedCheck && occupiedCheck.cnt > 0) {
      return res.status(400).json({ 
        success: false, 
        message: `Cannot delete ward: ${occupiedCheck.cnt} bed(s) are currently occupied. Please discharge patients first.` 
      });
    }

    // Delete all beds in this ward
    await run('DELETE FROM beds WHERE ward_id = ?', [id]);
    // Delete the ward
    await run('DELETE FROM wards WHERE id = ?', [id]);

    syncMemoryCache();
    res.json({ success: true, message: 'Ward and its vacant beds deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function createBed(req, res) {
  try {
    const { ward_id, bed_number, bed_type } = req.body;
    if (!ward_id || !bed_number) {
      return res.status(400).json({ success: false, message: 'Ward and Bed Number are required' });
    }

    const ward = await get('SELECT * FROM wards WHERE id = ? AND hospital_id = ?', [ward_id, req.hospitalId || 'hosp_techhanu_001']);
    if (!ward) return res.status(404).json({ success: false, message: 'Ward not found' });

    const finalType = bed_type || ward.type || 'General';
    const bedId = 'bed_' + Date.now() + Math.random().toString(36).substr(2, 3);

    await run(
      `INSERT INTO beds (id, hospital_id, ward_id, ward_name, bed_number, bed_type, status, is_occupied)
       VALUES (?, ?, ?, ?, ?, ?, 'available', 0)`,
      [bedId, req.hospitalId || 'hosp_techhanu_001', ward_id, ward.name, bed_number.trim(), finalType]
    );

    // Update ward total_beds
    await run(`UPDATE wards SET total_beds = (SELECT count(*) FROM beds WHERE ward_id = ?) WHERE id = ?`, [ward_id, ward_id]);

    syncMemoryCache();
    res.status(201).json({ success: true, message: `Bed ${bed_number} created successfully`, data: { id: bedId } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function deleteBed(req, res) {
  try {
    const { id } = req.params;
    const bed = await get('SELECT * FROM beds WHERE id = ? AND hospital_id = ?', [id, req.hospitalId || 'hosp_techhanu_001']);
    if (!bed) return res.status(404).json({ success: false, message: 'Bed not found' });

    if (bed.status === 'occupied') {
      return res.status(400).json({ success: false, message: `Cannot delete Bed ${bed.bed_number}: It is currently occupied by a patient.` });
    }

    await run('DELETE FROM beds WHERE id = ?', [id]);
    await run(`UPDATE wards SET total_beds = (SELECT count(*) FROM beds WHERE ward_id = ?) WHERE id = ?`, [bed.ward_id, bed.ward_id]);

    syncMemoryCache();
    res.json({ success: true, message: `Bed ${bed.bed_number} deleted successfully` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- EMERGENCY CONTROLLERS ---
async function listEmergencyCases(req, res) {
  try {
    const cases = await all('SELECT * FROM emergency_cases WHERE hospital_id = ? ORDER BY arrived_at DESC', [req.hospitalId]);
    res.json({ success: true, data: cases });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function createEmergencyCase(req, res) {
  try {
    const { patient_name, phone, age, gender, triage_priority, symptoms, attending_doctor, vitals, notes } = req.body;
    const caseId = 'emg_' + Date.now();
    const caseCode = 'EMG-' + Math.floor(1000 + Math.random() * 9000);
    const now = new Date().toISOString();

    await run(
      `INSERT INTO emergency_cases (id, hospital_id, case_code, patient_name, phone, age, gender, triage_priority, symptoms, attending_doctor, vitals, status, arrived_at, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Under Treatment', ?, ?)`,
      [caseId, req.hospitalId, caseCode, patient_name, phone || '', age ? parseInt(age, 10) : null, gender || 'Male', triage_priority || 'Severe', symptoms || '', attending_doctor || 'Dr. Raj Kumar', vitals || '', now, notes || '']
    );
    syncMemoryCache();

    const created = await get('SELECT * FROM emergency_cases WHERE id = ?', [caseId]);
    try {
      GoogleSheetsService.syncEpd(created).catch(() => {});
      scheduleSavePersistentBackup();
      PushNotificationService.notifyHospital(req.hospitalId, {
        title: `🚨 Emergency Case (${created?.case_code || 'EPD'})`,
        body: `${patient_name} (${triage_priority || 'Severe'}) — ${symptoms || 'Immediate triage required'}`,
        url: '/epd',
        tag: `epd-${created?.case_code || caseId}`
      }).catch(() => {});
    } catch (e) {}
    res.status(201).json({ success: true, data: created, message: 'Emergency case registered successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function updateEmergencyCase(req, res) {
  try {
    const { id } = req.params;
    const { status, triage_priority, vitals, attending_doctor, notes } = req.body;
    await run(
      `UPDATE emergency_cases SET status = ?, triage_priority = ?, vitals = ?, attending_doctor = ?, notes = ? WHERE id = ? AND hospital_id = ?`,
      [status, triage_priority, vitals, attending_doctor, notes, id, req.hospitalId]
    );
    syncMemoryCache();
    const updated = await get('SELECT * FROM emergency_cases WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Emergency case updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function listBills(req, res) {
  try {
    let sql = 'SELECT * FROM bills WHERE hospital_id = ?';
    const params = [req.hospitalId];

    if (req.query.date) {
      sql += ' AND date(created_at) = date(?)';
      params.push(req.query.date);
    } else if (req.query.start_date && req.query.end_date) {
      sql += ' AND date(created_at) >= date(?) AND date(created_at) <= date(?)';
      params.push(req.query.start_date, req.query.end_date);
    }

    sql += ' ORDER BY created_at DESC';
    const bills = await all(sql, params);
    const hydrated = bills.map(b => ({ ...b, items: safeJsonParse(b.items_json, []) }));
    res.json({ success: true, data: hydrated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function createBill(req, res) {
  try {
    const { patient_id, patient_name, patient_phone, bill_type, items = [], total_amount = 0, discount_amount = 0, paid_amount = 0, payment_mode = 'Cash' } = req.body;
    const billId = 'bill_' + Date.now();
    const billNo = 'INV-' + Math.floor(10000 + Math.random() * 90000);
    const balance = Math.max(0, total_amount - discount_amount - paid_amount);
    const status = balance <= 0 ? 'paid' : (paid_amount > 0 ? 'partial' : 'unpaid');
    const itemsJson = JSON.stringify(items);

    await run(
      `INSERT INTO bills (id, hospital_id, bill_no, patient_id, patient_name, patient_phone, bill_type, total_amount, discount_amount, paid_amount, balance_amount, payment_status, payment_mode, items_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [billId, req.hospitalId, billNo, patient_id || null, patient_name, patient_phone || '', bill_type || 'OPD Consultation', total_amount, discount_amount, paid_amount, balance, status, payment_mode, itemsJson]
    );

    if (paid_amount > 0) {
      const payId = 'pay_' + Date.now();
      await run(
        `INSERT INTO payments (id, hospital_id, bill_id, amount, payment_mode, reference_no, notes) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [payId, req.hospitalId, billId, paid_amount, payment_mode, `REF-${Date.now().toString().slice(-6)}`, 'Initial billing payment']
      );
    }
    syncMemoryCache();

    const created = await get('SELECT * FROM bills WHERE id = ?', [billId]);
    try {
      GoogleSheetsService.syncBill(created).catch(() => {});
      scheduleSavePersistentBackup();
    } catch (e) {}

    res.status(201).json({ success: true, data: { ...created, items }, message: 'Invoice created successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function recordPayment(req, res) {
  try {
    const { id } = req.params;
    const { amount = 0, payment_mode = 'Cash', reference_no = '', notes = '' } = req.body;
    const bill = await get('SELECT * FROM bills WHERE id = ? AND hospital_id = ?', [id, req.hospitalId]);
    if (!bill) return res.status(404).json({ success: false, message: 'Bill not found' });

    const payId = 'pay_' + Date.now();
    await run(
      `INSERT INTO payments (id, hospital_id, bill_id, amount, payment_mode, reference_no, notes) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [payId, req.hospitalId, id, amount, payment_mode, reference_no || `REF-${Date.now().toString().slice(-6)}`, notes || 'Settlement payment']
    );

    const newPaid = bill.paid_amount + amount;
    const newBalance = Math.max(0, bill.total_amount - bill.discount_amount - newPaid);
    const newStatus = newBalance <= 0 ? 'paid' : 'partial';

    await run(
      `UPDATE bills SET paid_amount = ?, balance_amount = ?, payment_status = ? WHERE id = ?`,
      [newPaid, newBalance, newStatus, id]
    );
    syncMemoryCache();

    const updated = await get('SELECT * FROM bills WHERE id = ?', [id]);
    try {
      GoogleSheetsService.syncBill(updated).catch(() => {});
      scheduleSavePersistentBackup();
    } catch (e) {}

    res.json({ success: true, data: updated, message: 'Payment recorded successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function listPayments(req, res) {
  try {
    const payments = await all('SELECT * FROM payments WHERE hospital_id = ? ORDER BY created_at DESC', [req.hospitalId]);
    res.json({ success: true, data: payments });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- LAB & RADIOLOGY CONTROLLERS ---
async function listLabTests(req, res) {
  try {
    const tests = await all('SELECT * FROM lab_tests WHERE hospital_id = ? ORDER BY category, name', [req.hospitalId]);
    res.json({ success: true, data: tests });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function listLabOrders(req, res) {
  try {
    const orders = await all('SELECT * FROM lab_orders WHERE hospital_id = ? ORDER BY ordered_at DESC', [req.hospitalId]);
    res.json({ success: true, data: orders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function createLabOrder(req, res) {
  try {
    const { patient_id, patient_name, patient_phone, test_id, test_name, doctor_name } = req.body;
    const orderId = 'lo_' + Date.now();
    const orderNo = 'LAB-' + Math.floor(1000 + Math.random() * 9000);
    await run(
      `INSERT INTO lab_orders (id, hospital_id, order_no, patient_id, patient_name, patient_phone, test_id, test_name, doctor_name, status, ordered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Sample Collected', datetime('now'))`,
      [orderId, req.hospitalId, orderNo, patient_id || null, patient_name, patient_phone || '', test_id || '', test_name, doctor_name || 'Dr. Amit Sharma']
    );
    syncMemoryCache();
    const created = await get('SELECT * FROM lab_orders WHERE id = ?', [orderId]);
    res.status(201).json({ success: true, data: created, message: 'Lab order created' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function updateLabOrder(req, res) {
  try {
    const { id } = req.params;
    const { status, result_summary } = req.body;
    const completedAt = status === 'Completed' || status === 'Report Ready' ? new Date().toISOString() : null;
    await run(
      `UPDATE lab_orders SET status = ?, result_summary = ?, completed_at = COALESCE(?, completed_at) WHERE id = ? AND hospital_id = ?`,
      [status, result_summary || null, completedAt, id, req.hospitalId]
    );
    syncMemoryCache();
    const updated = await get('SELECT * FROM lab_orders WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Lab order updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function listRadiologyOrders(req, res) {
  try {
    const orders = await all('SELECT * FROM radiology_orders WHERE hospital_id = ? ORDER BY ordered_at DESC', [req.hospitalId]);
    res.json({ success: true, data: orders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function createRadiologyOrder(req, res) {
  try {
    const { patient_id, patient_name, patient_phone, scan_type, doctor_name, findings } = req.body;
    const orderId = 'ro_' + Date.now();
    const orderNo = 'RAD-' + Math.floor(1000 + Math.random() * 9000);
    await run(
      `INSERT INTO radiology_orders (id, hospital_id, order_no, patient_id, patient_name, patient_phone, scan_type, doctor_name, status, findings, ordered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Completed', ?, datetime('now'))`,
      [orderId, req.hospitalId, orderNo, patient_id || null, patient_name, patient_phone || '', scan_type || 'Digital X-Ray', doctor_name || 'Dr. Raj Kumar', findings || 'Normal study']
    );
    syncMemoryCache();
    const created = await get('SELECT * FROM radiology_orders WHERE id = ?', [orderId]);
    res.status(201).json({ success: true, data: created, message: 'Radiology scan order saved' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function updateRadiologyOrder(req, res) {
  try {
    const { id } = req.params;
    const { status, findings } = req.body;
    await run(
      `UPDATE radiology_orders SET status = ?, findings = ? WHERE id = ? AND hospital_id = ?`,
      [status, findings, id, req.hospitalId]
    );
    syncMemoryCache();
    const updated = await get('SELECT * FROM radiology_orders WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Radiology order updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- EXPENSES CONTROLLERS ---
async function listExpenses(req, res) {
  try {
    let sql = 'SELECT * FROM expenses WHERE hospital_id = ?';
    const params = [req.hospitalId];

    if (req.query.date) {
      sql += ' AND date(expense_date) = date(?)';
      params.push(req.query.date);
    } else if (req.query.start_date && req.query.end_date) {
      sql += ' AND date(expense_date) >= date(?) AND date(expense_date) <= date(?)';
      params.push(req.query.start_date, req.query.end_date);
    }

    sql += ' ORDER BY expense_date DESC';
    const expenses = await all(sql, params);
    res.json({ success: true, data: expenses });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function createExpense(req, res) {
  try {
    const { category, amount = 0, description = '', payment_mode = 'Cash', approved_by = 'Hospital Admin' } = req.body;
    const expId = 'exp_' + Date.now();
    const expNo = 'EXP-' + Math.floor(1000 + Math.random() * 9000);
    await run(
      `INSERT INTO expenses (id, hospital_id, expense_no, category, amount, description, payment_mode, approved_by, expense_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      [expId, req.hospitalId, expNo, category || 'Maintenance', amount, description, payment_mode, approved_by]
    );
    syncMemoryCache();
    const created = await get('SELECT * FROM expenses WHERE id = ?', [expId]);
    res.status(201).json({ success: true, data: created, message: 'Expense recorded' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function deleteExpense(req, res) {
  try {
    const { id } = req.params;
    await run('DELETE FROM expenses WHERE id = ? AND hospital_id = ?', [id, req.hospitalId]);
    syncMemoryCache();
    res.json({ success: true, message: 'Expense deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- STAFF CONTROLLERS ---
async function listStaff(req, res) {
  try {
    const staff = await all('SELECT * FROM staff WHERE hospital_id = ? ORDER BY name ASC', [req.hospitalId]);
    res.json({ success: true, data: staff });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function createStaff(req, res) {
  try {
    const { name, role, department, phone, shift, status = 'Active' } = req.body;
    const staffId = 'stf_' + Date.now();
    const staffCode = 'EMP-' + Math.floor(10 + Math.random() * 90);
    await run(
      `INSERT INTO staff (id, hospital_id, staff_code, name, role, department, phone, shift, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [staffId, req.hospitalId, staffCode, name, role, department || 'General', phone || '', shift || 'Day Shift', status]
    );
    syncMemoryCache();
    const created = await get('SELECT * FROM staff WHERE id = ?', [staffId]);
    res.status(201).json({ success: true, data: created, message: 'Staff member added' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function updateStaff(req, res) {
  try {
    const { id } = req.params;
    const { name, role, department, phone, shift, status } = req.body;
    await run(
      `UPDATE staff SET name = ?, role = ?, department = ?, phone = ?, shift = ?, status = ? WHERE id = ? AND hospital_id = ?`,
      [name, role, department, phone, shift, status, id, req.hospitalId]
    );
    syncMemoryCache();
    const updated = await get('SELECT * FROM staff WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Staff member updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function deleteStaff(req, res) {
  try {
    const { id } = req.params;
    await run('DELETE FROM staff WHERE id = ? AND hospital_id = ?', [id, req.hospitalId]);
    syncMemoryCache();
    res.json({ success: true, message: 'Staff member removed' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function getDbDiagnostics(req, res) {
  try {
    const { get, all, run, dbPath } = require('../db');
    const tables = await all("SELECT name FROM sqlite_master WHERE type='table'");
    const docRows = await all("SELECT id, name, hospital_id, status FROM doctors");
    const hospRows = await all("SELECT id, name, status FROM hospitals");
    const deptRows = await all("SELECT id, name, hospital_id FROM departments");
    let insertTest = 'OK';
    try {
      await run("INSERT INTO doctors (id, hospital_id, department_id, name, specialization, consultation_fee, status) VALUES ('doc_diag_test', 'hosp_techhanu_001', 'dept_genmed', 'Diag Test', 'General', 100, 'active')");
      await run("DELETE FROM doctors WHERE id = 'doc_diag_test'");
    } catch (e) {
      insertTest = 'INSERT ERROR: ' + e.message;
    }
    res.json({
      success: true,
      dbPath,
      cwd: process.cwd(),
      tables: tables.map(t => t.name),
      hospitalCount: hospRows.length,
      hospitals: hospRows,
      departmentCount: deptRows.length,
      departments: deptRows,
      doctorCount: docRows.length,
      doctors: docRows,
      insertTest
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message, stack: err.stack });
  }
}

async function getHelpDeskInfo(req, res) {
  try {
    res.json({
      success: true,
      data: {
        ...AlertService.getPublicSupportInfo(),
        recentAlerts: AlertService.getRecentAlerts(20)
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function redirectSupportWhatsApp(req, res) {
  try {
    const redirectUrl = AlertService.getWhatsAppRedirectUrl(req.query || {});
    res.redirect(302, redirectUrl);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function reportHelpDeskIssue(req, res) {
  try {
    const { subject, module: moduleName, description, reporterName, reporterPhone, priority } = req.body || {};
    if (!subject || !String(subject).trim() || !description || !String(description).trim()) {
      return res.status(400).json({ success: false, message: 'Subject and problem description are required' });
    }

    const result = await AlertService.notifyProblem({
      module: (moduleName && String(moduleName).trim()) || 'Help Desk',
      location: 'Support Ticket',
      severity: priority === 'high' || priority === 'urgent' ? 'CRITICAL' : 'SUPPORT',
      error: `${String(subject).trim()}: ${String(description).trim()}`,
      details: {
        reporter: reporterName ? String(reporterName).trim() : 'Hospital Staff',
        phone: reporterPhone ? String(reporterPhone).trim() : 'Not provided',
        priority: priority || 'normal'
      },
      hospitalId: req.hospitalId || 'hosp_techhanu_001',
      force: true,
      allowQueue: true
    });

    res.status(201).json({
      success: true,
      data: {
        id: result.id,
        module: result.module,
        location: result.location,
        severity: result.severity,
        message: result.message,
        timeIST: result.timeIST,
        deliveredViaWhatsApp: result.deliveredViaWhatsApp,
        queued: result.queued,
        deliveryStatus: result.deliveryStatus
      },
      message: result.deliveredViaWhatsApp
        ? 'Support ticket submitted and forwarded to our technical team.'
        : 'Support ticket submitted. You can also send details directly via WhatsApp or Email.'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function sendTestAlert(req, res) {
  try {
    const result = await AlertService.notifyProblem({
      module: 'Help Desk',
      location: 'Diagnostics Check',
      severity: 'INFO',
      error: 'Support alert channel verification.',
      details: { triggeredBy: req.user?.email || 'Hospital Staff' },
      hospitalId: req.hospitalId || 'hosp_techhanu_001',
      force: true,
      allowQueue: false
    });

    res.json({
      success: true,
      data: {
        id: result.id,
        deliveredViaWhatsApp: result.deliveredViaWhatsApp,
        deliveryStatus: result.deliveryStatus
      },
      message: result.deliveredViaWhatsApp
        ? 'Test notification delivered to technical support.'
        : 'WhatsApp channel is currently disconnected.'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- GLOBAL SEARCH ---
async function globalSearch(req, res) {
  try {
    const qRaw = String(req.query.q || '').trim();
    if (!qRaw) {
      return res.json({ success: true, data: { patients: [], appointments: [], bills: [], prescriptions: [], emergency: [], pharmacy: [] } });
    }
    const q = `%${qRaw.toLowerCase()}%`;
    const hospitalId = req.hospitalId || 'hosp_techhanu_001';
    const isDoctorScoped = req.user?.role === ROLES.DOCTOR && req.user?.doctor_id;

    const patients = await all(
      `SELECT id, patient_code, patient_code as uhid, name, phone, age, gender FROM patients WHERE hospital_id = ? AND (LOWER(name) LIKE ? OR LOWER(phone) LIKE ? OR LOWER(COALESCE(patient_code,'')) LIKE ? OR LOWER(id) LIKE ?) ORDER BY created_at DESC LIMIT 8`,
      [hospitalId, q, q, q, q]
    );

    const aptParams = [hospitalId];
    let aptSql = `SELECT a.id, a.appointment_code, a.token_number, a.appointment_date, a.appointment_time, a.status, a.doctor_id, p.name as patient_name, p.phone as patient_phone, d.name as doctor_name FROM appointments a LEFT JOIN patients p ON p.id = a.patient_id LEFT JOIN doctors d ON d.id = a.doctor_id WHERE a.hospital_id = ?`;
    if (isDoctorScoped) {
      aptSql += ` AND a.doctor_id = ?`;
      aptParams.push(req.user.doctor_id);
    }
    aptSql += ` AND (LOWER(COALESCE(a.appointment_code,'')) LIKE ? OR LOWER(COALESCE(p.name,'')) LIKE ? OR LOWER(COALESCE(p.phone,'')) LIKE ? OR LOWER(COALESCE(d.name,'')) LIKE ?) ORDER BY a.appointment_date DESC LIMIT 8`;
    aptParams.push(q, q, q, q);
    const appointments = await all(aptSql, aptParams);

    const bills = req.user?.role === ROLES.LAB_TECH
      ? []
      : await all(
          `SELECT id, bill_no, patient_name, patient_phone, bill_type, total_amount, paid_amount, balance_amount, payment_status FROM bills WHERE hospital_id = ? AND (LOWER(COALESCE(bill_no,'')) LIKE ? OR LOWER(COALESCE(patient_name,'')) LIKE ? OR LOWER(COALESCE(patient_phone,'')) LIKE ?) ORDER BY created_at DESC LIMIT 8`,
          [hospitalId, q, q, q]
        );

    const rxParams = [hospitalId];
    let rxSql = `SELECT id, rx_code, patient_name, patient_phone, doctor_name, diagnosis, created_at FROM prescriptions WHERE hospital_id = ?`;
    if (isDoctorScoped) {
      rxSql += ` AND doctor_id = ?`;
      rxParams.push(req.user.doctor_id);
    }
    rxSql += ` AND (LOWER(COALESCE(rx_code,'')) LIKE ? OR LOWER(COALESCE(patient_name,'')) LIKE ? OR LOWER(COALESCE(patient_phone,'')) LIKE ? OR LOWER(COALESCE(diagnosis,'')) LIKE ?) ORDER BY created_at DESC LIMIT 8`;
    rxParams.push(q, q, q, q);
    const prescriptions = await all(rxSql, rxParams);

    const emergency = await all(
      `SELECT id, case_code, patient_name, phone, triage_priority, status FROM emergency_cases WHERE hospital_id = ? AND (LOWER(COALESCE(case_code,'')) LIKE ? OR LOWER(COALESCE(patient_name,'')) LIKE ? OR LOWER(COALESCE(phone,'')) LIKE ?) ORDER BY arrived_at DESC LIMIT 5`,
      [hospitalId, q, q, q]
    );

    const pharmacy = await all(
      `SELECT id, sku, name, generic_name, batch_no, stock_qty, sale_price FROM pharmacy_items WHERE hospital_id = ? AND (LOWER(COALESCE(sku,'')) LIKE ? OR LOWER(name) LIKE ? OR LOWER(COALESCE(generic_name,'')) LIKE ?) ORDER BY name ASC LIMIT 6`,
      [hospitalId, q, q, q]
    );

    res.json({
      success: true,
      data: { patients, appointments, bills, prescriptions, emergency, pharmacy }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- DIGITAL PRESCRIPTION (RX) & OCR CONTROLLERS ---
async function listPrescriptions(req, res) {
  try {
    const doctorId = req.user?.role === ROLES.DOCTOR && req.user?.doctor_id
      ? req.user.doctor_id
      : (req.query.doctor_id || req.query.doctorId || '');
    const list = await PrescriptionService.listPrescriptions(req.hospitalId, {
      patientId: req.query.patient_id || req.query.patientId || '',
      doctorId
    });
    res.json({ success: true, data: list });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function createPrescription(req, res) {
  try {
    const payload = { ...req.body };
    if (req.user?.role === ROLES.DOCTOR && req.user?.doctor_id && !payload.doctorId && !payload.doctor_id) {
      payload.doctorId = req.user.doctor_id;
    }
    const rx = await PrescriptionService.createPrescription(req.hospitalId, payload);
    await AuditService.logAction(req.hospitalId, {
      userId: req.user?.id,
      action: 'PRESCRIPTION_CREATE',
      resource: 'prescriptions',
      resourceId: rx.id
    });

    let whatsappDelivery = null;
    if (payload.sendWhatsApp && rx.patient_phone) {
      whatsappDelivery = await PrescriptionService.sendPrescriptionViaWhatsApp(req.hospitalId, rx.id, {
        includeVoiceNote: Boolean(payload.includeVoiceNote)
      }).catch((e) => ({ error: e.message }));
    }

    res.status(201).json({
      success: true,
      data: { ...rx, whatsappDelivery },
      message: `Digital Prescription ${rx.rx_code} saved`
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function ocrPrescriptionImage(req, res) {
  try {
    const buf = req.file?.buffer || req.body?.imageBase64;
    if (!buf) {
      return res.status(400).json({ success: false, message: 'Prescription image file or base64 payload is required' });
    }
    const mimeType = req.file?.mimetype || req.body?.mimeType || 'image/jpeg';
    const caption = req.body?.caption || '';
    const ocr = await AIService.extractPrescriptionFromImage(buf, mimeType, caption);

    let prescription = null;
    if ((req.body?.autoSave === 'true' || req.body?.autoSave === true) && (req.body?.patientPhone || req.body?.patientName || ocr.patientName)) {
      prescription = await PrescriptionService.createPrescription(req.hospitalId, {
        patientId: req.body?.patientId || null,
        patientName: req.body?.patientName || ocr.patientName || 'Patient',
        patientPhone: req.body?.patientPhone || '',
        doctorId: req.body?.doctorId || (req.user?.role === ROLES.DOCTOR ? req.user.doctor_id : null),
        doctorName: req.body?.doctorName || req.user?.name || 'Medical Officer',
        diagnosis: ocr.diagnosis || '',
        medicines: ocr.medicines || [],
        labTests: ocr.labTests || '',
        advice: ocr.advice || '',
        followupDays: ocr.followupDays || 5,
        ocrSource: ocr.ocrProvider || 'ocr_upload'
      });
    }

    res.json({
      success: true,
      data: { ocr, prescription },
      message: `Extracted ${ocr.medicines?.length || 0} medicines (${ocr.ocrProvider})`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function sendPrescriptionWhatsApp(req, res) {
  try {
    const result = await PrescriptionService.sendPrescriptionViaWhatsApp(req.hospitalId, req.params.id, {
      includeVoiceNote: Boolean(req.body?.includeVoiceNote)
    });
    res.json({ success: true, data: result, message: 'Prescription sent via WhatsApp' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

// --- PHARMACY / MEDICAL STORE CONTROLLERS ---
async function listPharmacyItems(req, res) {
  try {
    const items = await PharmacyService.listItems(req.hospitalId, req.query);
    res.json({ success: true, data: items });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function getPharmacyAlerts(req, res) {
  try {
    const alerts = await PharmacyService.getAlerts(req.hospitalId);
    res.json({ success: true, data: alerts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function upsertPharmacyItem(req, res) {
  try {
    const item = await PharmacyService.upsertItem(req.hospitalId, { ...req.body, id: req.params.id || req.body?.id });
    res.status(req.params.id ? 200 : 201).json({ success: true, data: item, message: 'Medicine inventory updated' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function deletePharmacyItem(req, res) {
  try {
    await PharmacyService.deleteItem(req.hospitalId, req.params.id);
    res.json({ success: true, message: 'Medicine item removed' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function listPharmacySales(req, res) {
  try {
    const sales = await PharmacyService.listSales(req.hospitalId);
    res.json({ success: true, data: sales });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function createPharmacySale(req, res) {
  try {
    const sale = await PharmacyService.createSale(req.hospitalId, {
      ...req.body,
      soldBy: req.user?.name || req.body?.soldBy || 'Pharmacy Desk'
    });
    res.status(201).json({ success: true, data: sale, message: `Pharmacy bill ${sale.sale_no} generated` });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function createPharmacySaleFromRx(req, res) {
  try {
    const result = await PharmacyService.createSaleFromPrescription(req.hospitalId, req.params.rxId, {
      ...req.body,
      soldBy: req.user?.name || 'Pharmacy Desk'
    });
    res.status(201).json({ success: true, data: result, message: `Dispensed bill ${result.sale.sale_no} from Rx` });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

// --- RBAC USERS & HOSPITAL SETTINGS CONTROLLERS ---
async function listUsers(req, res) {
  try {
    const users = await all(
      `SELECT id, hospital_id, name, email, phone, role, doctor_id, status, created_at FROM users WHERE hospital_id = ? ORDER BY created_at ASC`,
      [req.hospitalId]
    );
    res.json({ success: true, data: users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function createUser(req, res) {
  try {
    const { name, email, username, password, phone = '', role = 'RECEPTIONIST', doctor_id = null } = req.body || {};
    const loginId = String(username || email || '').trim().toLowerCase();
    if (!name || !loginId || !password) {
      return res.status(400).json({ success: false, message: 'Name, username and password are required' });
    }
    const existing = await get(`SELECT id FROM users WHERE LOWER(email) = ?`, [loginId]);
    if (existing) {
      return res.status(409).json({ success: false, message: 'Username already exists' });
    }
    const id = 'usr_' + Date.now();
    const hash = bcrypt.hashSync(String(password), 10);
    await run(
      `INSERT INTO users (id, hospital_id, name, email, phone, password_hash, role, doctor_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [id, req.hospitalId, String(name).trim(), loginId, phone, hash, role, doctor_id || null]
    );
    syncMemoryCache('users');
    scheduleSavePersistentBackup();
    const created = await get(`SELECT id, hospital_id, name, email, phone, role, doctor_id, status, created_at FROM users WHERE id = ?`, [id]);
    res.status(201).json({ success: true, data: created, message: 'Staff login account created' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function updateUser(req, res) {
  try {
    const { id } = req.params;
    const { name, phone, role, doctor_id, status, password } = req.body || {};
    const existing = await get(`SELECT * FROM users WHERE id = ? AND hospital_id = ?`, [id, req.hospitalId]);
    if (!existing) return res.status(404).json({ success: false, message: 'User not found' });

    const nextHash = password ? bcrypt.hashSync(String(password), 10) : existing.password_hash;
    await run(
      `UPDATE users SET name = ?, phone = ?, role = ?, doctor_id = ?, status = ?, password_hash = ? WHERE id = ? AND hospital_id = ?`,
      [
        name ?? existing.name,
        phone ?? existing.phone,
        role ?? existing.role,
        doctor_id !== undefined ? (doctor_id || null) : existing.doctor_id,
        status ?? existing.status,
        nextHash,
        id,
        req.hospitalId
      ]
    );
    syncMemoryCache('users');
    scheduleSavePersistentBackup();
    const updated = await get(`SELECT id, hospital_id, name, email, phone, role, doctor_id, status, created_at FROM users WHERE id = ?`, [id]);
    res.json({ success: true, data: updated, message: 'User account updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function deleteUser(req, res) {
  try {
    if (req.params.id === req.user?.id) {
      return res.status(400).json({ success: false, message: 'Cannot delete currently active login session user' });
    }
    await run(`DELETE FROM users WHERE id = ? AND hospital_id = ?`, [req.params.id, req.hospitalId]);
    syncMemoryCache('users');
    scheduleSavePersistentBackup();
    res.json({ success: true, message: 'User account removed' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function getHospitalSettings(req, res) {
  try {
    const hosp = await get(`SELECT * FROM hospitals WHERE id = ?`, [req.hospitalId]);
    const parsedSettings = safeJsonParse(hosp?.settings, {});
    res.json({
      success: true,
      data: {
        hospital: hosp,
        settings: parsedSettings
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function updateHospitalSettings(req, res) {
  try {
    const hosp = await get(`SELECT * FROM hospitals WHERE id = ?`, [req.hospitalId]);
    const current = safeJsonParse(hosp?.settings, {});
    const merged = { ...current, ...(req.body?.settings || req.body || {}) };
    await run(`UPDATE hospitals SET settings = ? WHERE id = ?`, [JSON.stringify(merged), req.hospitalId]);
    syncMemoryCache('hospitals');
    scheduleSavePersistentBackup();
    res.json({ success: true, data: merged, message: 'Hospital settings saved' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- WEB PUSH NOTIFICATION CONTROLLERS ---
async function getPushVapidKey(req, res) {
  try {
    const publicKey = await PushNotificationService.getPublicKey();
    res.json({ success: true, data: { publicKey } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function subscribePush(req, res) {
  try {
    const result = await PushNotificationService.subscribe(req.hospitalId, {
      subscription: req.body?.subscription || req.body,
      userId: req.user?.id,
      role: req.user?.role || 'HOSPITAL_ADMIN',
      deviceLabel: req.body?.deviceLabel || req.headers['user-agent']?.slice(0, 60) || 'Web Device'
    });
    res.json({ success: true, data: result, message: 'Push notifications enabled for this device' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function unsubscribePush(req, res) {
  try {
    const result = await PushNotificationService.unsubscribe(req.hospitalId, req.body?.endpoint);
    res.json({ success: true, data: result, message: 'Push subscription removed' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function sendTestPush(req, res) {
  try {
    const result = await PushNotificationService.notifyHospital(req.hospitalId, {
      title: 'Vardan Hospital Live Alerts Ready',
      body: 'Emergency admissions (EPD), WhatsApp handoffs & disconnect alerts are active.',
      url: '/',
      tag: 'vardan-test-push'
    });
    res.json({ success: true, data: result, message: `Sent push test to ${result.sent || 0} device(s)` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- DPDP CONSENT & CLOUD BACKUP CONTROLLERS ---
async function listConsentLogs(req, res) {
  try {
    const logs = await all(
      `SELECT * FROM consent_logs WHERE hospital_id = ? ORDER BY recorded_at DESC LIMIT 500`,
      [req.hospitalId]
    );
    if (req.query.format === 'csv') {
      const csv = BackupService.buildConsentCsv(logs);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="vardan_dpdp_consent_${new Date().toISOString().split('T')[0]}.csv"`);
      return res.send(csv);
    }
    const optedOutPatients = await all(
      `SELECT id, patient_code as uhid, patient_code, name, phone, wa_opt_out_at as consent_updated_at FROM patients WHERE hospital_id = ? AND consent_status = 'opted_out'`,
      [req.hospitalId]
    );
    res.json({
      success: true,
      data: {
        logs,
        optedOutPatients
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function updatePatientConsent(req, res) {
  try {
    const { phone, optOut, reason = 'Staff compliance update' } = req.body || {};
    if (!phone) return res.status(400).json({ success: false, message: 'Phone number is required' });
    const nextStatus = Boolean(optOut) ? 'opted_out' : 'opted_in';
    const updated = await PatientService.setConsentStatus(req.hospitalId, phone, nextStatus, 'staff_portal', reason);
    res.json({ success: true, data: updated, message: Boolean(optOut) ? 'Patient opted out (DPDP logged)' : 'Patient opted in (DPDP logged)' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function exportBackup(req, res) {
  try {
    const format = ['zip', 'enc', 'json'].includes(req.query.format) ? req.query.format : 'zip';
    const file = await BackupService.buildBackupFile(req.hospitalId, { format, encryptionKey: req.query.key });
    await AuditService.logAction(req.hospitalId, {
      userId: req.user?.id,
      action: 'BACKUP_DOWNLOAD',
      resource: 'backups',
      resourceId: file.filename,
      metadata: { format, counts: file.counts }
    });
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function runCloudBackup(req, res) {
  try {
    const result = await BackupService.runCloudBackupNow(req.hospitalId, { trigger: 'manual' });
    res.json({ success: true, data: result, message: `Encrypted backup ${result.filename} synced to cloud log` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function getBackupHistory(req, res) {
  try {
    const logs = await all(
      `SELECT * FROM audit_logs WHERE hospital_id = ? AND resource = 'backups' ORDER BY created_at DESC LIMIT 30`,
      [req.hospitalId]
    );
    res.json({
      success: true,
      data: logs.map((l) => ({
        ...l,
        metadata: safeJsonParse(l.metadata, {})
      }))
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- LIVE QUEUE, TOKEN RESEND, FAMILY MEMBERS, FEEDBACK & REPORTS DELIVERY CONTROLLERS ---
async function getLiveQueueStatus(req, res) {
  try {
    const data = await AppointmentService.getLiveQueueStatus(req.hospitalId, {
      doctorId: req.query.doctor_id || '',
      date: req.query.date || ''
    });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function nextQueuePatient(req, res) {
  try {
    const result = await AppointmentService.nextQueuePatient(req.hospitalId, req.params.id);
    scheduleSavePersistentBackup();
    res.json({
      success: true,
      data: result,
      message: `Token #${result.currentToken} called into consultation${result.nearTurnAlert?.sent ? ` (alert sent to Token #${result.nearTurnAlert.targetTokenNum})` : ''}`
    });
  } catch (err) {
    res.status(err.statusCode || 400).json({ success: false, message: err.message });
  }
}

async function completeQueueAppointment(req, res) {
  try {
    const result = await AppointmentService.completeQueueAppointment(req.hospitalId, req.params.id);
    scheduleSavePersistentBackup();
    res.json({
      success: true,
      data: result,
      message: `Appointment Token #${result.currentToken} marked completed`
    });
  } catch (err) {
    res.status(err.statusCode || 400).json({ success: false, message: err.message });
  }
}

async function sendAppointmentTokenWhatsApp(req, res) {
  try {
    const result = await AppointmentService.sendTokenSlipWhatsApp(
      req.hospitalId,
      req.params.id,
      req.body?.phone || ''
    );
    res.json({
      success: true,
      data: result,
      message: result.success
        ? `Token #${result.tokenNumber} slip sent on WhatsApp!`
        : `Token #${result.tokenNumber} slip queued (WhatsApp currently offline)`
    });
  } catch (err) {
    res.status(err.statusCode || 400).json({ success: false, message: err.message });
  }
}

async function listFamilyMembers(req, res) {
  try {
    const members = await PatientService.listFamilyMembersByPhone(req.hospitalId, req.query.phone || '');
    res.json({ success: true, data: members });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function upsertFamilyMember(req, res) {
  try {
    const member = await PatientService.upsertFamilyMember(req.hospitalId, req.body || {});
    if (!member) return res.status(400).json({ success: false, message: 'Phone and member_name are required' });
    res.status(201).json({ success: true, data: member });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

async function listFeedbackLogs(req, res) {
  try {
    const statusFilter = req.query.status || '';
    let sql = `SELECT f.*, d.name AS doctor_name FROM feedback_logs f LEFT JOIN doctors d ON f.doctor_id = d.id WHERE f.hospital_id = ?`;
    const params = [req.hospitalId];
    if (statusFilter) {
      sql += ` AND f.status = ?`;
      params.push(statusFilter);
    }
    sql += ` ORDER BY f.created_at DESC LIMIT 100`;
    const rows = await all(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function resolveFeedbackLog(req, res) {
  try {
    await run(`UPDATE feedback_logs SET status = 'resolved' WHERE hospital_id = ? AND id = ?`, [req.hospitalId, req.params.id]);
    syncMemoryCache('feedback_logs');
    scheduleSavePersistentBackup();
    res.json({ success: true, message: 'Feedback marked resolved' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function uploadAndSendReport(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please attach a PDF or Image (JPG/PNG) report file.' });
    }
    const {
      patient_id = null,
      appointment_id = null,
      patient_name = '',
      phone = '',
      note = ''
    } = req.body || {};

    let resolvedPhone = String(phone || '').trim();
    let resolvedName = String(patient_name || '').trim();
    if ((!resolvedPhone || !resolvedName) && patient_id) {
      const pRow = await get(`SELECT * FROM patients WHERE hospital_id = ? AND id = ?`, [req.hospitalId, patient_id]).catch(() => null);
      if (pRow) {
        if (!resolvedPhone) resolvedPhone = pRow.phone || '';
        if (!resolvedName) resolvedName = pRow.name || '';
      }
    }

    if (!resolvedPhone) {
      return res.status(400).json({ success: false, message: 'Patient WhatsApp phone number is required to send report.' });
    }

    const displayName = resolvedName || 'Patient';
    const fileBuffer = fs.readFileSync(req.file.path);
    const mimeType = req.file.mimetype || (req.file.originalname.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
    const caption = `Namaste ${displayName} ji, aapki Vardan Hospital ki report/prescription attach hai. Kripya doctor ko dikhane ya record ke liye save rakhein.${note ? `\n\nNote: ${note}` : ''}`;

    const id = 'rep_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const isImage = mimeType.startsWith('image/');

    let waRes;
    try {
      waRes = isImage
        ? await WhatsAppService.sendImageMessage(resolvedPhone, fileBuffer, caption, {
            hospitalId: req.hospitalId,
            patientId: patient_id || null,
            mimeType,
            source: 'report_delivery'
          })
        : await WhatsAppService.sendDocumentMessage(
            resolvedPhone,
            fileBuffer,
            req.file.originalname,
            mimeType,
            caption,
            {
              hospitalId: req.hospitalId,
              patientId: patient_id || null,
              source: 'report_delivery'
            }
          );
    } catch (waErr) {
      waRes = { success: false, status: 'failed', error: waErr.message };
    }

    const sentStatus = waRes?.success ? 'sent' : waRes?.status === 'queued' || waRes?.queued ? 'queued' : 'failed';
    const sentAt = waRes?.success ? AppointmentService.getKolkataTimestampIso() : null;
    const relativePath = path.relative(path.resolve(__dirname, '../..'), req.file.path).replace(/\\/g, '/');

    await run(
      `INSERT INTO reports_delivery (id, hospital_id, patient_id, appointment_id, phone, file_name, file_path, mime_type, sent_status, sent_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.hospitalId, patient_id || null, appointment_id || null, resolvedPhone, req.file.originalname, relativePath, mimeType, sentStatus, sentAt]
    );
    syncMemoryCache('reports_delivery');
    scheduleSavePersistentBackup();

    const record = await get(`SELECT * FROM reports_delivery WHERE id = ?`, [id]);
    res.status(201).json({
      success: true,
      data: record,
      whatsapp: waRes,
      message: sentStatus === 'sent'
        ? `Report "${req.file.originalname}" uploaded and sent to ${resolvedPhone} on WhatsApp!`
        : `Report "${req.file.originalname}" saved and queued (WhatsApp currently offline).`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function listReportDeliveries(req, res) {
  try {
    const { patient_id, phone } = req.query || {};
    let sql = `SELECT * FROM reports_delivery WHERE hospital_id = ?`;
    const params = [req.hospitalId];
    if (patient_id) {
      sql += ` AND patient_id = ?`;
      params.push(patient_id);
    }
    if (phone) {
      const digits = String(phone).replace(/[^\d]/g, '').slice(-10);
      if (digits) {
        sql += ` AND phone LIKE ?`;
        params.push(`%${digits}%`);
      }
    }
    sql += ` ORDER BY created_at DESC LIMIT 100`;
    const rows = await all(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function resendReportDelivery(req, res) {
  try {
    const record = await get(`SELECT * FROM reports_delivery WHERE hospital_id = ? AND id = ?`, [req.hospitalId, req.params.id]);
    if (!record) return res.status(404).json({ success: false, message: 'Report record not found' });

    const fullPath = path.isAbsolute(record.file_path)
      ? record.file_path
      : path.resolve(__dirname, '../..', record.file_path);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: 'Report file not found on server' });
    }

    const fileBuffer = fs.readFileSync(fullPath);
    const caption = `Namaste ji, aapki Vardan Hospital ki report/prescription attach hai. Kripya doctor ko dikhane ya record ke liye save rakhein.`;
    const isImage = String(record.mime_type || '').startsWith('image/');
    const waRes = isImage
      ? await WhatsAppService.sendImageMessage(record.phone, fileBuffer, caption, {
          hospitalId: req.hospitalId,
          patientId: record.patient_id,
          mimeType: record.mime_type
        })
      : await WhatsAppService.sendDocumentMessage(
          record.phone,
          fileBuffer,
          record.file_name,
          record.mime_type,
          caption,
          { hospitalId: req.hospitalId, patientId: record.patient_id }
        );

    const nextStatus = waRes?.success ? 'sent' : waRes?.status === 'queued' || waRes?.queued ? 'queued' : 'failed';
    const nextSentAt = waRes?.success ? AppointmentService.getKolkataTimestampIso() : record.sent_at;
    await run(
      `UPDATE reports_delivery SET sent_status = ?, sent_at = ? WHERE id = ?`,
      [nextStatus, nextSentAt, record.id]
    );
    syncMemoryCache('reports_delivery');
    scheduleSavePersistentBackup();

    res.json({
      success: true,
      data: { ...record, sent_status: nextStatus, sent_at: nextSentAt },
      message: nextStatus === 'sent' ? 'Report resent successfully!' : 'Report queued for WhatsApp delivery'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// --- MANUAL DATA MANAGEMENT & SELECTIVE DELETE (ADMIN ONLY) ---
async function countTableRows(table, hospitalId, extraWhere = '') {
  try {
    const sql = extraWhere
      ? `SELECT count(*) as c FROM "${table}" WHERE hospital_id = ? AND ${extraWhere}`
      : `SELECT count(*) as c FROM "${table}" WHERE hospital_id = ?`;
    const row = await get(sql, [hospitalId]);
    return Number(row?.c || 0);
  } catch (e) {
    return 0;
  }
}

async function setHospitalManualClearFlag(hospitalId, key, val) {
  try {
    const hRow = await get('SELECT settings FROM hospitals WHERE id = ?', [hospitalId]);
    const settings = safeJsonParse(hRow?.settings, {});
    settings.manual_clears = { ...(settings.manual_clears || {}), [key]: Boolean(val) };
    await run('UPDATE hospitals SET settings = ? WHERE id = ?', [JSON.stringify(settings), hospitalId]);
  } catch (e) {}
}

async function buildDataSummaryPayload(hospitalId) {
  const [
    patients, familyMembers, appointments, prescriptions, followups,
    bills, payments, expenses, pharmacyItems, pharmacySales,
    bedAllocations, ipdDischarges, emergencyCases, labOrders, radOrders,
    reportsDelivery, feedbackLogs, messages, handoffs, campaigns,
    doctors, faqs, staff, extraUsers, consentLogs, auditLogs
  ] = await Promise.all([
    countTableRows('patients', hospitalId),
    countTableRows('family_members', hospitalId),
    countTableRows('appointments', hospitalId),
    countTableRows('prescriptions', hospitalId),
    countTableRows('followups', hospitalId),
    countTableRows('bills', hospitalId),
    countTableRows('payments', hospitalId),
    countTableRows('expenses', hospitalId),
    countTableRows('pharmacy_items', hospitalId),
    countTableRows('pharmacy_sales', hospitalId),
    countTableRows('bed_allocations', hospitalId),
    countTableRows('ipd_discharges', hospitalId),
    countTableRows('emergency_cases', hospitalId),
    countTableRows('lab_orders', hospitalId),
    countTableRows('radiology_orders', hospitalId),
    countTableRows('reports_delivery', hospitalId),
    countTableRows('feedback_logs', hospitalId),
    countTableRows('messages', hospitalId),
    countTableRows('human_handoffs', hospitalId),
    countTableRows('campaigns', hospitalId),
    countTableRows('doctors', hospitalId),
    countTableRows('faqs', hospitalId),
    countTableRows('staff', hospitalId),
    countTableRows('users', hospitalId, "id != 'usr_hosp_admin' AND LOWER(email) != 'vardan'"),
    countTableRows('consent_logs', hospitalId),
    countTableRows('audit_logs', hospitalId)
  ]);

  let waAuthKeys = 0;
  try {
    const authRow = await get('SELECT count(*) as c FROM whatsapp_auth');
    waAuthKeys = Number(authRow?.c || 0);
  } catch (e) {}

  const cloudStatus = CloudSync.getCloudStatus();

  return {
    counts: {
      patients,
      family_members: familyMembers,
      appointments,
      prescriptions,
      followups,
      billing: bills + payments,
      bills,
      payments,
      expenses,
      pharmacy: pharmacyItems + pharmacySales,
      ipd: bedAllocations + ipdDischarges,
      emergency: emergencyCases,
      diagnostics: labOrders + radOrders,
      reports: reportsDelivery,
      feedback: feedbackLogs,
      whatsapp_history: messages + handoffs + campaigns,
      doctors,
      faqs,
      staff: staff + extraUsers,
      logs: consentLogs + auditLogs,
      whatsapp_auth_keys: waAuthKeys
    },
    persistence: {
      dbPath,
      backupFile: BACKUP_FILE,
      persistentDir: persistentDataDir || null,
      pgConfigured: cloudStatus.pgConfigured,
      pgConnected: cloudStatus.pgConnected,
      appsScriptConfigured: cloudStatus.appsScriptConfigured,
      appsScriptConnected: cloudStatus.appsScriptConnected,
      appsScriptLastError: cloudStatus.appsScriptLastError,
      isEphemeralCloudWarning:
        !cloudStatus.pgConfigured &&
        !cloudStatus.appsScriptConfigured &&
        !persistentDataDir &&
        process.env.NODE_ENV === 'production'
    }
  };
}

async function getDataManagementSummary(req, res) {
  try {
    const payload = await buildDataSummaryPayload(req.hospitalId);
    res.json({ success: true, data: payload });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function deleteCategoryData(req, res) {
  try {
    const hospitalId = req.hospitalId;
    const category = String(req.params.category || '').trim().toLowerCase();
    const includeDoctors = req.query.includeDoctors === 'true' || req.body?.includeDoctors === true;

    const removeCategory = async (cat) => {
      switch (cat) {
        case 'patients':
          await run('DELETE FROM family_members WHERE hospital_id = ?', [hospitalId]);
          await run('DELETE FROM patients WHERE hospital_id = ?', [hospitalId]);
          return 'Patients & Family Profiles';
        case 'appointments':
          await run('DELETE FROM appointments WHERE hospital_id = ?', [hospitalId]);
          return 'Appointments & OPD Queue';
        case 'prescriptions':
          await run('DELETE FROM prescriptions WHERE hospital_id = ?', [hospitalId]);
          return 'Digital Prescriptions (Rx)';
        case 'followups':
          await run('DELETE FROM followups WHERE hospital_id = ?', [hospitalId]);
          return 'Patient Follow-ups';
        case 'billing':
          await run('DELETE FROM payments WHERE hospital_id = ?', [hospitalId]);
          await run('DELETE FROM bills WHERE hospital_id = ?', [hospitalId]);
          return 'Billing Invoices & Payments';
        case 'expenses':
          await run('DELETE FROM expenses WHERE hospital_id = ?', [hospitalId]);
          return 'Hospital Expenses';
        case 'pharmacy':
          await run('DELETE FROM pharmacy_sales WHERE hospital_id = ?', [hospitalId]);
          await run('DELETE FROM pharmacy_items WHERE hospital_id = ?', [hospitalId]);
          return 'Pharmacy Stock & Sales';
        case 'ipd':
          await run('DELETE FROM bed_allocations WHERE hospital_id = ?', [hospitalId]);
          await run('DELETE FROM ipd_discharges WHERE hospital_id = ?', [hospitalId]);
          await run(
            `UPDATE beds SET status = 'available', is_occupied = 0, patient_id = NULL, patient_name = NULL, patient_phone = NULL, allocated_at = NULL, expected_discharge = NULL, notes = NULL WHERE hospital_id = ?`,
            [hospitalId]
          );
          return 'IPD Bed Allocations & Discharges (All Beds Reset Available)';
        case 'emergency':
          await run('DELETE FROM emergency_cases WHERE hospital_id = ?', [hospitalId]);
          return 'Emergency (EPD) Cases';
        case 'diagnostics':
          await run('DELETE FROM lab_orders WHERE hospital_id = ?', [hospitalId]);
          await run('DELETE FROM radiology_orders WHERE hospital_id = ?', [hospitalId]);
          return 'Lab & Radiology Orders';
        case 'reports': {
          const reps = await all('SELECT file_path FROM reports_delivery WHERE hospital_id = ?', [hospitalId]).catch(() => []);
          for (const r of reps) {
            if (!r.file_path) continue;
            const fullP = path.isAbsolute(r.file_path) ? r.file_path : path.resolve(__dirname, '../..', r.file_path);
            if (fs.existsSync(fullP)) {
              try { fs.unlinkSync(fullP); } catch (e) {}
            }
          }
          await run('DELETE FROM reports_delivery WHERE hospital_id = ?', [hospitalId]);
          return 'Uploaded Report Deliveries';
        }
        case 'feedback':
          await run('DELETE FROM feedback_logs WHERE hospital_id = ?', [hospitalId]);
          return 'Patient Feedback Logs';
        case 'whatsapp_history':
          await run('DELETE FROM messages WHERE hospital_id = ?', [hospitalId]);
          await run('DELETE FROM human_handoffs WHERE hospital_id = ?', [hospitalId]);
          await run('DELETE FROM campaign_recipients WHERE hospital_id = ?', [hospitalId]);
          await run('DELETE FROM campaigns WHERE hospital_id = ?', [hospitalId]);
          await run('DELETE FROM wa_outbound_queue WHERE hospital_id = ?', [hospitalId]);
          await run('DELETE FROM conversations WHERE hospital_id = ?', [hospitalId]);
          return 'WhatsApp Chats, Campaigns & Handoffs';
        case 'doctors':
          await run('DELETE FROM doctors WHERE hospital_id = ?', [hospitalId]);
          await setHospitalManualClearFlag(hospitalId, 'doctors', true);
          return 'Doctors Roster';
        case 'faqs':
          await run('DELETE FROM suggested_faqs WHERE hospital_id = ?', [hospitalId]);
          await run('DELETE FROM faqs WHERE hospital_id = ?', [hospitalId]);
          await setHospitalManualClearFlag(hospitalId, 'faqs', true);
          return 'Hospital FAQs';
        case 'staff':
          await run('DELETE FROM staff WHERE hospital_id = ?', [hospitalId]);
          await run("DELETE FROM users WHERE hospital_id = ? AND id != 'usr_hosp_admin' AND LOWER(email) != 'vardan'", [hospitalId]);
          return 'Staff Roster & Non-Admin Logins';
        case 'logs':
          await run('DELETE FROM consent_logs WHERE hospital_id = ?', [hospitalId]);
          await run('DELETE FROM audit_logs WHERE hospital_id = ?', [hospitalId]);
          return 'Consent & Audit Logs';
        case 'whatsapp_session':
          await WhatsAppService.disconnectSession();
          return 'WhatsApp Linked Session';
        default:
          return null;
      }
    };

    let deletedLabel = '';
    if (category === 'all') {
      const cats = [
        'patients', 'appointments', 'prescriptions', 'followups', 'billing',
        'expenses', 'pharmacy', 'ipd', 'emergency', 'diagnostics',
        'reports', 'feedback', 'whatsapp_history', 'staff', 'logs'
      ];
      if (includeDoctors) cats.push('doctors', 'faqs');
      for (const c of cats) {
        await removeCategory(c);
      }
      deletedLabel = includeDoctors
        ? 'All Operational Data, Doctors & FAQs (Admin Login & WhatsApp Session Kept)'
        : 'All Operational Hospital Data (Doctors, Admin Login & WhatsApp Session Kept)';
    } else {
      deletedLabel = await removeCategory(category);
      if (!deletedLabel) {
        return res.status(400).json({ success: false, message: `Unknown data category: ${category}` });
      }
    }

    syncMemoryCache();
    await run('PRAGMA wal_checkpoint(TRUNCATE);').catch(() => {});
    await savePersistentBackup({ immediate: true, manualReset: category === 'all' });

    const summary = await buildDataSummaryPayload(hospitalId);
    res.json({
      success: true,
      data: summary,
      message: `${deletedLabel} permanently deleted!`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function restoreDefaultData(req, res) {
  try {
    const hospitalId = req.hospitalId;
    const target = String(req.body?.target || 'all').toLowerCase();
    if (target === 'doctors' || target === 'all') {
      await setHospitalManualClearFlag(hospitalId, 'doctors', false);
    }
    if (target === 'faqs' || target === 'all') {
      await setHospitalManualClearFlag(hospitalId, 'faqs', false);
    }
    if (target === 'beds' || target === 'all') {
      await setHospitalManualClearFlag(hospitalId, 'beds', false);
    }
    await run('PRAGMA wal_checkpoint(TRUNCATE);').catch(() => {});
    await savePersistentBackup({ immediate: true, clearManualReset: true });
    const { bootstrapDatabase } = require('../db/bootstrap');
    await bootstrapDatabase();
    const summary = await buildDataSummaryPayload(hospitalId);
    res.json({
      success: true,
      data: summary,
      message: 'Default Vardan Hospital doctors/FAQs/beds restored cleanly!'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

module.exports = {
  getDbDiagnostics,
  login,
  getWhatsAppStatus,
  getWhatsAppQuota,
  listWhatsAppMessages,
  sendWhatsAppMessage,
  flushWhatsAppQueue,
  generateWhatsAppQR,
  generateWhatsAppPairingCode,
  connectWhatsAppSession,
  disconnectWhatsAppSession,
  listPatients,
  createPatient,
  getPatientProfile,
  deletePatient,
  listDoctors,
  createDoctor,
  updateDoctor,
  deleteDoctor,
  getAvailableSlots,
  listAppointments,
  bookAppointment,
  runAppointmentReminders,
  updateAppointmentStatus,
  listFollowups,
  createFollowup,
  updateFollowup,
  requestPrescriptionFollowup,
  triggerFollowupReminder,
  previewImport,
  confirmImport,
  getGoogleConnection,
  syncGoogleSheets,
  listCampaigns,
  getCampaignDetails,
  createCampaign,
  dispatchCampaign,
  pauseCampaign,
  resumeCampaign,
  getPendingCampaignBatch,
  getHandoffQueue,
  resolveHandoff,
  getSystemHealth,
  getDashboardSummary,
  getReportsSummary,
  listHospitals,
  getAuditLogs,
  testWhatsAppChat,
  listFaqs,
  createFaq,
  updateFaq,
  deleteFaq,
  listSuggestedFaqs,
  approveSuggestedFaq,
  rejectSuggestedFaq,
  listWards,
  createWard,
  updateWard,
  deleteWard,
  listBeds,
  createBed,
  deleteBed,
  allocateBed,
  dischargeBed,
  listEmergencyCases,
  createEmergencyCase,
  updateEmergencyCase,
  listBills,
  createBill,
  recordPayment,
  listPayments,
  listLabTests,
  listLabOrders,
  createLabOrder,
  updateLabOrder,
  listRadiologyOrders,
  createRadiologyOrder,
  updateRadiologyOrder,
  listExpenses,
  createExpense,
  deleteExpense,
  listStaff,
  createStaff,
  updateStaff,
  deleteStaff,
  getHelpDeskInfo,
  redirectSupportWhatsApp,
  reportHelpDeskIssue,
  sendTestAlert,
  sendWhatsAppVoiceNote,
  globalSearch,
  listIpdDischarges,
  listPrescriptions,
  createPrescription,
  ocrPrescriptionImage,
  sendPrescriptionWhatsApp,
  listPharmacyItems,
  getPharmacyAlerts,
  upsertPharmacyItem,
  deletePharmacyItem,
  listPharmacySales,
  createPharmacySale,
  createPharmacySaleFromRx,
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  getHospitalSettings,
  updateHospitalSettings,
  getPushVapidKey,
  subscribePush,
  unsubscribePush,
  sendTestPush,
  listConsentLogs,
  updatePatientConsent,
  exportBackup,
  runCloudBackup,
  getBackupHistory,
  getLiveQueueStatus,
  nextQueuePatient,
  completeQueueAppointment,
  sendAppointmentTokenWhatsApp,
  listFamilyMembers,
  upsertFamilyMember,
  listFeedbackLogs,
  resolveFeedbackLog,
  uploadAndSendReport,
  listReportDeliveries,
  resendReportDelivery,
  getDataManagementSummary,
  deleteCategoryData,
  restoreDefaultData
};
