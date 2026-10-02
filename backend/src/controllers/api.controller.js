const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { JWT_SECRET } = require('../middleware/auth.middleware');
const { mockDb } = require('../db');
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

// --- AUTH CONTROLLERS ---
async function login(req, res) {
  const { email, password } = req.body;
  
  let user = mockDb.users.find(u => u.email === email);
  if (!user && (email === 'admin@techhanuhospital.com' || email === 'superadmin@techhanu.com')) {
    user = {
      id: email === 'superadmin@techhanu.com' ? 'usr_super_admin' : 'usr_hosp_admin',
      hospital_id: 'hosp_techhanu_001',
      name: email === 'superadmin@techhanu.com' ? 'Super Admin' : 'Dr. Rajesh Verma',
      email,
      role: email === 'superadmin@techhanu.com' ? 'SUPER_ADMIN' : 'HOSPITAL_ADMIN'
    };
  }

  if (!user) {
    return res.status(401).json({ success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } });
  }

  const token = jwt.sign(
    { id: user.id, hospital_id: user.hospital_id, email: user.email, role: user.role, name: user.name },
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
        role: user.role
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

async function generateWhatsAppQR(req, res) {
  const qr = await WhatsAppService.generateQRCode();
  res.json(qr);
}

async function generateWhatsAppPairingCode(req, res) {
  const { phone } = req.body;
  if (!phone) {
    return res.status(400).json({ success: false, message: 'Phone number is required' });
  }
  const pairing = await WhatsAppService.generatePairingCode(phone);
  res.json(pairing);
}

async function connectWhatsAppSession(req, res) {
  const { phone } = req.body;
  const conn = await WhatsAppService.connectSession(phone);
  await AuditService.logAction(req.hospitalId, { userId: req.user?.id, action: 'WHATSAPP_CONNECT', resource: 'whatsapp', resourceId: conn.session?.connectedPhone });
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
  const replyText = await ConversationManager.processIncomingMessage(req.hospitalId || 'hosp_techhanu_001', phone, text);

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

// --- DOCTOR CONTROLLERS ---
async function listDoctors(req, res) {
  const doctors = await DoctorService.listDoctors(req.hospitalId, req.query);
  res.json({ success: true, data: doctors });
}

async function createDoctor(req, res) {
  const doc = await DoctorService.createDoctor(req.hospitalId, req.body);
  await AuditService.logAction(req.hospitalId, { userId: req.user?.id, action: 'DOCTOR_CREATE', resource: 'doctors', resourceId: doc.id });
  res.status(201).json({ success: true, data: doc, message: 'Doctor added successfully' });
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
  const { doctor_id, date } = req.query;
  const slots = await AppointmentService.getAvailableSlots(req.hospitalId, doctor_id, date);
  res.json({ success: true, data: slots });
}

async function listAppointments(req, res) {
  const appointments = await AppointmentService.listAppointments(req.hospitalId, req.query);
  res.json({ success: true, data: appointments });
}

async function bookAppointment(req, res) {
  const apt = await AppointmentService.bookAppointment(req.hospitalId, req.body);
  await AuditService.logAction(req.hospitalId, { userId: req.user?.id, action: 'APPOINTMENT_CREATE', resource: 'appointments', resourceId: apt.id });
  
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

  res.status(201).json({ success: true, data: apt, message: 'Appointment booked successfully' });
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
  const campaigns = mockDb.campaigns.filter(c => c.hospital_id === req.hospitalId);
  res.json({ success: true, data: campaigns });
}

async function createCampaign(req, res) {
  const campaign = await CampaignService.createCampaign(req.hospitalId, req.body);
  res.status(201).json({ success: true, data: campaign });
}

async function dispatchCampaign(req, res) {
  const result = await CampaignService.dispatchCampaign(req.hospitalId, req.params.id);
  await AuditService.logAction(req.hospitalId, { userId: req.user?.id, action: 'CAMPAIGN_DISPATCH', resource: 'campaigns', resourceId: req.params.id });
  res.json({ success: true, data: result, message: 'Campaign dispatched successfully' });
}

// --- MESSAGES & HUMAN HANDOFF CONTROLLERS ---
async function getHandoffQueue(req, res) {
  const queue = await HandoffService.listHandoffQueue(req.hospitalId, req.query.status);
  res.json({ success: true, data: queue });
}

async function resolveHandoff(req, res) {
  const result = await HandoffService.resolveHandoff(req.hospitalId, req.params.id);
  res.json({ success: true, data: result, message: 'Human handoff resolved. AI auto-reply resumed.' });
}

// --- HEALTH & REPORTS CONTROLLERS ---
async function getSystemHealth(req, res) {
  const health = await HealthService.getSystemHealth();
  res.json({ success: true, data: health });
}

async function getDashboardSummary(req, res) {
  const totalPatients = mockDb.patients.filter(p => p.hospital_id === req.hospitalId).length;
  const todayStr = new Date().toISOString().split('T')[0];
  const todayAppointments = mockDb.appointments.filter(a => a.hospital_id === req.hospitalId && a.appointment_date === todayStr);
  const pendingFollowups = mockDb.followups.filter(f => f.hospital_id === req.hospitalId && f.status === 'scheduled');

  res.json({
    success: true,
    data: {
      metrics: {
        totalPatients,
        todayAppointmentsCount: todayAppointments.length,
        pendingFollowupsCount: pendingFollowups.length,
        messagesSentToday: (mockDb.messages || []).length
      },
      todayAppointments,
      pendingFollowups: pendingFollowups.slice(0, 5),
      recentMessages: (mockDb.messages || []).slice(0, 5),
      systemStatus: 'CONNECTED'
    }
  });
}

async function getReportsSummary(req, res) {
  const hospitalId = req.hospitalId || 'hosp_techhanu_001';
  
  // Real Patient Stats
  const hospitalPatients = mockDb.patients.filter(p => p.hospital_id === hospitalId);
  const totalPatients = hospitalPatients.length;
  
  const now = new Date();
  const currentMonthYear = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const newPatientsThisMonth = hospitalPatients.filter(p => p.created_at && p.created_at.startsWith(currentMonthYear)).length;
  
  // Real Appointment Stats
  const hospitalAppointments = mockDb.appointments.filter(a => a.hospital_id === hospitalId);
  const totalAppointments = hospitalAppointments.length;
  const completedAppointments = hospitalAppointments.filter(a => a.status === 'completed' || a.status === 'confirmed').length;
  const fulfillmentRate = totalAppointments > 0 ? Math.round((completedAppointments / totalAppointments) * 100) : 100;
  
  // Real Follow-up Stats
  const hospitalFollowups = mockDb.followups.filter(f => f.hospital_id === hospitalId);
  const totalFollowups = hospitalFollowups.length;
  const completedFollowups = hospitalFollowups.filter(f => f.status === 'completed').length;
  const followupResponseRate = totalFollowups > 0 ? Math.round((completedFollowups / totalFollowups) * 100) : 100;

  // Real Messages Stats
  const hospitalMessages = (mockDb.messages || []).filter(m => m.hospital_id === hospitalId);
  const totalMessages = hospitalMessages.length;

  // Real Appointments by Department
  const doctors = mockDb.doctors.filter(d => d.hospital_id === hospitalId);
  const deptCounts = {};
  
  doctors.forEach(doc => {
    const dept = doc.department || doc.specialty || 'General Medicine';
    if (!deptCounts[dept]) deptCounts[dept] = 0;
  });

  if (Object.keys(deptCounts).length === 0) {
    deptCounts['General Medicine'] = 0;
    deptCounts['Neurology'] = 0;
    deptCounts['Emergency Care'] = 0;
  }

  hospitalAppointments.forEach(app => {
    const doc = doctors.find(d => d.id === app.doctor_id);
    const dept = doc ? (doc.department || doc.specialty || 'General Medicine') : 'General Medicine';
    deptCounts[dept] = (deptCounts[dept] || 0) + 1;
  });

  const maxDeptCount = Math.max(...Object.values(deptCounts), 1);
  const appointmentsByDepartment = Object.keys(deptCounts).map(dept => ({
    dept,
    count: deptCounts[dept],
    percent: Math.round((deptCounts[dept] / maxDeptCount) * 100)
  }));

  // Real Monthly Patient Registration Trend (last 5 months)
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
      fulfillmentRate,
      totalPatients,
      newPatientsThisMonth,
      totalFollowups,
      followupResponseRate,
      totalMessages,
      appointmentsByDepartment,
      monthlyPatientRegistrationTrend: monthlyTrend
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

module.exports = {
  login,
  getWhatsAppStatus,
  generateWhatsAppQR,
  generateWhatsAppPairingCode,
  connectWhatsAppSession,
  disconnectWhatsAppSession,
  listPatients,
  createPatient,
  getPatientProfile,
  listDoctors,
  createDoctor,
  updateDoctor,
  deleteDoctor,
  getAvailableSlots,
  listAppointments,
  bookAppointment,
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
  createCampaign,
  dispatchCampaign,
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
  rejectSuggestedFaq
};
