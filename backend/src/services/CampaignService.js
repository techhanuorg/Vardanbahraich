const { mockDb, run, all, get, syncMemoryCache } = require('../db');
const { normalizePhoneNumber } = require('../utils/phoneNormalizer');
const WhatsAppService = require('./WhatsAppService');

class CampaignService {
  constructor() {
    this.activeWorkers = new Map(); // campaignId -> { paused: boolean, cancelled: boolean, promise: Promise }
  }

  /**
   * Filter & Deduplicate Target Audience Recipients for Campaign Builder
   */
  async filterRecipients(hospitalId, targetAudience = 'all_patients', filterOptions = {}) {
    let patients = [];
    try {
      patients = await all('SELECT * FROM patients WHERE hospital_id = ?', [hospitalId]);
    } catch (e) {
      patients = mockDb.patients.filter((p) => p.hospital_id === hospitalId);
    }

    if ((!patients || patients.length === 0) && mockDb.patients.length > 0) {
      patients = mockDb.patients.filter((p) => p.hospital_id === hospitalId);
    }

    const totalBeforeOptOut = patients.length;
    const optedOutPatients = patients.filter((p) => p.consent_status === 'opted_out');
    const optedOutPhones = new Set(
      optedOutPatients
        .map((p) => String(p.phone || '').replace(/[^\d]/g, '').slice(-10))
        .filter((d) => d.length >= 10)
    );

    let eligible = patients.filter((p) => p.consent_status !== 'opted_out' && p.phone);

    if (targetAudience === 'followup_due') {
      let followups = [];
      try {
        followups = await all(
          `SELECT patient_id, phone FROM followups WHERE hospital_id = ? AND status IN ('scheduled', 'prescription_requested', 'reminded')`,
          [hospitalId]
        );
      } catch (e) {
        followups = mockDb.followups.filter((f) => f.hospital_id === hospitalId && f.status === 'scheduled');
      }
      const fIds = new Set(followups.map((f) => f.patient_id).filter(Boolean));
      const fPhones = new Set(followups.map((f) => String(f.phone || '').replace(/[^\d]/g, '').slice(-10)).filter(Boolean));
      eligible = eligible.filter(
        (p) => fIds.has(p.id) || fPhones.has(String(p.phone || '').replace(/[^\d]/g, '').slice(-10))
      );
    } else if (targetAudience === 'appointment_patients') {
      let apts = [];
      try {
        apts = await all('SELECT patient_id FROM appointments WHERE hospital_id = ?', [hospitalId]);
      } catch (e) {
        apts = mockDb.appointments.filter((a) => a.hospital_id === hospitalId);
      }
      const aptIds = new Set(apts.map((a) => a.patient_id).filter(Boolean));
      eligible = eligible.filter((p) => aptIds.has(p.id));
    } else if (targetAudience === 'doctor_patients' && filterOptions.doctorId) {
      let apts = [];
      try {
        apts = await all('SELECT patient_id FROM appointments WHERE hospital_id = ? AND doctor_id = ?', [
          hospitalId,
          filterOptions.doctorId
        ]);
      } catch (e) {
        apts = mockDb.appointments.filter(
          (a) => a.hospital_id === hospitalId && a.doctor_id === filterOptions.doctorId
        );
      }
      const docIds = new Set(apts.map((a) => a.patient_id).filter(Boolean));
      eligible = eligible.filter((p) => docIds.has(p.id));
    } else if (targetAudience === 'custom_phones' && Array.isArray(filterOptions.phones)) {
      eligible = filterOptions.phones.map((raw, idx) => {
        const isObj = typeof raw === 'object' && raw !== null;
        return {
          id: (isObj && raw.patientId) || `custom_${idx}`,
          name: (isObj && raw.name) || 'Patient',
          phone: isObj ? raw.phone : String(raw)
        };
      });
    }

    // Normalize & deduplicate by last 10 digits while dropping opted-out numbers
    const seenPhones = new Set();
    const deduped = [];
    let skippedOptOut = optedOutPatients.length;

    for (const p of eligible) {
      const norm = normalizePhoneNumber(p.phone);
      const cleanPhone = norm.valid ? norm.normalized : String(p.phone || '').replace(/[^\d]/g, '');
      const last10 = cleanPhone.slice(-10);
      if (last10.length < 10) continue;

      if (optedOutPhones.has(last10)) {
        if (targetAudience === 'custom_phones') skippedOptOut++;
        continue;
      }

      if (seenPhones.has(last10)) continue;
      seenPhones.add(last10);

      deduped.push({
        ...p,
        phone: cleanPhone
      });
    }

    deduped._meta = {
      totalBeforeOptOut,
      optedOutSkipped: skippedOptOut
    };

    return deduped;
  }

  /**
   * List All Campaigns from SQLite with Recipient Counters
   */
  async listCampaigns(hospitalId) {
    try {
      const rows = await all('SELECT * FROM campaigns WHERE hospital_id = ? ORDER BY created_at DESC', [hospitalId]);
      const recipientRows = await all('SELECT * FROM campaign_recipients WHERE hospital_id = ?', [hospitalId]);

      return rows.map((c) => {
        const recs = recipientRows.filter((r) => r.campaign_id === c.id);
        const sent = recs.length > 0 ? recs.filter((r) => r.status === 'sent').length : Number(c.successful_count || 0);
        const failed = recs.length > 0 ? recs.filter((r) => r.status === 'failed' || r.status === 'invalid_number').length : Number(c.failed_count || 0);
        const deferred = recs.length > 0 ? recs.filter((r) => r.status === 'deferred').length : Number(c.deferred_count || 0);
        const optedOut = recs.length > 0 ? recs.filter((r) => r.status === 'opted_out').length : 0;

        return {
          ...c,
          successful_count: sent,
          failed_count: failed,
          deferred_count: deferred,
          opted_out_runtime: optedOut,
          pending_count: recs.filter((r) => r.status === 'pending' || r.status === 'deferred').length
        };
      });
    } catch (e) {
      return mockDb.campaigns.filter((c) => c.hospital_id === hospitalId);
    }
  }

  async getCampaignDetails(hospitalId, campaignId) {
    try {
      const campaign = await get('SELECT * FROM campaigns WHERE hospital_id = ? AND id = ?', [hospitalId, campaignId]);
      if (!campaign) return null;
      const recipients = await all(
        'SELECT * FROM campaign_recipients WHERE hospital_id = ? AND campaign_id = ? ORDER BY created_at ASC',
        [hospitalId, campaignId]
      );
      return { ...campaign, recipients };
    } catch (e) {
      const c = mockDb.campaigns.find((item) => item.hospital_id === hospitalId && item.id === campaignId);
      return c || null;
    }
  }

  /**
   * Create Persistent Campaign Draft with Deduplicated Opt-In Recipients
   */
  async createCampaign(hospitalId, body = {}) {
    const name = (body.name || '').trim();
    const targetAudience = body.target_audience || body.targetAudience || 'all_patients';
    const templateId = body.template_id || body.templateId || null;
    const messageContent = (body.message_content || body.messageContent || '').trim();
    const scheduledAt = body.scheduled_at || body.scheduledAt || null;
    const filterOptions = body.filter_options || body.filterOptions || {};

    if (!name) throw new Error('Campaign name is required');
    if (!messageContent) throw new Error('Message content is required');

    const recipients = await this.filterRecipients(hospitalId, targetAudience, filterOptions);
    const optedOutSkipped = recipients._meta?.optedOutSkipped ?? 0;

    const dailyCapSnapshot = Number(body.dailyCap ?? process.env.DAILY_WA_CAP ?? 150);
    const minDelayMs = Number(body.minDelayMs ?? process.env.WA_MIN_DELAY_MS ?? 20000);
    const maxDelayMs = Number(body.maxDelayMs ?? process.env.WA_MAX_DELAY_MS ?? 45000);
    const batchSize = Number(body.batchSize ?? process.env.WA_BATCH_SIZE ?? 10);
    const batchPauseMs = Number(body.batchPauseMs ?? process.env.WA_BATCH_PAUSE_MS ?? 180000);

    const campaignId = 'cmp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
    const nowIso = new Date().toISOString();

    const newCampaign = {
      id: campaignId,
      hospital_id: hospitalId,
      name,
      target_audience: targetAudience,
      template_id: templateId,
      message_content: messageContent,
      scheduled_at: scheduledAt,
      status: 'draft',
      total_recipients: recipients.length,
      successful_count: 0,
      failed_count: 0,
      opted_out_skipped: optedOutSkipped,
      deferred_count: 0,
      daily_cap_snapshot: dailyCapSnapshot,
      min_delay_ms: minDelayMs,
      max_delay_ms: maxDelayMs,
      batch_size: batchSize,
      batch_pause_ms: batchPauseMs,
      error_message: null,
      created_at: nowIso,
      updated_at: nowIso
    };

    try {
      await run(
        `INSERT INTO campaigns (
          id, hospital_id, name, target_audience, template_id, message_content, scheduled_at,
          status, total_recipients, successful_count, failed_count, opted_out_skipped, deferred_count,
          daily_cap_snapshot, min_delay_ms, max_delay_ms, batch_size, batch_pause_ms, error_message, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 0, ?, ?, ?, ?, ?, NULL, ?, ?)`,
        [
          campaignId,
          hospitalId,
          name,
          targetAudience,
          templateId,
          messageContent,
          scheduledAt,
          'draft',
          recipients.length,
          optedOutSkipped,
          dailyCapSnapshot,
          minDelayMs,
          maxDelayMs,
          batchSize,
          batchPauseMs,
          nowIso,
          nowIso
        ]
      );

      const recObjects = [];
      for (let idx = 0; idx < recipients.length; idx++) {
        const p = recipients[idx];
        const recId = `cmpr_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
        await run(
          `INSERT INTO campaign_recipients (id, campaign_id, hospital_id, patient_id, patient_name, phone, status, attempts, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, ?)`,
          [recId, campaignId, hospitalId, p.id || null, p.name || 'Patient', p.phone, nowIso]
        );
        recObjects.push({
          id: recId,
          campaign_id: campaignId,
          hospital_id: hospitalId,
          patient_id: p.id || null,
          patient_name: p.name || 'Patient',
          phone: p.phone,
          status: 'pending',
          attempts: 0
        });
      }

      newCampaign.recipients = recObjects;
      syncMemoryCache('campaigns');
      syncMemoryCache('campaign_recipients');
    } catch (err) {
      console.warn('[CampaignService.createCampaign DB Warning]', err.message);
      newCampaign.recipients = recipients.map((p, idx) => ({
        id: `cmpr_${Date.now()}_${idx}`,
        campaign_id: campaignId,
        patient_id: p.id,
        patient_name: p.name,
        phone: p.phone,
        status: 'pending'
      }));
      mockDb.campaigns.unshift(newCampaign);
    }

    return newCampaign;
  }

  /**
   * Dispatch Campaign Asynchronously via Anti-Ban Rate-Controlled Queue
   * (Returns immediately without blocking HTTP request unless options.awaitCompletion === true)
   */
  async dispatchCampaign(hospitalId, campaignId, options = {}) {
    let campaign = await this.getCampaignDetails(hospitalId, campaignId);
    if (!campaign) {
      const memCmp = mockDb.campaigns.find((c) => c.hospital_id === hospitalId && c.id === campaignId);
      if (!memCmp) throw new Error('Campaign not found');
      campaign = memCmp;
    }

    if (this.activeWorkers.has(campaignId)) {
      return {
        success: true,
        campaignId,
        status: 'processing',
        alreadyRunning: true,
        totalRecipients: campaign.total_recipients,
        message: 'Campaign broadcast is already running in anti-ban queue'
      };
    }

    const pendingRecipients = (campaign.recipients || []).filter(
      (r) => r.status === 'pending' || r.status === 'deferred'
    );

    if (pendingRecipients.length === 0) {
      return {
        success: true,
        campaignId,
        status: campaign.status || 'completed',
        totalRecipients: campaign.total_recipients,
        successfulCount: campaign.successful_count || 0,
        failedCount: campaign.failed_count || 0,
        deferredCount: campaign.deferred_count || 0,
        message: 'No pending recipients remaining in campaign'
      };
    }

    const nowIso = new Date().toISOString();
    try {
      await run(
        `UPDATE campaigns SET status = 'processing', error_message = NULL, updated_at = ? WHERE id = ? AND hospital_id = ?`,
        [nowIso, campaignId, hospitalId]
      );
      syncMemoryCache('campaigns');
    } catch (e) {}

    const control = { paused: false, cancelled: false, promise: null };
    control.promise = this.runCampaignWorker(hospitalId, campaign, pendingRecipients, options, control).finally(() => {
      this.activeWorkers.delete(campaignId);
    });
    this.activeWorkers.set(campaignId, control);

    if (options.awaitCompletion) {
      const finalStats = await control.promise;
      return {
        success: true,
        campaignId,
        ...finalStats
      };
    }

    return {
      success: true,
      campaignId,
      status: 'processing',
      totalRecipients: campaign.total_recipients,
      pendingCount: pendingRecipients.length,
      message: 'Anti-ban campaign broadcast queued in background worker'
    };
  }

  async runCampaignWorker(hospitalId, campaign, pendingRecipients, options, control) {
    const campaignId = campaign.id;
    try {
      const bulkResult = await WhatsAppService.sendBulkMessage(
        pendingRecipients.map((r) => ({
          id: r.id,
          patientId: r.patient_id,
          name: r.patient_name || 'Patient',
          phone: r.phone
        })),
        campaign.message_content,
        {
          hospitalId,
          dailyCap: options.dailyCap,
          minDelayMs: options.minDelayMs ?? campaign.min_delay_ms,
          maxDelayMs: options.maxDelayMs ?? campaign.max_delay_ms,
          batchSize: options.batchSize ?? campaign.batch_size,
          batchPauseMs: options.batchPauseMs ?? campaign.batch_pause_ms,
          bypassBusinessHours: options.bypassBusinessHours,
          includeOptOutFooter: options.includeOptOutFooter,
          senderFn: options.senderFn,
          shouldStop: async () => {
            if (control.paused || control.cancelled) return true;
            try {
              const row = await get('SELECT status FROM campaigns WHERE id = ?', [campaignId]);
              if (row && (row.status === 'paused' || row.status === 'cancelled')) return true;
            } catch (e) {}
            return false;
          },
          onRecipientResult: async (recRes) => {
            const sentAt = recRes.status === 'sent' ? new Date().toISOString() : null;
            const dbStatus = recRes.status === 'invalid_number' ? 'failed' : recRes.status;
            try {
              await run(
                `UPDATE campaign_recipients
                 SET status = ?, attempts = attempts + 1, last_error = ?, sent_at = COALESCE(?, sent_at)
                 WHERE id = ?`,
                [dbStatus, recRes.reason || null, sentAt, recRes.id]
              );
            } catch (e) {}
          },
          onProgress: async (progress) => {
            try {
              await run(
                `UPDATE campaigns SET successful_count = ?, failed_count = ?, updated_at = ? WHERE id = ?`,
                [progress.sentCount, progress.failedCount, new Date().toISOString(), campaignId]
              );
            } catch (e) {}
          }
        }
      );

      // Mark untouched recipients if paused due to cap / hours / user pause
      if (
        bulkResult.stopReason === 'daily_cap_reached' ||
        bulkResult.stopReason === 'outside_business_hours' ||
        bulkResult.stopReason === 'paused_or_cancelled'
      ) {
        const processedIds = new Set(bulkResult.results.map((r) => r.id));
        for (const rec of pendingRecipients) {
          if (!processedIds.has(rec.id)) {
            await run(
              `UPDATE campaign_recipients SET status = 'deferred', last_error = ? WHERE id = ? AND status = 'pending'`,
              [bulkResult.stopReason, rec.id]
            ).catch(() => {});
          }
        }
      }

      // Recompute exact totals from campaign_recipients
      let sentCount = bulkResult.sentCount;
      let failedCount = bulkResult.failedCount;
      let deferredCount = bulkResult.deferredCount;
      let pendingCount = 0;

      try {
        const allRecs = await all('SELECT status FROM campaign_recipients WHERE campaign_id = ?', [campaignId]);
        if (allRecs.length > 0) {
          sentCount = allRecs.filter((r) => r.status === 'sent').length;
          failedCount = allRecs.filter((r) => r.status === 'failed' || r.status === 'invalid_number').length;
          deferredCount = allRecs.filter((r) => r.status === 'deferred').length;
          pendingCount = allRecs.filter((r) => r.status === 'pending').length;
        }
      } catch (e) {}

      let finalStatus = 'completed';
      let errorMsg = null;

      if (bulkResult.stopReason === 'paused_or_cancelled') {
        finalStatus = control.cancelled ? 'cancelled' : 'paused';
        errorMsg = 'Paused by operator';
      } else if (bulkResult.stopReason === 'daily_cap_reached') {
        finalStatus = 'paused_quota';
        errorMsg = `Daily WhatsApp cap reached. ${deferredCount + pendingCount} recipients deferred safely.`;
      } else if (bulkResult.stopReason === 'outside_business_hours') {
        finalStatus = 'paused_quota';
        errorMsg = `Outside IST safe sending window. ${deferredCount + pendingCount} recipients deferred.`;
      }

      const updatedAt = new Date().toISOString();
      try {
        await run(
          `UPDATE campaigns
           SET status = ?, successful_count = ?, failed_count = ?, deferred_count = ?, error_message = ?, updated_at = ?
           WHERE id = ? AND hospital_id = ?`,
          [finalStatus, sentCount, failedCount, deferredCount, errorMsg, updatedAt, campaignId, hospitalId]
        );
        syncMemoryCache('campaigns');
        syncMemoryCache('campaign_recipients');
      } catch (e) {}

      return {
        status: finalStatus,
        stopReason: bulkResult.stopReason,
        totalRecipients: campaign.total_recipients,
        successfulCount: sentCount,
        failedCount,
        deferredCount,
        skippedOptOutCount: bulkResult.skippedOptOutCount,
        errorMessage: errorMsg
      };
    } catch (workerErr) {
      console.error('❌ [CampaignService.runCampaignWorker Error]', workerErr);
      try {
        await run(
          `UPDATE campaigns SET status = 'failed', error_message = ?, updated_at = ? WHERE id = ? AND hospital_id = ?`,
          [workerErr.message || 'Broadcast failed unexpectedly', new Date().toISOString(), campaignId, hospitalId]
        );
        syncMemoryCache('campaigns');
      } catch (e) {}
      try {
        const AlertService = require('./AlertService');
        AlertService.notifyProblem({
          module: 'Broadcast Campaigns',
          location: 'CampaignService.js -> runCampaignWorker',
          severity: 'ERROR',
          error: workerErr,
          details: { campaignId, campaignName: campaign.name },
          hospitalId,
          allowQueue: true
        }).catch(() => {});
      } catch (e) {}
      throw workerErr;
    }
  }

  async pauseCampaign(hospitalId, campaignId) {
    const worker = this.activeWorkers.get(campaignId);
    if (worker) {
      worker.paused = true;
    }

    const nowIso = new Date().toISOString();
    await run(
      `UPDATE campaigns SET status = 'paused', updated_at = ? WHERE id = ? AND hospital_id = ?`,
      [nowIso, campaignId, hospitalId]
    ).catch(() => {});
    syncMemoryCache('campaigns');

    return await this.getCampaignDetails(hospitalId, campaignId);
  }

  async resumeCampaign(hospitalId, campaignId, options = {}) {
    return await this.dispatchCampaign(hospitalId, campaignId, options);
  }

  async getDailyQuotaStatus(hospitalId) {
    return await WhatsAppService.getDailyQuotaStatus(hospitalId);
  }

  async getPendingBatchForN8n(hospitalId, limit = 10) {
    const quota = await WhatsAppService.getDailyQuotaStatus(hospitalId);
    if (!quota.withinBusinessHours || quota.remaining <= 0) {
      return {
        quota,
        eligibleToSend: false,
        reason: quota.remaining <= 0 ? 'daily_cap_reached' : 'outside_business_hours',
        items: []
      };
    }

    const maxItems = Math.min(Number(limit || 10), quota.remaining);
    let items = [];
    try {
      items = await all(
        `SELECT cr.id as recipient_id, cr.campaign_id, cr.patient_id, cr.patient_name, cr.phone, c.message_content
         FROM campaign_recipients cr
         INNER JOIN campaigns c ON c.id = cr.campaign_id
         WHERE cr.hospital_id = ? AND c.status IN ('processing', 'paused_quota') AND cr.status IN ('pending', 'deferred')
         ORDER BY cr.created_at ASC
         LIMIT ?`,
        [hospitalId, maxItems]
      );
    } catch (e) {}

    return {
      quota,
      eligibleToSend: items.length > 0,
      items
    };
  }
}

module.exports = new CampaignService();
