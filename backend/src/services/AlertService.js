const { normalizePhoneNumber } = require('../utils/phoneNormalizer');
const AuditService = require('./AuditService');

class AlertService {
  constructor() {
    this.supportEmail = process.env.SUPPORT_EMAIL || 'techhanu.io@gmail.com';
    this.supportPhoneRaw = process.env.SUPPORT_WHATSAPP_NUMBER || '8470901434';
    const norm = normalizePhoneNumber(this.supportPhoneRaw);
    this.supportPhone = norm.valid ? norm.normalized : '918470901434';
    this.supportPhoneDisplay = this.formatDisplayPhone(this.supportPhone);

    this.cooldownMs = Number(process.env.ALERT_COOLDOWN_MS ?? 600000); // 10 min dedup cooldown per error signature
    this.maxAlertsPerHour = Number(process.env.ALERT_MAX_PER_HOUR ?? 15);
    this.lastAlertTimestamps = new Map();
    this.hourlyAlertTimes = [];
    this.recentAlerts = [];
    this._sendingAlert = false;
  }

  formatDisplayPhone(digits = '') {
    const clean = String(digits || '').replace(/[^\d]/g, '');
    if (clean.length === 12 && clean.startsWith('91')) {
      return `+91 ${clean.slice(2)}`;
    }
    return clean ? `+${clean}` : '+91 8470901434';
  }

  getKolkataTimestamp() {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).format(new Date()) + ' IST';
  }

  getSupportInfo() {
    const localDigits = this.supportPhone.startsWith('91') && this.supportPhone.length === 12
      ? this.supportPhone.slice(2)
      : this.supportPhone;
    return {
      whatsappNumber: localDigits,
      whatsappE164: `+${this.supportPhone}`,
      whatsappDisplay: this.supportPhoneDisplay,
      whatsappUrl: `https://wa.me/${this.supportPhone}`,
      email: this.supportEmail,
      mailtoUrl: `mailto:${this.supportEmail}`,
      hospitalName: 'Vardan Hospital, Bahraich'
    };
  }

  getPublicSupportInfo() {
    return {
      whatsappConfigured: true,
      whatsappRedirectPath: '/api/helpdesk/whatsapp-redirect',
      email: this.supportEmail,
      mailtoUrl: `mailto:${this.supportEmail}`,
      hospitalName: 'Vardan Hospital, Bahraich'
    };
  }

  getWhatsAppRedirectUrl({ module, subject, description, priority, name, phone } = {}) {
    const cleanMod = String(module || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
    const cleanSub = String(subject || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 150);
    const cleanDesc = String(description || '').trim().slice(0, 800);
    const cleanPrio = String(priority || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 20);
    const cleanName = String(name || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
    const cleanPhone = String(phone || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 30);

    const lines = ['Vardan Hospital Support Request'];
    if (cleanMod) lines.push(`Module: ${cleanMod}`);
    if (cleanPrio) lines.push(`Priority: ${cleanPrio}`);
    if (cleanName || cleanPhone) lines.push(`From: ${[cleanName, cleanPhone].filter(Boolean).join(' | ')}`);
    if (cleanSub) lines.push(`Subject: ${cleanSub}`);
    if (cleanDesc) lines.push(`Details: ${cleanDesc}`);
    if (!cleanSub && !cleanDesc) {
      lines.push('Hello, I need technical assistance with Vardan Hospital System.');
    }

    return `https://wa.me/${this.supportPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  getRecentAlerts(limit = 20) {
    return this.recentAlerts.slice(0, limit);
  }

  isRecipientAlertPhone(phone = '') {
    const digits = String(phone || '').replace(/[^\d]/g, '');
    if (!digits) return false;
    return digits.endsWith(this.supportPhone.slice(-10));
  }

  shouldRateLimit(signature, force = false) {
    if (force) return { limited: false };

    const now = Date.now();
    this.hourlyAlertTimes = this.hourlyAlertTimes.filter((ts) => now - ts < 3600000);
    if (this.hourlyAlertTimes.length >= this.maxAlertsPerHour) {
      return { limited: true, reason: 'hourly_cap_reached' };
    }

    const lastTs = this.lastAlertTimestamps.get(signature);
    if (lastTs && now - lastTs < this.cooldownMs) {
      return { limited: true, reason: 'cooldown_active' };
    }

    return { limited: false };
  }

  formatAlertMessage({ module, location, errorMsg, severity, timeIST, details }) {
    const lines = [
      `🚨 *VARDAN HOSPITAL ALERT (${severity})*`,
      ``,
      `• *Module:* ${module}`,
      `• *Location:* ${location}`,
      `• *Problem:* ${errorMsg}`,
      `• *Time:* ${timeIST}`
    ];

    if (details && typeof details === 'object') {
      const detailPairs = Object.entries(details)
        .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
        .slice(0, 6)
        .map(([k, v]) => `${k}: ${String(v).slice(0, 140)}`);
      if (detailPairs.length > 0) {
        lines.push(`• *Details:* ${detailPairs.join(' | ')}`);
      }
    }

    return lines.join('\n');
  }

  async notifyProblem({
    module = 'Backend',
    location = 'Unknown',
    error = 'Unexpected system issue',
    severity = 'ERROR',
    details = {},
    hospitalId = 'hosp_techhanu_001',
    force = false,
    allowQueue = false,
    senderFn = null
  } = {}) {
    const errorMsg =
      error instanceof Error
        ? error.message || error.name || 'Error'
        : String(error || 'Unknown problem');

    if (this._sendingAlert && !force) {
      return { success: false, skipped: true, reason: 'reentrant_guard' };
    }

    const normalizedErr = errorMsg.slice(0, 120).replace(/\s+/g, ' ').trim();
    const signature = `${module}::${location}::${normalizedErr}`;
    const rateCheck = this.shouldRateLimit(signature, force);
    if (rateCheck.limited) {
      return { success: false, skipped: true, reason: rateCheck.reason };
    }

    const now = Date.now();
    this.lastAlertTimestamps.set(signature, now);
    this.hourlyAlertTimes.push(now);

    const timeIST = this.getKolkataTimestamp();
    const messageText = this.formatAlertMessage({
      module,
      location,
      errorMsg: errorMsg.slice(0, 400),
      severity,
      timeIST,
      details
    });

    const record = {
      id: `alt_${now}_${Math.floor(Math.random() * 1000)}`,
      hospital_id: hospitalId,
      module,
      location,
      severity,
      message: errorMsg.slice(0, 400),
      details,
      timestamp: new Date(now).toISOString(),
      timeIST,
      deliveredViaWhatsApp: false,
      queued: false,
      deliveryStatus: 'logged'
    };

    this._sendingAlert = true;
    try {
      if (typeof senderFn === 'function') {
        const res = await senderFn(this.supportPhone, messageText, record);
        record.deliveredViaWhatsApp = Boolean(res?.success);
        record.queued = Boolean(res?.queued);
        record.deliveryStatus = res?.success ? 'sent' : res?.queued ? 'queued' : 'failed';
      } else if (process.env.NODE_ENV !== 'test') {
        const WhatsAppService = require('./WhatsAppService');
        const sendRes = await WhatsAppService.sendText(this.supportPhone, messageText, {
          hospitalId,
          isBroadcast: false,
          isAutoReply: false,
          respectOptOut: false,
          skipPresence: true,
          persist: true,
          queueIfDisconnected: Boolean(allowQueue)
        });
        record.deliveredViaWhatsApp = Boolean(sendRes?.success);
        record.queued = Boolean(sendRes?.queued);
        record.deliveryStatus = sendRes?.success
          ? 'sent'
          : sendRes?.queued
          ? 'queued'
          : sendRes?.status || 'whatsapp_offline';
      } else {
        record.deliveryStatus = 'test_logged';
      }
    } catch (sendErr) {
      record.deliveryStatus = `send_error: ${sendErr.message}`;
    } finally {
      this._sendingAlert = false;
    }

    this.recentAlerts.unshift(record);
    if (this.recentAlerts.length > 50) {
      this.recentAlerts.length = 50;
    }

    try {
      await AuditService.logAction(hospitalId, {
        userEmail: 'system-alert',
        action: 'SYSTEM_PROBLEM_ALERT',
        resource: `${module} -> ${location}`,
        resourceId: record.id,
        metadata: {
          severity,
          message: record.message,
          deliveryStatus: record.deliveryStatus
        }
      });
    } catch (e) {}

    return {
      success: true,
      ...record
    };
  }
}

module.exports = new AlertService();
