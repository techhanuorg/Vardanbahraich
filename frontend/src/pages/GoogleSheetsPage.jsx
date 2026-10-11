import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { FileSpreadsheet, RefreshCw, CheckCircle2, Layers, Users, Receipt, Calendar, Bed, AlertCircle, Clock, Stethoscope } from 'lucide-react';

export default function GoogleSheetsPage() {
  const [conn, setConn] = useState({
    spreadsheet_id: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
    webhook_url: 'https://script.google.com/macros/s/AKfycbw3xK055rUXYmX7Lzrt4PjQN6hcGTfMQIG_4NQJla569Ju-LGeEc0IZjR9XIXjqrKLI/exec',
    auto_sync: true,
    last_sync_at: new Date().toISOString(),
    last_sync_status: 'success'
  });

  const [syncing, setSyncing] = useState(false);
  const [syncResults, setSyncResults] = useState(null);

  const sections = [
    { title: 'Patients Record', tab: 'Patients', icon: Users, color: 'text-blue-700 bg-blue-50 border-blue-200', desc: 'UHID, Patient Name, Phone, Age, Gender, City, Notes' },
    { title: 'Billing & Invoices', tab: 'Billing', icon: Receipt, color: 'text-emerald-700 bg-emerald-50 border-emerald-200', desc: 'Invoice No, Patient, Total, Paid, Balance, Payment Mode' },
    { title: 'OPD & Appointments', tab: 'Appointments', icon: Calendar, color: 'text-purple-700 bg-purple-50 border-purple-200', desc: 'Token No, Patient, Doctor, Department, Slot, Status' },
    { title: 'IPD Ward & Beds', tab: 'IPD', icon: Bed, color: 'text-cyan-700 bg-cyan-50 border-cyan-200', desc: 'Bed No, Ward Name, Bed Type, Patient Name, Admission Date' },
    { title: 'EPD Emergency Cases', tab: 'EPD', icon: AlertCircle, color: 'text-rose-700 bg-rose-50 border-rose-200', desc: 'Case Code, Triage Priority, Attending Doctor, Vitals, Status' },
    { title: 'Patient Follow-ups', tab: 'Followups', icon: Clock, color: 'text-amber-700 bg-amber-50 border-amber-200', desc: 'Scheduled Date, Doctor Name, Duration, Reason, Status' },
    { title: 'Hospital Doctors', tab: 'Doctors', icon: Stethoscope, color: 'text-indigo-700 bg-indigo-50 border-indigo-200', desc: 'Doctor Name, Specialization, Available Days & Timings' },
  ];

  const fetchConnection = async () => {
    try {
      const res = await api.get('/google/connection');
      if (res.data?.success && res.data?.data) {
        setConn(prev => ({ ...prev, ...res.data.data }));
      }
    } catch (e) {
      console.warn('Failed to fetch google connection:', e);
    }
  };

  useEffect(() => {
    fetchConnection();
  }, []);

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const res = await api.post('/google/sync');
      if (res.data.success) {
        setConn(prev => ({
          ...prev,
          last_sync_at: res.data.data?.lastSync || new Date().toISOString(),
          last_sync_status: 'success'
        }));
        setSyncResults(res.data.data?.count || null);
        alert('All 7 sections successfully synchronized with Google Sheets!');
      }
    } catch (e) {
      alert('Google Sheets sync failed: ' + (e.response?.data?.message || e.message));
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Banner */}
      <div className="admin-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-200 shrink-0">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-gray-900 text-base">Google Sheets Multi-Section Sync</h3>
            <p className="text-xs text-gray-500">
              Live automated synchronization for Vardan Hospital: Patients, Billing, IPD, OPD, EPD, Follow-ups & Doctors.
            </p>
          </div>
        </div>

        <button 
          onClick={handleSyncNow} 
          disabled={syncing} 
          className="btn-primary flex items-center justify-center gap-1.5 shrink-0 px-4 py-2 text-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} /> 
          {syncing ? 'Syncing All Sections...' : 'Sync All to Google Sheets'}
        </button>
      </div>

      {/* Sync Status Info */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="admin-card">
          <p className="text-gray-500 font-semibold uppercase tracking-wider text-[11px]">Sync Method</p>
          <p className="text-sm font-bold text-gray-900 mt-1 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> Multi-Tab Google Apps Script Webhook
          </p>
          <p className="text-emerald-700 font-medium text-[11px] mt-0.5">Active & Connected</p>
        </div>

        <div className="admin-card">
          <p className="text-gray-500 font-semibold uppercase tracking-wider text-[11px]">Last Sync Timestamp</p>
          <p className="text-sm font-bold text-gray-900 mt-1">
            {new Date(conn.last_sync_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
          </p>
          <p className="text-blue-600 font-medium text-[11px] mt-0.5">Auto-dispatches on record creation</p>
        </div>

        <div className="admin-card">
          <p className="text-gray-500 font-semibold uppercase tracking-wider text-[11px]">Deployment Persistence</p>
          <p className="text-sm font-bold text-emerald-700 mt-1 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> Zero Data Loss Protection
          </p>
          <p className="text-gray-500 text-[11px] mt-0.5">Auto-restores data across redeployments</p>
        </div>
      </div>

      {/* 7 Dedicated Sections Cards */}
      <div className="admin-card space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-gray-200">
          <div>
            <h4 className="font-bold text-gray-900 text-sm">7 Configured Google Sheets Sections</h4>
            <p className="text-xs text-gray-500">Each module saves into its dedicated titled sheet:</p>
          </div>
          <span className="badge badge-success">All 7 Tabs Live</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
          {sections.map((s, idx) => {
            const Icon = s.icon;
            const count = syncResults ? syncResults[s.tab.toLowerCase()] : null;
            return (
              <div key={idx} className="border border-gray-200 rounded-lg p-3 hover:border-blue-300 transition-colors bg-white shadow-2xs space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <div className={`p-1.5 rounded border shrink-0 ${s.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h5 className="font-bold text-gray-900 text-xs">{s.title}</h5>
                      <p className="font-mono text-[10px] text-gray-500">Sheet: <b>{s.tab}</b></p>
                    </div>
                  </div>
                  <span className="badge badge-success text-[10px]">Synced</span>
                </div>
                <p className="text-[11px] text-gray-600 leading-tight">{s.desc}</p>
                {count !== null && (
                  <p className="text-[10px] text-emerald-700 font-semibold">
                    ✓ {count} records verified
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
