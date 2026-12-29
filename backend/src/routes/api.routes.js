const express = require('express');
const router = express.Router();
const controller = require('../controllers/api.controller');
const webhookController = require('../controllers/webhook.controller');
const { authenticateToken, requireRole } = require('../middleware/auth.middleware');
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

// Public Auth, Webhooks, Diagnostics & Support Redirect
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
router.post('/whatsapp/send', controller.sendWhatsAppMessage);
router.post('/whatsapp/flush-queue', controller.flushWhatsAppQueue);
router.post('/whatsapp/qr/generate', controller.generateWhatsAppQR);
router.post('/whatsapp/pairing/generate', controller.generateWhatsAppPairingCode);
router.post('/whatsapp/connect', controller.connectWhatsAppSession);
router.post('/whatsapp/disconnect', controller.disconnectWhatsAppSession);
router.post('/whatsapp/test-chat', controller.testWhatsAppChat);

// Dashboard Summary & Health & Reports
router.get('/dashboard/summary', controller.getDashboardSummary);
router.get('/reports/summary', controller.getReportsSummary);
router.get('/health', controller.getSystemHealth);

// Patients
router.get('/patients', controller.listPatients);
router.post('/patients', controller.createPatient);
router.get('/patients/:id', controller.getPatientProfile);
router.delete('/patients/:id', controller.deletePatient);

// Doctors
router.get('/doctors', controller.listDoctors);
router.post('/doctors', controller.createDoctor);
router.put('/doctors/:id', controller.updateDoctor);
router.delete('/doctors/:id', controller.deleteDoctor);

// Appointments
router.get('/appointments/slots', controller.getAvailableSlots);
router.get('/appointments', controller.listAppointments);
router.post('/appointments', controller.bookAppointment);
router.post('/appointments/reminders/run', controller.runAppointmentReminders);
router.put('/appointments/:id/status', controller.updateAppointmentStatus);

// Follow-ups
router.get('/followups', controller.listFollowups);
router.post('/followups', controller.createFollowup);
router.put('/followups/:id', controller.updateFollowup);
router.post('/followups/request-prescription', controller.requestPrescriptionFollowup);
router.post('/followups/:id/reminder', controller.triggerFollowupReminder);

const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage() });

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

// Bed & Ward Management
router.get('/wards', controller.listWards);
router.post('/wards', controller.createWard);
router.put('/wards/:id', controller.updateWard);
router.delete('/wards/:id', controller.deleteWard);
router.get('/beds', controller.listBeds);
router.post('/beds', controller.createBed);
router.delete('/beds/:id', controller.deleteBed);
router.post('/beds/allocate', controller.allocateBed);
router.post('/beds/:id/discharge', controller.dischargeBed);

// Emergency Cases Management (EPD)
router.get('/emergency', controller.listEmergencyCases);
router.post('/emergency', controller.createEmergencyCase);
router.put('/emergency/:id', controller.updateEmergencyCase);
router.get('/epd', controller.listEmergencyCases);
router.post('/epd', controller.createEmergencyCase);
router.put('/epd/:id', controller.updateEmergencyCase);

// Billing & Payments
router.get('/bills', controller.listBills);
router.post('/bills', controller.createBill);
router.post('/bills/:id/payments', controller.recordPayment);
router.get('/payments', controller.listPayments);

// Lab Tests & Radiology
router.get('/lab/tests', controller.listLabTests);
router.get('/lab/orders', controller.listLabOrders);
router.post('/lab/orders', controller.createLabOrder);
router.put('/lab/orders/:id', controller.updateLabOrder);
router.get('/radiology/orders', controller.listRadiologyOrders);
router.post('/radiology/orders', controller.createRadiologyOrder);
router.put('/radiology/orders/:id', controller.updateRadiologyOrder);

// Hospital Expenses
router.get('/expenses', controller.listExpenses);
router.post('/expenses', controller.createExpense);
router.delete('/expenses/:id', controller.deleteExpense);

// Staff Management
router.get('/staff', controller.listStaff);
router.post('/staff', controller.createStaff);
router.put('/staff/:id', controller.updateStaff);
router.delete('/staff/:id', controller.deleteStaff);

// Super Admin & Logs
router.get('/admin/hospitals', requireRole('SUPER_ADMIN'), controller.listHospitals);
router.get('/admin/audit-logs', controller.getAuditLogs);

// Help Desk & Problem Alerts
router.get('/helpdesk/info', controller.getHelpDeskInfo);
router.post('/helpdesk/report', controller.reportHelpDeskIssue);
router.post('/helpdesk/test-alert', controller.sendTestAlert);

module.exports = router;
