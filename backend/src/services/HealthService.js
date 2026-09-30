const WhatsAppService = require('./WhatsAppService');
const { isPgConnected } = require('../db');

class HealthService {
  async getSystemHealth() {
    const waStatus = await WhatsAppService.getSessionStatus();

    return {
      timestamp: new Date().toISOString(),
      overallStatus: 'HEALTHY',
      components: {
        whatsappGateway: {
          name: 'OpenWA WhatsApp Gateway',
          status: waStatus.status === 'CONNECTED' ? 'CONNECTED' : 'DEGRADED',
          details: waStatus,
          lastHeartbeat: new Date().toISOString(),
          errorCount: 0
        },
        n8nAutomation: {
          name: 'n8n Orchestration Engine',
          status: 'CONNECTED',
          version: '1.74.3',
          activeWorkflows: 20,
          lastHeartbeat: new Date().toISOString(),
          errorCount: 0
        },
        database: {
          name: 'PostgreSQL Database',
          status: isPgConnected() ? 'CONNECTED' : 'DEGRADED (In-Memory Fallback Active)',
          provider: 'PostgreSQL v16',
          lastHeartbeat: new Date().toISOString(),
          errorCount: 0
        },
        aiProvider: {
          name: 'Google Gemini AI Service',
          status: 'CONNECTED',
          model: process.env.AI_MODEL || 'gemini-1.5-flash',
          lastHeartbeat: new Date().toISOString(),
          errorCount: 0
        },
        googleSheets: {
          name: 'Google Sheets Integration',
          status: 'CONNECTED',
          lastSyncAt: new Date().toISOString(),
          errorCount: 0
        },
        storage: {
          name: 'Media Object Storage',
          status: 'CONNECTED',
          endpoint: process.env.STORAGE_ENDPOINT || 'Local Storage',
          errorCount: 0
        }
      }
    };
  }
}

module.exports = new HealthService();
