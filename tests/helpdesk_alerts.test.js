const assert = require('assert');
const { test, describe, before } = require('node:test');

const { bootstrapDatabase } = require('../backend/src/db/bootstrap');
const AlertService = require('../backend/src/services/AlertService');
const { errorHandler } = require('../backend/src/middleware/error.middleware');

describe('Help Desk & Automatic WhatsApp Problem Alert System', () => {
  before(async () => {
    await bootstrapDatabase();
  });

  test('1. Support info exposes configured WhatsApp 8470901434 and email techhanu.io@gmail.com', () => {
    const info = AlertService.getSupportInfo();
    assert.strictEqual(info.whatsappNumber, '8470901434');
    assert.strictEqual(info.whatsappE164, '+918470901434');
    assert.strictEqual(info.whatsappDisplay, '+91 8470901434');
    assert.strictEqual(info.whatsappUrl, 'https://wa.me/918470901434');
    assert.strictEqual(info.email, 'techhanu.io@gmail.com');
    assert.strictEqual(AlertService.isRecipientAlertPhone('8470901434'), true);
    assert.strictEqual(AlertService.isRecipientAlertPhone('+91 8470901434'), true);
    assert.strictEqual(AlertService.isRecipientAlertPhone('919876543210'), false);
  });

  test('1b. Public support metadata & ticket results never leak developer phone while WhatsApp redirect targets wa.me', async () => {
    const pub = AlertService.getPublicSupportInfo();
    assert.strictEqual(pub.whatsappConfigured, true);
    assert.strictEqual(pub.whatsappRedirectPath, '/api/helpdesk/whatsapp-redirect');
    assert.strictEqual(pub.email, 'techhanu.io@gmail.com');
    assert.strictEqual(JSON.stringify(pub).includes('8470901434'), false);

    const notifyRes = await AlertService.notifyProblem({
      module: 'Help Desk',
      location: 'Privacy Verification',
      severity: 'SUPPORT',
      error: 'Redaction check alert',
      force: true
    });
    assert.strictEqual(notifyRes.success, true);
    assert.strictEqual(JSON.stringify(notifyRes).includes('8470901434'), false);

    const redirectUrl = AlertService.getWhatsAppRedirectUrl({
      module: 'OPD & Billing',
      priority: 'urgent',
      subject: 'Invoice print stuck',
      description: 'Clicking Print opens blank dialog',
      name: 'Reception'
    });
    assert.ok(redirectUrl.startsWith('https://wa.me/918470901434?text='));
    assert.ok(decodeURIComponent(redirectUrl).includes('Invoice print stuck'));
  });

  test('2. notifyProblem formats exact module/location/error for 918470901434 and enforces cooldown', async () => {
    const delivered = [];
    const mockSender = async (phone, text) => {
      delivered.push({ phone, text });
      return { success: true };
    };

    const first = await AlertService.notifyProblem({
      module: 'Broadcast Campaigns',
      location: 'CampaignService.js -> runCampaignWorker',
      severity: 'ERROR',
      error: new Error('Test DB lock failure'),
      details: { campaignId: 'cmp_test_1' },
      senderFn: mockSender
    });

    assert.strictEqual(first.success, true);
    assert.strictEqual(first.deliveredViaWhatsApp, true);
    assert.strictEqual(delivered.length, 1);
    assert.strictEqual(delivered[0].phone, '918470901434');
    assert.ok(delivered[0].text.includes('Broadcast Campaigns'));
    assert.ok(delivered[0].text.includes('CampaignService.js -> runCampaignWorker'));
    assert.ok(delivered[0].text.includes('Test DB lock failure'));

    // Duplicate within cooldown should be suppressed to prevent WhatsApp ban
    const duplicate = await AlertService.notifyProblem({
      module: 'Broadcast Campaigns',
      location: 'CampaignService.js -> runCampaignWorker',
      severity: 'ERROR',
      error: new Error('Test DB lock failure'),
      senderFn: mockSender
    });
    assert.strictEqual(duplicate.skipped, true);
    assert.strictEqual(duplicate.reason, 'cooldown_active');
    assert.strictEqual(delivered.length, 1);

    // Manual Help Desk issue with force: true bypasses cooldown cleanly
    const forced = await AlertService.notifyProblem({
      module: 'User Help Desk',
      location: 'HelpDeskPage -> Manual Issue Report',
      severity: 'SUPPORT',
      error: 'Need urgent assistance with QR scan',
      force: true,
      senderFn: mockSender
    });
    assert.strictEqual(forced.success, true);
    assert.strictEqual(delivered.length, 2);
  });

  test('3. Global errorHandler responds with 500 JSON cleanly and records alert', () => {
    let statusCodeSent = null;
    let payloadSent = null;
    const mockReq = { method: 'GET', originalUrl: '/api/test-crash', hospitalId: 'hosp_techhanu_001' };
    const mockRes = {
      status(code) {
        statusCodeSent = code;
        return this;
      },
      json(body) {
        payloadSent = body;
      }
    };

    errorHandler(new Error('Simulated route failure'), mockReq, mockRes, () => {});
    assert.strictEqual(statusCodeSent, 500);
    assert.strictEqual(payloadSent.success, false);
    assert.strictEqual(payloadSent.error.message, 'Simulated route failure');
    assert.ok(AlertService.getRecentAlerts(5).some((a) => a.location === 'GET /api/test-crash'));
  });
});
