const express = require('express');
const router = express.Router();
const controller = require('../controllers/api.controller');
const webhookController = require('../controllers/webhook.controller');
const { authenticateToken, requireRole, denyRoles, ROLES } = require('../middleware/auth.middleware');
const { enforceTenantScope } = require('../middleware/tenant.middleware');
const { validateWebhook } = require('../middleware/error.middleware');

// Sliding-window rate limiter for login attempts (25 requests / 15 min per IP)
const loginAttempts = new Map();
function loginRateLimiter(req, res, next) {
  if (process.env.NODE_ENV === 'test') return next();
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const recent = (loginAttempts.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 25) {
    return res.status(429).json({
      success: false,
      error: { code: 'TOO_MANY_REQUESTS', message: 'Too many login attempts. Try again later.' }
    });
  }
  recent.push(now);
  loginAttempts.set(ip, recent);
  next();
}

// Public Auth, Webhooks, Health Ping, Diagnostics & Support Redirect
router.get('/health-check', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});
router.get('/db-diagnostics', controller.getDbDiagnostics);
router.post('/auth/login', loginRateLimiter, controller.login);
router.post('/webhooks/openwa', validateWebhook, webhookController.handleWhatsAppWebhook);
router.post('/webhooks/n8n', validateWebhook, webhookController.handleWhatsAppWebhook);
router.get('/helpdesk/whatsapp-redirect', controller.redirectSupportWhatsApp);

// Protected API Routes (Authenticated + Tenant Scoped)
router.use(authenticateToken);
router.use(enforceTenantScope);

// WhatsApp Gateway Session Management, Messaging & Anti-Ban Quota
router.get('/whatsapp/status', controller.getWhatsAppStatus);
router.get('/whatsapp/quota', controller.getWhatsAppQuota);
router.get('/whatsapp/messages', controller.listWhatsAppMessages);
router.post('/whatsapp/send', denyRoles(ROLES.LAB_TECH), controller.sendWhatsAppMessage);
router.post('/whatsapp/send-voice', denyRoles(ROLES.LAB_TECH), controller.sendWhatsAppVoiceNote);
router.post('/whatsapp/flush-queue', denyRoles(ROLES.LAB_TECH), controller.flushWhatsAppQueue);
router.post('/whatsapp/qr/generate', requireRole(ROLES.HOSPITAL_ADMIN, ROLES.RECEPTIONIST), controller.generateWhatsAppQR);
router.post('/whatsapp/pairing/generate', requireRole(ROLES.HOSPITAL_ADMIN, ROLES.RECEPTIONIST), controller.generateWhatsAppPairingCode);
router.post('/whatsapp/connect', requireRole(ROLES.HOSPITAL_ADMIN, ROLES.RECEPTIONIST), controller.connectWhatsAppSession);
router.post('/whatsapp/disconnect', requireRole(ROLES.HOSPITAL_ADMIN), controller.disconnectWhatsAppSession);
router.post('/whatsapp/test-chat', controller.testWhatsAppChat);

// Dashboard Summary, Global Search, Health & Reports
router.get('/search', controller.globalSearch);
router.get('/dashboard/summary', controller.getDashboardSummary);
router.get('/reports/summary', denyRoles(ROLES.LAB_TECH), controller.getReportsSummary);
router.get('/health', controller.getSystemHealth);

// Patients (specific /patients/family routes must precede /patients/:id)
router.get('/patients/family', controller.listFamilyMembers);
router.post('/patients/family', denyRoles(ROLES.LAB_TECH), controller.upsertFamilyMember);
router.get('/patients', controller.listPatients);
router.post('/patients', denyRoles(ROLES.LAB_TECH), controller.createPatient);
router.get('/patients/:id', controller.getPatientProfile);
router.delete('/patients/:id', requireRole(ROLES.HOSPITAL_ADMIN), controller.deletePatient);

// Doctors
router.get('/doctors', controller.listDoctors);
router.post('/doctors', requireRole(ROLES.HOSPITAL_ADMIN), controller.createDoctor);
router.put('/doctors/:id', requireRole(ROLES.HOSPITAL_ADMIN), controller.updateDoctor);
router.delete('/doctors/:id', requireRole(ROLES.HOSPITAL_ADMIN), controller.deleteDoctor);

// Appointments & Live Token Queue
router.get('/queue/live', controller.getLiveQueueStatus);
router.get('/appointments/slots', controller.getAvailableSlots);
router.get('/appointments', denyRoles(ROLES.LAB_TECH), controller.listAppointments);
router.post('/appointments', denyRoles(ROLES.LAB_TECH), controller.bookAppointment);
router.post('/appointments/reminders/run', controller.runAppointmentReminders);
router.post('/appointments/:id/next', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.nextQueuePatient);
router.post('/appointments/:id/complete', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.completeQueueAppointment);
router.post('/appointments/:id/send-token', denyRoles(ROLES.LAB_TECH), controller.sendAppointmentTokenWhatsApp);
router.put('/appointments/:id/status', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.updateAppointmentStatus);

// Follow-ups
router.get('/followups', controller.listFollowups);
router.post('/followups', controller.createFollowup);
router.put('/followups/:id', controller.updateFollowup);
router.post('/followups/request-prescription', controller.requestPrescriptionFollowup);
router.post('/followups/:id/reminder', controller.triggerFollowupReminder);

const fs = require('fs');
const path = require('path');
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage() });
const { persistentDataDir } = require('../db');

const reportsUploadDir = persistentDataDir
  ? path.join(persistentDataDir, 'uploads', 'reports')
  : path.resolve(__dirname, '../../uploads/reports');
if (!fs.existsSync(reportsUploadDir)) {
  fs.mkdirSync(reportsUploadDir, { recursive: true });
}
const reportUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, reportsUploadDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.pdf';
      const safeBase = path.basename(file.originalname || 'report', ext).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
      cb(null, `${Date.now()}_${safeBase}${ext}`);
    }
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const allowedMimes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    const allowedExts = ['.pdf', '.jpg', '.jpeg', '.png'];
    if (allowedMimes.includes(file.mimetype) || allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, JPG, JPEG, or PNG files are allowed (max 15 MB).'));
    }
  }
});

// Imports & Google Sheets
router.post('/imports/preview', upload.single('file'), controller.previewImport);
router.post('/imports/:id/confirm', controller.confirmImport);
router.get('/google/connection', controller.getGoogleConnection);
router.post('/google/sync', controller.syncGoogleSheets);

// Campaigns & Messages
router.get('/campaigns/wa-quota', controller.getWhatsAppQuota);
router.get('/campaigns/pending-batch', controller.getPendingCampaignBatch);
router.get('/campaigns', controller.listCampaigns);
router.post('/campaigns', controller.createCampaign);
router.get('/campaigns/:id', controller.getCampaignDetails);
router.post('/campaigns/:id/dispatch', controller.dispatchCampaign);
router.post('/campaigns/:id/pause', controller.pauseCampaign);
router.post('/campaigns/:id/resume', controller.resumeCampaign);
router.get('/handoff/queue', controller.getHandoffQueue);
router.post('/handoff/:id/resolve', controller.resolveHandoff);

// FAQs Management
router.get('/faqs/suggested', controller.listSuggestedFaqs);
router.post('/faqs/suggested/:id/approve', controller.approveSuggestedFaq);
router.delete('/faqs/suggested/:id', controller.rejectSuggestedFaq);
router.get('/faqs', controller.listFaqs);
router.post('/faqs', controller.createFaq);
router.put('/faqs/:id', controller.updateFaq);
router.delete('/faqs/:id', controller.deleteFaq);

// Digital Prescriptions (Rx) & Photo OCR
router.get('/prescriptions', denyRoles(ROLES.LAB_TECH), controller.listPrescriptions);
router.post('/prescriptions', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.createPrescription);
router.post('/prescriptions/ocr', upload.single('image'), denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.ocrPrescriptionImage);
router.post('/prescriptions/:id/send-whatsapp', denyRoles(ROLES.LAB_TECH), controller.sendPrescriptionWhatsApp);

// Pharmacy / Medical Store Billing & Inventory
router.get('/pharmacy/items', denyRoles(ROLES.LAB_TECH), controller.listPharmacyItems);
router.get('/pharmacy/alerts', denyRoles(ROLES.LAB_TECH), controller.getPharmacyAlerts);
router.post('/pharmacy/items', requireRole(ROLES.HOSPITAL_ADMIN, ROLES.PHARMACIST), controller.upsertPharmacyItem);
router.put('/pharmacy/items/:id', requireRole(ROLES.HOSPITAL_ADMIN, ROLES.PHARMACIST), controller.upsertPharmacyItem);
router.delete('/pharmacy/items/:id', requireRole(ROLES.HOSPITAL_ADMIN, ROLES.PHARMACIST), controller.deletePharmacyItem);
router.get('/pharmacy/sales', denyRoles(ROLES.LAB_TECH, ROLES.DOCTOR), controller.listPharmacySales);
router.post('/pharmacy/sales', requireRole(ROLES.HOSPITAL_ADMIN, ROLES.PHARMACIST, ROLES.RECEPTIONIST), controller.createPharmacySale);
router.post('/pharmacy/sales/from-rx/:rxId', requireRole(ROLES.HOSPITAL_ADMIN, ROLES.PHARMACIST, ROLES.RECEPTIONIST), controller.createPharmacySaleFromRx);

// Bed & Ward Management & IPD Discharges
router.get('/wards', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.listWards);
router.post('/wards', requireRole(ROLES.HOSPITAL_ADMIN), controller.createWard);
router.put('/wards/:id', requireRole(ROLES.HOSPITAL_ADMIN), controller.updateWard);
router.delete('/wards/:id', requireRole(ROLES.HOSPITAL_ADMIN), controller.deleteWard);
router.get('/beds', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.listBeds);
router.post('/beds', requireRole(ROLES.HOSPITAL_ADMIN), controller.createBed);
router.delete('/beds/:id', requireRole(ROLES.HOSPITAL_ADMIN), controller.deleteBed);
router.post('/beds/allocate', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.allocateBed);
router.post('/beds/:id/discharge', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.dischargeBed);
router.get('/ipd/discharges', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.listIpdDischarges);

// Emergency Cases Management (EPD)
router.get('/emergency', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.listEmergencyCases);
router.post('/emergency', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.createEmergencyCase);
router.put('/emergency/:id', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.updateEmergencyCase);
router.get('/epd', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.listEmergencyCases);
router.post('/epd', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.createEmergencyCase);
router.put('/epd/:id', denyRoles(ROLES.LAB_TECH, ROLES.PHARMACIST), controller.updateEmergencyCase);

// Billing & Payments
router.get('/bills', denyRoles(ROLES.LAB_TECH), controller.listBills);
router.post('/bills', denyRoles(ROLES.LAB_TECH, ROLES.DOCTOR), controller.createBill);
router.post('/bills/:id/payments', denyRoles(ROLES.LAB_TECH, ROLES.DOCTOR), controller.recordPayment);
router.get('/payments', denyRoles(ROLES.LAB_TECH, ROLES.DOCTOR), controller.listPayments);

// Lab Tests & Radiology & Direct Report Delivery
router.get('/lab/tests', controller.listLabTests);
router.get('/lab/orders', denyRoles(ROLES.PHARMACIST), controller.listLabOrders);
router.post('/lab/orders', denyRoles(ROLES.PHARMACIST), controller.createLabOrder);
router.put('/lab/orders/:id', denyRoles(ROLES.PHARMACIST), controller.updateLabOrder);
router.get('/radiology/orders', denyRoles(ROLES.PHARMACIST), controller.listRadiologyOrders);
router.post('/radiology/orders', denyRoles(ROLES.PHARMACIST), controller.createRadiologyOrder);
router.put('/radiology/orders/:id', denyRoles(ROLES.PHARMACIST), controller.updateRadiologyOrder);
router.post('/reports/upload-send', denyRoles(ROLES.PHARMACIST), reportUpload.single('file'), controller.uploadAndSendReport);
router.get('/reports/deliveries', controller.listReportDeliveries);
router.post('/reports/deliveries/:id/resend', denyRoles(ROLES.PHARMACIST), controller.resendReportDelivery);

// Post-Visit Patient Feedback / Review Shield
router.get('/feedback', controller.listFeedbackLogs);
router.put('/feedback/:id/resolve', requireRole(ROLES.HOSPITAL_ADMIN, ROLES.RECEPTIONIST), controller.resolveFeedbackLog);

// Manual Data Management & Selective Delete (Hospital Admin only)
router.get('/admin/data-summary', requireRole(ROLES.HOSPITAL_ADMIN), controller.getDataManagementSummary);
router.delete('/admin/data/:category', requireRole(ROLES.HOSPITAL_ADMIN), controller.deleteCategoryData);
router.post('/admin/data/restore-defaults', requireRole(ROLES.HOSPITAL_ADMIN), controller.restoreDefaultData);

// Hospital Expenses (Receptionist & non-admins cannot delete expenses or audit finances)
router.get('/expenses', requireRole(ROLES.HOSPITAL_ADMIN, ROLES.RECEPTIONIST), controller.listExpenses);
router.post('/expenses', requireRole(ROLES.HOSPITAL_ADMIN, ROLES.RECEPTIONIST), controller.createExpense);
router.delete('/expenses/:id', requireRole(ROLES.HOSPITAL_ADMIN), controller.deleteExpense);

// Staff Management
router.get('/staff', requireRole(ROLES.HOSPITAL_ADMIN, ROLES.RECEPTIONIST, ROLES.DOCTOR), controller.listStaff);
router.post('/staff', requireRole(ROLES.HOSPITAL_ADMIN), controller.createStaff);
router.put('/staff/:id', requireRole(ROLES.HOSPITAL_ADMIN), controller.updateStaff);
router.delete('/staff/:id', requireRole(ROLES.HOSPITAL_ADMIN), controller.deleteStaff);

// RBAC Users & Hospital Settings (Admin only)
router.get('/users', requireRole(ROLES.HOSPITAL_ADMIN), controller.listUsers);
router.post('/users', requireRole(ROLES.HOSPITAL_ADMIN), controller.createUser);
router.put('/users/:id', requireRole(ROLES.HOSPITAL_ADMIN), controller.updateUser);
router.delete('/users/:id', requireRole(ROLES.HOSPITAL_ADMIN), controller.deleteUser);
router.get('/hospital/settings', controller.getHospitalSettings);
router.put('/hospital/settings', requireRole(ROLES.HOSPITAL_ADMIN), controller.updateHospitalSettings);

// Web Push Notifications
router.get('/push/vapid-public-key', controller.getPushVapidKey);
router.post('/push/subscribe', controller.subscribePush);
router.post('/push/unsubscribe', controller.unsubscribePush);
router.post('/push/test', controller.sendTestPush);

// DPDP Consent Logs & Daily Cloud Backups
router.get('/compliance/consent-logs', requireRole(ROLES.HOSPITAL_ADMIN, ROLES.RECEPTIONIST), controller.listConsentLogs);
router.post('/compliance/consent', requireRole(ROLES.HOSPITAL_ADMIN, ROLES.RECEPTIONIST), controller.updatePatientConsent);
router.get('/backups/export', requireRole(ROLES.HOSPITAL_ADMIN), controller.exportBackup);
router.post('/backups/run', requireRole(ROLES.HOSPITAL_ADMIN), controller.runCloudBackup);
router.get('/backups/history', requireRole(ROLES.HOSPITAL_ADMIN), controller.getBackupHistory);

// Super Admin & Logs
router.get('/admin/hospitals', requireRole(ROLES.SUPER_ADMIN), controller.listHospitals);
router.get('/admin/audit-logs', requireRole(ROLES.HOSPITAL_ADMIN), controller.getAuditLogs);

// Help Desk & Problem Alerts
router.get('/helpdesk/info', controller.getHelpDeskInfo);
router.post('/helpdesk/report', controller.reportHelpDeskIssue);
router.post('/helpdesk/test-alert', controller.sendTestAlert);

module.exports = router;
