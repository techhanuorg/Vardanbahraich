const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const rawController = require('../controllers/api.controller');
const rawWebhookController = require('../controllers/webhook.controller');
const { authenticateToken, requireRole } = require('../middleware/auth.middleware');
const { enforceTenantScope } = require('../middleware/tenant.middleware');
const { validateWebhook } = require('../middleware/error.middleware');

// Async handler wrapper to prevent unhandled promise rejections across all controllers
const wrapControllers = (obj) => {
  const wrapped = {};
  for (const [key, fn] of Object.entries(obj)) {
    if (typeof fn === 'function') {
      wrapped[key] = (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
    } else {
      wrapped[key] = fn;
    }
  }
  return wrapped;
};

const controller = wrapControllers(rawController);
const webhookController = wrapControllers(rawWebhookController);

// Brute-force protection for login
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { code: 'TOO_MANY_REQUESTS', message: 'Too many login attempts. Please try again later.' } }
});

// Rate limiter for webhooks
const webhookLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false
});

// Public Auth & Webhooks
router.post('/auth/login', loginLimiter, controller.login);
router.post('/webhooks/openwa', webhookLimiter, validateWebhook, webhookController.handleWhatsAppWebhook);
router.post('/webhooks/n8n', webhookLimiter, validateWebhook, webhookController.handleWhatsAppWebhook);

// Protected API Routes (Authenticated + Tenant Scoped)
router.use(authenticateToken);
router.use(enforceTenantScope);

// WhatsApp Gateway Session Management (QR & Pairing Code)
router.get('/whatsapp/status', controller.getWhatsAppStatus);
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

// Doctors
router.get('/doctors', controller.listDoctors);
router.post('/doctors', controller.createDoctor);
router.put('/doctors/:id', controller.updateDoctor);
router.delete('/doctors/:id', controller.deleteDoctor);

// Appointments
router.get('/appointments/slots', controller.getAvailableSlots);
router.get('/appointments', controller.listAppointments);
router.post('/appointments', controller.bookAppointment);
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
router.get('/campaigns', controller.listCampaigns);
router.post('/campaigns', controller.createCampaign);
router.post('/campaigns/:id/dispatch', controller.dispatchCampaign);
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

// Beds & IPD Management
router.get('/beds', controller.listBeds);
router.get('/wards', controller.listWards);
router.post('/beds/allocate', controller.allocateBed);
router.post('/beds/:id/discharge', controller.dischargeBed);

// 24x7 Emergency Room Management
router.get('/emergency', controller.listEmergencyCases);
router.post('/emergency', controller.createEmergencyCase);
router.put('/emergency/:id/status', controller.updateEmergencyCaseStatus);

// Invoicing & Billing (OPD, IPD, Procedures)
router.get('/billing', controller.listBills);
router.post('/billing', controller.createBill);
router.post('/billing/:id/pay', controller.recordBillPayment);

// Pathology Laboratory
router.get('/lab/tests', controller.listLabTests);
router.get('/lab/orders', controller.listLabOrders);
router.post('/lab/orders', controller.createLabOrder);
router.put('/lab/orders/:id', controller.updateLabOrder);

// Radiology & Digital Imaging
router.get('/radiology/orders', controller.listRadiologyOrders);
router.post('/radiology/orders', controller.createRadiologyOrder);
router.put('/radiology/orders/:id', controller.updateRadiologyOrder);

// Hospital Operations Expenses (Strictly Zero Pharmacy)
router.get('/expenses', controller.listExpenses);
router.post('/expenses', controller.createExpense);

// Staff Directory
router.get('/staff', controller.listStaff);
router.post('/staff', controller.createStaff);
router.put('/staff/:id', controller.updateStaff);

// Super Admin & Logs
router.get('/admin/hospitals', requireRole('SUPER_ADMIN'), controller.listHospitals);
router.get('/admin/audit-logs', controller.getAuditLogs);

module.exports = router;
