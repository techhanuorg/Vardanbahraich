const { mockDb } = require('../db');

class AuditService {
  async logAction(hospitalId, { userId = null, userEmail = 'system', action, resource, resourceId = null, metadata = {} }) {
    const entry = {
      id: 'aud_' + Date.now(),
      hospital_id: hospitalId,
      user_id: userId,
      user_email: userEmail,
      action,
      resource,
      resource_id: resourceId,
      metadata,
      timestamp: new Date().toISOString()
    };
    mockDb.audit_logs.unshift(entry);
    return entry;
  }

  async getLogs(hospitalId, limit = 100) {
    return mockDb.audit_logs.filter(a => a.hospital_id === hospitalId).slice(0, limit);
  }
}

module.exports = new AuditService();
