const webpush = require('web-push');
const { run, get, all, syncMemoryCache } = require('../db');

class PushNotificationService {
  constructor() {
    this.vapidKeys = null;
    this.initPromise = null;
  }

  async ensureVapidKeys() {
    if (this.vapidKeys) return this.vapidKeys;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const envPub = process.env.VAPID_PUBLIC_KEY;
      const envPriv = process.env.VAPID_PRIVATE_KEY;
      const subject = process.env.VAPID_SUBJECT || 'mailto:techhanu.io@gmail.com';

      if (envPub && envPriv) {
        this.vapidKeys = { publicKey: envPub.trim(), privateKey: envPriv.trim(), subject };
        webpush.setVapidDetails(subject, this.vapidKeys.publicKey, this.vapidKeys.privateKey);
        return this.vapidKeys;
      }

      try {
        const row = await get("SELECT value FROM whatsapp_auth WHERE key = 'vapid_keys'");
        if (row?.value) {
          const parsed = JSON.parse(row.value);
          if (parsed.publicKey && parsed.privateKey) {
            this.vapidKeys = { ...parsed, subject };
            webpush.setVapidDetails(subject, parsed.publicKey, parsed.privateKey);
            return this.vapidKeys;
          }
        }
      } catch (e) {}

      const generated = webpush.generateVAPIDKeys();
      this.vapidKeys = { ...generated, subject };
      webpush.setVapidDetails(subject, generated.publicKey, generated.privateKey);

      try {
        await run(
          `CREATE TABLE IF NOT EXISTS whatsapp_auth (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
          )`
        );
        await run(
          `INSERT OR REPLACE INTO whatsapp_auth (key, value, updated_at) VALUES ('vapid_keys', ?, CURRENT_TIMESTAMP)`,
          [JSON.stringify(generated)]
        );
      } catch (e) {}

      return this.vapidKeys;
    })();

    return this.initPromise;
  }

  async getPublicKey() {
    const keys = await this.ensureVapidKeys();
    return keys.publicKey;
  }

  async subscribe(hospitalId, { subscription, userId = null, role = 'HOSPITAL_ADMIN', deviceLabel = '' }) {
    if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
      throw new Error('Invalid push subscription payload');
    }

    await this.ensureVapidKeys();
    const id = 'push_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);

    await run(
      `INSERT INTO push_subscriptions (id, hospital_id, user_id, role, endpoint, p256dh, auth, device_label, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(endpoint) DO UPDATE SET
         hospital_id = excluded.hospital_id,
         user_id = excluded.user_id,
         role = excluded.role,
         p256dh = excluded.p256dh,
         auth = excluded.auth,
         device_label = excluded.device_label,
         updated_at = CURRENT_TIMESTAMP`,
      [
        id,
        hospitalId,
        userId,
        role,
        subscription.endpoint,
        subscription.keys.p256dh,
        subscription.keys.auth,
        deviceLabel || 'Web Browser'
      ]
    );
    syncMemoryCache('push_subscriptions');
    return { subscribed: true, endpoint: subscription.endpoint };
  }

  async unsubscribe(hospitalId, endpoint) {
    if (!endpoint) return { removed: 0 };
    const res = await run(
      `DELETE FROM push_subscriptions WHERE hospital_id = ? AND endpoint = ?`,
      [hospitalId, endpoint]
    );
    syncMemoryCache('push_subscriptions');
    return { removed: res?.changes || 0 };
  }

  async notifyHospital(hospitalId = 'hosp_techhanu_001', { title, body, url = '/', tag = 'vardan-alert', targetRoles = null }) {
    if (process.env.NODE_ENV === 'test') return { sent: 0, skipped: 'test_mode' };

    try {
      await this.ensureVapidKeys();
      const subs = await all(`SELECT * FROM push_subscriptions WHERE hospital_id = ?`, [hospitalId]);
      if (!subs || subs.length === 0) return { sent: 0 };

      const payload = JSON.stringify({
        title: title || 'Vardan Hospital Alert',
        body: body || '',
        url,
        tag,
        icon: '/icons/icon-192.png',
        badge: '/icons/favicon-32.png',
        timestamp: Date.now()
      });

      let sent = 0;
      for (const sub of subs) {
        if (Array.isArray(targetRoles) && targetRoles.length > 0 && !targetRoles.includes(sub.role)) {
          continue;
        }
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth }
            },
            payload
          );
          sent++;
        } catch (err) {
          if (err.statusCode === 404 || err.statusCode === 410) {
            await run(`DELETE FROM push_subscriptions WHERE id = ?`, [sub.id]).catch(() => {});
          }
        }
      }
      return { sent, total: subs.length };
    } catch (err) {
      console.warn('[PushNotificationService Warning]', err.message);
      return { sent: 0, error: err.message };
    }
  }
}

module.exports = new PushNotificationService();
