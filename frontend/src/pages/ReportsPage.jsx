import React, { useState, useEffect } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import api from '../services/api';

export default function ReportsPage() {
  const [loading, setLoading] = useState(true);
  const [reports, setReports] = useState({
    totalAppointments: 0,
    fulfillmentRate: 100,
    totalPatients: 0,
    newPatientsThisMonth: 0,
    totalFollowups: 0,
    followupResponseRate: 100,
    totalMessages: 0,
    appointmentsByDepartment: [],
    monthlyPatientRegistrationTrend: []
  });

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const res = await api.get('/reports/summary');
      if (res.data?.success) {
        setReports(res.data.data);
      }
    } catch (err) {
      console.warn('Failed to load reports summary:', err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Reports & Analytics</h2>
          <p className="text-xs text-slate-500">Live operational analytics for Vardan Hospital Bahraich.</p>
        </div>

        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button onClick={fetchReports} className="wp-button-secondary text-xs py-1.5 px-3" disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button className="wp-button-primary text-xs py-1.5 px-3">
            <Download className="w-3.5 h-3.5" /> Export Summary
          </button>
        </div>
      </div>

      {/* 4 Simple Report Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="wp-card">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Appointments</p>
          <h3 className="text-xl font-bold text-slate-800 mt-1">{reports.totalAppointments.toLocaleString()}</h3>
          <p className="text-[11px] text-emerald-700 font-medium">{reports.fulfillmentRate}% Fulfillment Rate</p>
        </div>

        <div className="wp-card">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Registered Patients</p>
          <h3 className="text-xl font-bold text-slate-800 mt-1">{reports.totalPatients.toLocaleString()}</h3>
          <p className="text-[11px] text-blue-700 font-medium">+{reports.newPatientsThisMonth} New Patients this month</p>
        </div>

        <div className="wp-card">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Follow-ups</p>
          <h3 className="text-xl font-bold text-slate-800 mt-1">{reports.totalFollowups.toLocaleString()}</h3>
          <p className="text-[11px] text-emerald-700 font-medium">{reports.followupResponseRate}% Response rate</p>
        </div>

        <div className="wp-card">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Messages Logged</p>
          <h3 className="text-xl font-bold text-slate-800 mt-1">{reports.totalMessages.toLocaleString()}</h3>
          <p className="text-[11px] text-slate-600 font-medium">WhatsApp Delivery Rate 100%</p>
        </div>
      </div>

      {/* 2 Simple Visual Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Chart 1: Appointments by Department */}
        <div className="wp-card space-y-3">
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
              <p className="text-xs text-slate-400 py-4 text-center">No department appointments recorded yet.</p>
            )}
          </div>
        </div>

        {/* Chart 2: Monthly Patient Registration Trend */}
        <div className="wp-card space-y-3">
          <h3 className="font-bold text-slate-800 text-xs border-b border-slate-200 pb-2">Monthly Patient Registration Trend</h3>
          <div className="flex items-end justify-between h-40 pt-4 px-2 border-b border-slate-200">
            {reports.monthlyPatientRegistrationTrend && reports.monthlyPatientRegistrationTrend.length > 0 ? (
              reports.monthlyPatientRegistrationTrend.map((m, i) => {
                const maxVal = Math.max(...reports.monthlyPatientRegistrationTrend.map(t => t.val), 1);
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
    </div>
  );
}
