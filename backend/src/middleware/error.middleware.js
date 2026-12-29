const { mockDb } = require('../db');
const AlertService = require('../services/AlertService');

/**
 * Webhook Verification & Idempotency Middleware
 * Prevents duplicate webhook events from OpenWA or n8n from being processed twice.
 */
function validateWebhook(req, res, next) {
  const eventId = req.headers['x-event-id'] || req.body?.event_id || req.body?.message_id;

  if (eventId && mockDb.webhook_events.has(eventId)) {
    console.log(`ℹ️ Duplicate webhook event ignored: ${eventId}`);
    return res.status(200).json({
      success: true,
      message: 'Event already processed (idempotency ok)'
    });
  }

  if (eventId) {
    mockDb.webhook_events.add(eventId);
  }

  next();
}

/**
 * Global Error Handler Middleware
 */
function errorHandler(err, req, res, next) {
  console.error('❌ Server Error:', err);

  const statusCode = err.statusCode || 500;
  const errorCode = err.code || 'INTERNAL_SERVER_ERROR';
  const message = err.message || 'An unexpected error occurred';

  if (statusCode >= 500) {
    AlertService.notifyProblem({
      module: 'API Server',
      location: `${req?.method || 'REQ'} ${req?.originalUrl || '/unknown'}`,
      severity: 'CRITICAL',
      error: message,
      details: { errorCode, statusCode },
      hospitalId: req?.hospitalId || 'hosp_techhanu_001',
      allowQueue: true
    }).catch(() => {});
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code: errorCode,
      message
    }
  });
}

module.exports = {
  validateWebhook,
  errorHandler
};
