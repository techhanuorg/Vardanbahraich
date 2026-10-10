const { mockDb } = require('../db');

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
    // Evict oldest entries if cache exceeds 2000 items to prevent memory leak
    if (mockDb.webhook_events.size >= 2000) {
      const iter = mockDb.webhook_events.values();
      for (let i = 0; i < 500; i++) {
        mockDb.webhook_events.delete(iter.next().value);
      }
    }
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
