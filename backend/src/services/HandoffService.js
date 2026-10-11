const { mockDb } = require('../db');

class HandoffService {
  /**
   * Trigger Human Escalation
   */
  async triggerHandoff(hospitalId, { conversationId, patientId, phone, reason }) {
    const existingHandoff = mockDb.human_handoffs.find(h => h.hospital_id === hospitalId && h.patient_id === patientId && h.status !== 'resolved');
    if (existingHandoff) {
      return existingHandoff;
    }

    const patient = mockDb.patients.find(p => p.id === patientId);

    const newHandoff = {
      id: 'hho_' + Date.now(),
      hospital_id: hospitalId,
      conversation_id: conversationId || 'conv_' + patientId,
      patient_id: patientId,
      patient_name: patient ? patient.name : 'Unknown Patient',
      phone: phone || (patient ? patient.phone : ''),
      trigger_reason: reason || 'Staff help requested',
      status: 'pending',
      assigned_staff_id: null,
      created_at: new Date()
    };

    mockDb.human_handoffs.unshift(newHandoff);

    // Update conversation state to pause automated AI replies
    if (!mockDb.conversations) mockDb.conversations = [];
    let conv = mockDb.conversations.find(c => c.hospital_id === hospitalId && c.patient_id === patientId);
    if (!conv) {
      conv = { id: newHandoff.conversation_id, hospital_id: hospitalId, patient_id: patientId, phone: newHandoff.phone, is_human_handoff: true, created_at: new Date() };
      mockDb.conversations.push(conv);
    } else {
      conv.is_human_handoff = true;
    }


    return newHandoff;
  }

  /**
   * List Handoff Queue for Staff Dashboard
   */
  async listHandoffQueue(hospitalId, status = 'pending') {
    return mockDb.human_handoffs.filter(h => h.hospital_id === hospitalId && (status === 'all' || h.status === status));
  }

  /**
   * Staff takeover / Assign Staff
   */
  async assignStaff(hospitalId, handoffId, staffUserId) {
    const handoff = mockDb.human_handoffs.find(h => h.hospital_id === hospitalId && h.id === handoffId);
    if (!handoff) return null;

    handoff.status = 'assigned';
    handoff.assigned_staff_id = staffUserId;
    handoff.updated_at = new Date();

    return handoff;
  }

  /**
   * Resolve Handoff & Resume AI Auto-reply
   */
  async resolveHandoff(hospitalId, handoffId) {
    const handoff = mockDb.human_handoffs.find(h => h.hospital_id === hospitalId && h.id === handoffId);
    if (!handoff) return null;

    handoff.status = 'resolved';
    handoff.resolved_at = new Date();

    // Resume AI auto-reply
    const conv = mockDb.conversations.find(c => c.hospital_id === hospitalId && c.patient_id === handoff.patient_id);
    if (conv) {
      conv.is_human_handoff = false;
    }

    return handoff;
  }
}

module.exports = new HandoffService();
