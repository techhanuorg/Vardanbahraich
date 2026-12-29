const { mockDb, run, all, safeJsonParse } = require('../db');

class AuditService {
  async logAction(hospitalId, { userId = null, userEmail = 'system', action, resource, resourceId = null, metadata = {} }) {
    const nowIso = new Date().toISOString();
    const entry = {
      id: `aud_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      hospital_id: hospitalId || 'hosp_techhanu_001',
      user_id: userId,
      user_email: userEmail,
      action,
      resource,
      resource_id: resourceId,
      metadata,
      timestamp: nowIso
    };

    try {
      await run(
        `INSERT INTO audit_logs (id, hospital_id, user_id, user_email, action, resource, resource_id, details, metadata, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          entry.id,
          entry.hospital_id,
          userId,
          userEmail,
          action,
          resource,
          resourceId,
          JSON.stringify(metadata || {}),
          JSON.stringify(metadata || {}),
          nowIso
        ]
      );
    } catch (e) {}

    mockDb.audit_logs.unshift(entry);
    if (mockDb.audit_logs.length > 500) {
      mockDb.audit_logs.length = 500;
    }
    return entry;
  }

  async getLogs(hospitalId, limit = 100) {
    try {
      const rows = await all(
        `SELECT * FROM audit_logs WHERE hospital_id = ? ORDER BY created_at DESC LIMIT ?`,
        [hospitalId, limit]
      );
      if (rows && rows.length > 0) {
        return rows.map((r) => ({
          ...r,
          metadata: safeJsonParse(r.metadata || r.details, {}),
          timestamp: r.timestamp || r.created_at
        }));
      }
    } catch (e) {}

    return mockDb.audit_logs.filter((a) => a.hospital_id === hospitalId).slice(0, limit);
  }
}

module.exports = new AuditService();

