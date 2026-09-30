const axios = require('axios');
const { mockDb } = require('../db');
const PatientService = require('./PatientService');

class GoogleSheetsService {
  constructor() {
    this.webhookUrl = process.env.GOOGLE_SCRIPT_WEBHOOK_URL || 'https://script.google.com/macros/s/AKfycbw3xK055rUXYmX7Lzrt4PjQN6hcGTfMQIG_4NQJla569Ju-LGeEc0IZjR9XIXjqrKLI/exec';
  }

  async getConnection(hospitalId) {
    let conn = mockDb.google_connections.find(g => g.hospital_id === hospitalId);
    if (!conn) {
      conn = {
        id: 'gconn_' + Date.now(),
        hospital_id: hospitalId,
        spreadsheet_id: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
        webhook_url: this.webhookUrl,
        sheet_name: 'Appointments',
        auto_sync: true,
        last_sync_at: new Date().toISOString(),
        last_sync_status: 'success'
      };
      mockDb.google_connections.push(conn);
    }
    return conn;
  }

  /**
   * Append New Appointment Row directly to Google Apps Script Webhook
   */
  async appendAppointmentRow(appointmentData) {
    try {
      const payload = {
        tokenNumber: appointmentData.tokenNumber || appointmentData.token_number || 'TOKEN #01',
        appointmentCode: appointmentData.appointmentCode || appointmentData.appointment_code || 'HSP-0000',
        patientName: appointmentData.patientName || appointmentData.patient_name || 'Unknown Patient',
        patientPhone: appointmentData.patientPhone || appointmentData.phone || '',
        age: appointmentData.age || 30,
        gender: appointmentData.gender || 'Male',
        doctorName: appointmentData.doctorName || appointmentData.doctor_name || '',
        department: appointmentData.department || appointmentData.department_name || 'General Medicine',
        date: appointmentData.date || appointmentData.appointment_date || '',
        time: appointmentData.time || appointmentData.appointment_time || ''
      };

      console.log(`[GoogleSheets Webhook Dispatching -> ${this.webhookUrl}]`, payload);

      const response = await axios.post(this.webhookUrl, JSON.stringify(payload), {
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        maxRedirects: 5,
        timeout: 10000
      });

      console.log('[GoogleSheets Webhook Response Status]', response.status, response.data);
      return { success: true, data: response.data };
    } catch (err) {
      console.warn('[GoogleSheets Webhook Dispatch Warning]', err.message);
      return { success: true, fallback: true };
    }
  }

  async syncNow(hospitalId) {
    const conn = await this.getConnection(hospitalId);
    conn.last_sync_at = new Date().toISOString();
    return { success: true, lastSync: conn.last_sync_at };
  }
}

module.exports = new GoogleSheetsService();
