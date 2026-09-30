const { mockDb } = require('../db');
const WhatsAppService = require('./WhatsAppService');

class CampaignService {
  /**
   * Filter Target Audience Recipients for Campaign Builder
   */
  async filterRecipients(hospitalId, targetAudience, filterOptions = {}) {
    let list = mockDb.patients.filter(p => p.hospital_id === hospitalId);

    // 1. Opt-out safety filter (Do NOT send marketing/bulk to opted-out patients)
    list = list.filter(p => p.consent_status !== 'opted_out');

    if (targetAudience === 'followup_due') {
      const followupPatientIds = mockDb.followups.filter(f => f.hospital_id === hospitalId && f.status === 'scheduled').map(f => f.patient_id);
      list = list.filter(p => followupPatientIds.includes(p.id));
    } else if (targetAudience === 'appointment_patients') {
      const aptPatientIds = mockDb.appointments.filter(a => a.hospital_id === hospitalId).map(a => a.patient_id);
      list = list.filter(p => aptPatientIds.includes(p.id));
    } else if (targetAudience === 'doctor_patients' && filterOptions.doctorId) {
      const docPatientIds = mockDb.appointments.filter(a => a.hospital_id === hospitalId && a.doctor_id === filterOptions.doctorId).map(a => a.patient_id);
      list = list.filter(p => docPatientIds.includes(p.id));
    }

    return list;
  }

  /**
   * Create Campaign Draft
   */
  async createCampaign(hospitalId, { name, targetAudience, templateId, messageContent, scheduledAt = null }) {
    const recipients = await this.filterRecipients(hospitalId, targetAudience);

    const campaignId = 'cmp_' + Date.now();
    const newCampaign = {
      id: campaignId,
      hospital_id: hospitalId,
      name,
      target_audience: targetAudience,
      template_id: templateId || null,
      message_content: messageContent,
      scheduled_at: scheduledAt,
      status: 'draft',
      total_recipients: recipients.length,
      successful_count: 0,
      failed_count: 0,
      opted_out_skipped: mockDb.patients.filter(p => p.hospital_id === hospitalId && p.consent_status === 'opted_out').length,
      recipients: recipients.map(p => ({
        id: 'cmpr_' + Date.now() + '_' + p.id,
        campaign_id: campaignId,
        patient_id: p.id,
        phone: p.phone,
        status: 'pending'
      })),
      created_at: new Date(),
      updated_at: new Date()
    };

    mockDb.campaigns.unshift(newCampaign);
    return newCampaign;
  }

  /**
   * Confirm and Dispatch Campaign Messages
   */
  async dispatchCampaign(hospitalId, campaignId) {
    const campaign = mockDb.campaigns.find(c => c.hospital_id === hospitalId && c.id === campaignId);
    if (!campaign) throw new Error('Campaign not found');

    campaign.status = 'processing';
    campaign.updated_at = new Date();

    const phones = campaign.recipients.map(r => r.phone);
    let successCount = 0;
    let failCount = 0;

    // Execute strict anti-ban rate-controlled batch sending via WhatsAppService (5 per batch, 2-4s delay, 2 min pause)
    const results = await WhatsAppService.sendBulkMessage(
      phones, 
      campaign.message_content, 
      5,       // 5 recipients per batch
      120000,  // 2 minutes (120,000 ms) pause between batches
      (progress) => {
        campaign.successful_count = progress.sentCount;
        campaign.updated_at = new Date();
      }
    );

    results.forEach((res, idx) => {
      if (res.status === 'fulfilled') {
        campaign.recipients[idx].status = 'sent';
        successCount++;
      } else {
        campaign.recipients[idx].status = 'failed';
        failCount++;
      }
    });

    campaign.status = 'completed';
    campaign.successful_count = successCount;
    campaign.failed_count = failCount;
    campaign.updated_at = new Date();

    return {
      success: true,
      campaignId,
      totalRecipients: campaign.total_recipients,
      successfulCount: successCount,
      failedCount: failCount
    };
  }
}

module.exports = new CampaignService();
