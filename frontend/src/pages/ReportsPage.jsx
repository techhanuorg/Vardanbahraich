import React, { useState, useEffect } from 'react';
import { Download, RefreshCw, ShieldCheck, Printer, UserX, UserCheck, Users, CalendarX } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { printConsentCompliancePdf } from '../utils/pdfPrint';

export default function ReportsPage() {
  const { authHeader, role } = useAuth();
  const [loading, setLoading] = useState(true);
  const [reports, setReports] = useState({
    totalAppointments: 0,
    completedCount: 0,
    cancelledCount: 0,
    noShowCount: 0,
    noShowRate: 0,
    fulfillmentRate: 100,
    totalPatients: 0,
    newPatientsThisMonth: 0,
    returningPatientsCount: 0,
    retentionRate: 0,
    totalFollowups: 0,
    followupResponseRate: 100,
    totalMessages: 0,
    appointmentsByDepartment: [],
    doctorUtilization: [],
    monthlyPatientRegistrationTrend: [],
    consentSummary: { totalLogs: 0, optedOutPatients: 0, optedInPatients: 0 }
  });

  const [consentLogs, setConsentLogs] = useState([]);
  const [optedOutPatients, setOptedOutPatients] = useState([]);
  const [consentPhone, setConsentPhone] = useState('');
  const [consentReason, setConsentReason] = useState('Patient request');

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const [repRes, cRes] = await Promise.all([
        api.get('/reports/summary'),
        role === 'HOSPITAL_ADMIN' || role === 'SUPER_ADMIN' || role === 'RECEPTIONIST'
          ? api.get('/compliance/consent-logs').catch(() => null)
          : null
      ]);
      if (repRes.data?.success) {
        setReports(repRes.data.data);
      }
      if (cRes?.data?.success) {
        setConsentLogs(cRes.data.data.logs || []);
        setOptedOutPatients(cRes.data.data.optedOutPatients || []);
      }
    } catch (err) {
      console.warn('Failed to load reports summary:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleConsent = async (phone, optOut) => {
    if (!phone.trim()) return;
    try {
      await api.post('/compliance/consent', { phone: phone.trim(), optOut, reason: consentReason });
      setConsentPhone('');
      fetchReports();
    } catch (err) {
      alert(err.response?.data?.message || 'Consent update failed');
    }
  };

  const handleDownloadConsentCsv = async () => {
    try {
      const res = await fetch('/api/compliance/consent-logs?format=csv', { headers: authHeader() });
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vardan_dpdp_consent_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('Failed to download consent CSV');
    }
  };

  const handleExportSummaryJson = () => {
    const blob = new Blob([JSON.stringify(reports, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vardan_analytics_summary_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-slate-200 gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Reports, Retention, No-Show &amp; DPDP Consent</h2>
          <p className="text-xs text-slate-500">Live clinical operational analytics, doctor slot capacity, patient retention, and DPDP WhatsApp compliance ledger.</p>
        </div>

        <div className="flex items-center space-x-2">
          <button type="button" onClick={fetchReports} className="btn-secondary text-xs py-1.5 px-3" disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button type="button" onClick={handleExportSummaryJson} className="btn-primary text-xs py-1.5 px-3">
            <Download className="w-3.5 h-3.5" /> Export Analytics JSON
          </button>
        </div>
      </div>

      {/* Summary + Retention & No-Show Analytics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="admin-card">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Appointments</p>
          <h3 className="text-xl font-bold text-slate-800 mt-1">{reports.totalAppointments.toLocaleString()}</h3>
          <p className="text-[11px] text-emerald-700 font-medium">{reports.fulfillmentRate}% Fulfillment Rate</p>
        </div>

        <div className="admin-card border-l-4 border-l-rose-600">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1">
            <CalendarX className="w-3.5 h-3.5 text-rose-600" /> No-Show Rate
          </p>
          <h3 className="text-xl font-bold text-rose-700 mt-1">{reports.noShowRate}%</h3>
          <p className="text-[11px] text-gray-600 font-medium">{reports.noShowCount} missed • {reports.cancelledCount} cancelled</p>
        </div>

        <div className="admin-card border-l-4 border-l-emerald-600">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-emerald-700" /> Retention Rate
          </p>
          <h3 className="text-xl font-bold text-emerald-700 mt-1">{reports.retentionRate}%</h3>
          <p className="text-[11px] text-gray-600 font-medium">{reports.returningPatientsCount} repeat-visit patients</p>
        </div>

        <div className="admin-card">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Registered Patients</p>
          <h3 className="text-xl font-bold text-slate-800 mt-1">{reports.totalPatients.toLocaleString()}</h3>
          <p className="text-[11px] text-blue-700 font-medium">+{reports.newPatientsThisMonth} this month</p>
        </div>

        <div className="admin-card">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Follow-ups</p>
          <h3 className="text-xl font-bold text-slate-800 mt-1">{reports.totalFollowups.toLocaleString()}</h3>
          <p className="text-[11px] text-emerald-700 font-medium">{reports.followupResponseRate}% Response</p>
        </div>

        <div className="admin-card">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">DPDP Opt-Outs</p>
          <h3 className="text-xl font-bold text-amber-700 mt-1">{reports.consentSummary?.optedOutPatients ?? 0}</h3>
          <p className="text-[11px] text-gray-600 font-medium">{reports.consentSummary?.optedInPatients ?? 0} active opt-in</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="admin-card space-y-3">
          <h3 className="font-bold text-slate-800 text-xs border-b border-slate-200 pb-2">Appointments by Department</h3>
          <div className="space-y-2 text-xs pt-1">
            {reports.appointmentsByDepartment && reports.appointmentsByDepartment.length > 0 ? (
              reports.appointmentsByDepartment.map((d, i) => (
                <div key={i} className="flex items-center space-x-3">
                  <span className="w-28 text-slate-600 font-semibold truncate">{d.dept}</span>
                  <div className="flex-1 bg-slate-100 rounded-sm h-3 overflow-hidden border border-slate-200">
                    <div className="bg-[#2563eb] h-full transition-all duration-300" style={{ width: `${Math.max(d.percent, 5)}%` }}></div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 w-10 text-right">{d.count}</span>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 py-4 text-center">No department bookings logged yet.</p>
            )}
          </div>
        </div>

        <div className="admin-card space-y-3">
          <h3 className="font-bold text-slate-800 text-xs border-b border-slate-200 pb-2">Monthly Patient Registration Trend</h3>
          <div className="flex items-end justify-between h-40 pt-4 px-2 border-b border-slate-200">
            {reports.monthlyPatientRegistrationTrend && reports.monthlyPatientRegistrationTrend.length > 0 ? (
              reports.monthlyPatientRegistrationTrend.map((m, i) => {
                const maxVal = Math.max(...reports.monthlyPatientRegistrationTrend.map((t) => t.val), 1);
                const barHeight = Math.max(Math.round((m.val / maxVal) * 100), 8);
                return (
                  <div key={i} className="flex flex-col items-center flex-1 space-y-1">
                    <span className="text-[10px] font-mono font-bold text-slate-600">{m.val}</span>
                    <div className="w-8 bg-[#2563eb] rounded-t-sm transition-all duration-300" style={{ height: `${barHeight}px` }}></div>
                    <span className="text-[10px] font-semibold text-slate-500">{m.month}</span>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-slate-400 py-4 text-center w-full">No monthly trends recorded.</p>
            )}
          </div>
        </div>
      </div>

      {/* Doctor Slot Utilization Analytics */}
      <div className="admin-card space-y-3">
        <h3 className="font-bold text-slate-800 text-sm border-b border-slate-200 pb-2">Doctor OPD Slot Utilization &amp; No-Show Breakdown</h3>
        <div className="overflow-x-auto">
          <table className="admin-table text-xs">
            <thead>
              <tr>
                <th>Consultant Doctor</th>
                <th>Specialty</th>
                <th>Today&apos;s Load (16 Slots)</th>
                <th>Total Booked</th>
                <th>Completed</th>
                <th>No-Show</th>
                <th>Cancelled</th>
              </tr>
            </thead>
            <tbody>
              {(reports.doctorUtilization || []).map((doc) => (
                <tr key={doc.id}>
                  <td className="font-bold">{doc.name}</td>
                  <td>{doc.specialization}</td>
                  <td className="min-w-[160px]">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-slate-100 h-2.5 rounded overflow-hidden border border-slate-200">
                        <div className="bg-emerald-600 h-full" style={{ width: `${doc.todayUtilPercent}%` }} />
                      </div>
                      <span className="font-mono text-[11px]">{doc.bookedToday}/{doc.todayCapacity} ({doc.todayUtilPercent}%)</span>
                    </div>
                  </td>
                  <td className="font-bold">{doc.totalBooked} ({doc.sharePercent}%)</td>
                  <td className="text-emerald-700 font-semibold">{doc.completed}</td>
                  <td className="text-rose-700 font-semibold">{doc.noShow}</td>
                  <td className="text-gray-600">{doc.cancelled}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* DPDP Consent & Opt-out Compliance Log */}
      {(role === 'HOSPITAL_ADMIN' || role === 'SUPER_ADMIN' || role === 'RECEPTIONIST') && (
        <div className="admin-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div>
              <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                DPDP Act Patient Consent &amp; WhatsApp Opt-Out Compliance Log
              </h3>
              <p className="text-xs text-slate-500">Every registration consent, STOP opt-out, and START opt-in event with audit timestamps.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleDownloadConsentCsv} className="btn-secondary text-xs">
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button type="button" onClick={() => printConsentCompliancePdf(consentLogs, optedOutPatients)} className="btn-primary text-xs">
                <Printer className="w-3.5 h-3.5" /> Export DPDP PDF
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs bg-gray-50 p-2.5 rounded border border-gray-200">
            <input
              type="text"
              placeholder="Patient Phone (e.g. 9876543210)"
              value={consentPhone}
              onChange={(e) => setConsentPhone(e.target.value)}
              className="admin-input w-48"
            />
            <input
              type="text"
              placeholder="Compliance Reason"
              value={consentReason}
              onChange={(e) => setConsentReason(e.target.value)}
              className="admin-input w-56"
            />
            <button type="button" onClick={() => handleToggleConsent(consentPhone, true)} className="btn-danger py-1.5 px-3 text-xs">
              <UserX className="w-3.5 h-3.5" /> Record STOP Opt-Out
            </button>
            <button type="button" onClick={() => handleToggleConsent(consentPhone, false)} className="btn-secondary py-1.5 px-3 text-xs text-emerald-800">
              <UserCheck className="w-3.5 h-3.5" /> Record START Opt-In
            </button>
          </div>

          <div className="overflow-x-auto max-h-72">
            <table className="admin-table text-xs">
              <thead>
                <tr>
                  <th>Patient Name</th>
                  <th>Phone</th>
                  <th>Consent Status</th>
                  <th>Event Action</th>
                  <th>Source</th>
                  <th>Reason</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {consentLogs.length === 0 ? (
                  <tr><td colSpan={7} className="text-center py-5 text-gray-600">No DPDP consent events logged yet. New registrations &amp; STOP/START WhatsApp commands appear here automatically.</td></tr>
                ) : consentLogs.map((c) => (
                  <tr key={c.id}>
                    <td className="font-semibold">{c.patient_name || 'Patient'}</td>
                    <td className="font-mono">{c.phone}</td>
                    <td>
                      <span className={`badge ${c.consent_status === 'opted_out' ? 'badge-danger' : 'badge-success'}`}>
                        {c.consent_status}
                      </span>
                    </td>
                    <td className="font-mono font-semibold">{c.action}</td>
                    <td>{c.source}</td>
                    <td>{c.reason || '-'}</td>
                    <td className="text-[11px]">{c.recorded_at ? new Date(c.recorded_at).toLocaleString() : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
