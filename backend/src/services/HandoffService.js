const { mockDb, run, all, get, syncMemoryCache } = require('../db');
const { normalizePhoneNumber } = require('../utils/phoneNormalizer');

function cleanDigits(val) {
  if (!val) return '';
  const norm = normalizePhoneNumber(val);
  return norm.valid ? norm.normalized : String(val).replace(/[^\d]/g, '');
}

class HandoffService {
  /**
   * Trigger Human Escalation (persisted in SQLite + memory cache)
   */
  async triggerHandoff(hospitalId, { conversationId = null, patientId = null, phone = '', reason = 'Staff help requested' }) {
    const cleanPhone = cleanDigits(phone);

    // Match existing active handoff safely by patientId (only if provided) OR normalized phone
    let existingHandoff = null;
    try {
      const activeRows = await all(
        `SELECT * FROM human_handoffs WHERE hospital_id = ? AND status != 'resolved' ORDER BY created_at DESC`,
        [hospitalId]
      );
      existingHandoff = activeRows.find((h) => {
        if (patientId && h.patient_id && h.patient_id === patientId) return true;
        if (cleanPhone && cleanDigits(h.phone) === cleanPhone) return true;
        return false;
      });
    } catch (e) {
      existingHandoff = mockDb.human_handoffs.find((h) => {
        if (h.hospital_id !== hospitalId || h.status === 'resolved') return false;
        if (patientId && h.patient_id && h.patient_id === patientId) return true;
        if (cleanPhone && cleanDigits(h.phone) === cleanPhone) return true;
        return false;
      });
    }

    if (existingHandoff) {
      return existingHandoff;
    }

    let patient = null;
    if (patientId) {
      patient = mockDb.patients.find((p) => p.id === patientId);
    }
    if (!patient && cleanPhone) {
      patient = mockDb.patients.find((p) => cleanDigits(p.phone) === cleanPhone);
    }

    const resolvedPatientId = patientId || patient?.id || (cleanPhone ? `pat_${cleanPhone}` : null);
    const resolvedPatientName = patient?.name || 'WhatsApp Patient';
    const resolvedPhone = cleanPhone || cleanDigits(patient?.phone);
    const convId = conversationId || (resolvedPatientId ? `conv_${resolvedPatientId}` : `conv_${resolvedPhone || Date.now()}`);
    const nowIso = new Date().toISOString();

    const newHandoff = {
      id: `hho_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      hospital_id: hospitalId,
      conversation_id: convId,
      patient_id: resolvedPatientId,
      patient_name: resolvedPatientName,
      phone: resolvedPhone,
      reason: reason || 'Staff help requested',
      trigger_reason: reason || 'Staff help requested',
      status: 'pending',
      assigned_staff_id: null,
      created_at: nowIso
    };

    try {
      await run(
        `INSERT INTO human_handoffs (id, hospital_id, conversation_id, patient_id, patient_name, phone, reason, trigger_reason, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        [
          newHandoff.id,
          hospitalId,
          convId,
          resolvedPatientId,
          resolvedPatientName,
          resolvedPhone,
          newHandoff.reason,
          newHandoff.trigger_reason,
          nowIso
        ]
      );
    } catch (e) {
      console.warn('[HandoffService.triggerHandoff DB Warning]', e.message);
    }

    mockDb.human_handoffs.unshift(newHandoff);

    if (!mockDb.conversations) mockDb.conversations = [];
    let conv = mockDb.conversations.find((c) => c.hospital_id === hospitalId && (
      (resolvedPatientId && c.patient_id === resolvedPatientId) ||
      (resolvedPhone && cleanDigits(c.phone) === resolvedPhone)
    ));
    if (!conv) {
      conv = { id: convId, hospital_id: hospitalId, patient_id: resolvedPatientId, phone: resolvedPhone, is_human_handoff: true, created_at: nowIso };
      mockDb.conversations.push(conv);
    } else {
      conv.is_human_handoff = true;
    }

    syncMemoryCache('human_handoffs');
    try {
      const PushNotificationService = require('./PushNotificationService');
      PushNotificationService.notifyHospital(hospitalId, {
        title: 'WhatsApp Human Handoff Requested',
        body: `${resolvedPatientName} (+${resolvedPhone}): ${newHandoff.reason}`,
        url: '/messages',
        tag: `handoff-${newHandoff.id}`
      }).catch(() => {});
    } catch (e) {}
    return newHandoff;
  }

  /**
   * Check whether a phone has an active unresolved handoff (auto-expires stale handoffs > HANDOFF_AUTO_EXPIRE_HOURS so returning patients aren't muted permanently)
   */
  async hasActiveHandoff(hospitalId, phone) {
    const cleanPhone = cleanDigits(phone);
    if (!cleanPhone) return null;
    const expireHours = Number(process.env.HANDOFF_AUTO_EXPIRE_HOURS || 6);
    const maxAgeMs = expireHours * 3600 * 1000;
    const nowMs = Date.now();

    try {
      const rows = await all(
        `SELECT * FROM human_handoffs WHERE hospital_id = ? AND status != 'resolved' ORDER BY created_at DESC`,
        [hospitalId]
      );
      const match = rows.find((h) => cleanDigits(h.phone) === cleanPhone);
      if (match) {
        const createdMs = new Date(match.created_at).getTime();
        if (!Number.isNaN(createdMs) && nowMs - createdMs > maxAgeMs) {
          await this.resolveHandoff(hospitalId, match.id, cleanPhone);
          return null;
        }
        return match;
      }
    } catch (e) {}

    const memMatch = mockDb.human_handoffs.find(
      (h) => h.hospital_id === hospitalId && h.status !== 'resolved' && cleanDigits(h.phone) === cleanPhone
    );
    if (memMatch) {
      const createdMs = new Date(memMatch.created_at).getTime();
      if (!Number.isNaN(createdMs) && nowMs - createdMs > maxAgeMs) {
        memMatch.status = 'resolved';
        memMatch.resolved_at = new Date().toISOString();
        return null;
      }
      return memMatch;
    }
    return null;
  }

  /**
   * List Handoff Queue for Staff Dashboard
   */
  async listHandoffQueue(hospitalId, status = 'pending') {
    try {
      let sql = 'SELECT * FROM human_handoffs WHERE hospital_id = ?';
      const params = [hospitalId];
      if (status && status !== 'all') {
        sql += ' AND status = ?';
        params.push(status);
      }
      sql += ' ORDER BY created_at DESC';
      const rows = await all(sql, params);
      if (rows && rows.length > 0) return rows;
    } catch (e) {}

    return mockDb.human_handoffs.filter((h) => h.hospital_id === hospitalId && (status === 'all' || !status || h.status === status));
  }

  /**
   * Staff takeover / Assign Staff
   */
  async assignStaff(hospitalId, handoffId, staffUserId) {
    try {
      await run(
        `UPDATE human_handoffs SET status = 'assigned', assigned_staff_id = ? WHERE hospital_id = ? AND id = ?`,
        [staffUserId, hospitalId, handoffId]
      );
      syncMemoryCache('human_handoffs');
    } catch (e) {}

    const handoff = mockDb.human_handoffs.find((h) => h.hospital_id === hospitalId && h.id === handoffId);
    if (!handoff) return null;

    handoff.status = 'assigned';
    handoff.assigned_staff_id = staffUserId;
    handoff.updated_at = new Date().toISOString();

    return handoff;
  }

  /**
   * Resolve Handoff & Resume AI Auto-reply (supports resolving by handoffId or phone)
   */
  async resolveHandoff(hospitalId, handoffId, phone = null) {
    const nowIso = new Date().toISOString();
    const cleanPhone = cleanDigits(phone);

    try {
      if (handoffId) {
        await run(
          `UPDATE human_handoffs SET status = 'resolved', resolved_at = ? WHERE hospital_id = ? AND id = ?`,
          [nowIso, hospitalId, handoffId]
        );
      } else if (cleanPhone) {
        const activeRows = await all(
          `SELECT * FROM human_handoffs WHERE hospital_id = ? AND status != 'resolved'`,
          [hospitalId]
        );
        for (const row of activeRows) {
          if (cleanDigits(row.phone) === cleanPhone) {
            await run(
              `UPDATE human_handoffs SET status = 'resolved', resolved_at = ? WHERE id = ?`,
              [nowIso, row.id]
            );
          }
        }
      }
      syncMemoryCache('human_handoffs');
    } catch (e) {}

    let resolved = null;
    for (const h of mockDb.human_handoffs) {
      if (h.hospital_id !== hospitalId) continue;
      if ((handoffId && h.id === handoffId) || (!handoffId && cleanPhone && cleanDigits(h.phone) === cleanPhone && h.status !== 'resolved')) {
        h.status = 'resolved';
        h.resolved_at = nowIso;
        resolved = h;
      }
    }

    if (resolved) {
      const conv = (mockDb.conversations || []).find((c) => c.hospital_id === hospitalId && (
        (resolved.patient_id && c.patient_id === resolved.patient_id) ||
        (cleanPhone && cleanDigits(c.phone) === cleanPhone)
      ));
      if (conv) conv.is_human_handoff = false;
    }

    return resolved || (handoffId ? await get('SELECT * FROM human_handoffs WHERE id = ?', [handoffId]) : null);
  }
}

module.exports = new HandoffService();

