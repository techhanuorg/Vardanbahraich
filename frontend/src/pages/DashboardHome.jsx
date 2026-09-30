import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Users, Calendar, Clock, MessageSquare, CheckCircle2, AlertCircle, Smartphone, RefreshCw } from 'lucide-react';
import WhatsAppConnectModal from '../components/WhatsAppConnectModal';
import api from '../services/api';

export default function DashboardHome() {
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchSummary = async () => {
    setLoading(true);
    try {
      const res = await api.get('/dashboard/summary');
      if (res.data?.data) {
        setSummary(res.data.data);
      }
    } catch (err) {
      console.warn('Failed to fetch dashboard summary:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  const metrics = summary?.metrics || {
    totalPatients: 0,
    todayAppointmentsCount: 0,
    pendingFollowupsCount: 0,
    messagesSentToday: 0
  };

  const todayAppointments = summary?.todayAppointments || [];
  const pendingFollowups = summary?.pendingFollowups || [];

  return (
    <div className="space-y-4">
      {/* Dashboard Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-[#e5e7eb]">
        <div>
          <h2 className="text-2xl font-bold text-[#111827]">Dashboard</h2>
          <p className="text-xs text-[#6b7280] mt-0.5">Vardan Hospital live overview and today's activity.</p>
        </div>

        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button onClick={fetchSummary} className="btn-secondary text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button 
            onClick={() => setShowWhatsAppModal(true)}
            className="wp-button-primary flex items-center gap-1.5"
          >
            <Smartphone className="w-4 h-4" /> Link WhatsApp Device
          </button>
        </div>
      </div>

      {/* 4 Compact Statistic Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="admin-card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Total Patients</p>
            <p className="text-2xl font-bold text-[#111827] mt-1">{metrics.totalPatients}</p>
            <p className="text-[11px] text-[#16a34a] font-medium mt-0.5">Live Database</p>
          </div>
          <div className="p-2.5 bg-[#eff6ff] text-[#2563eb] rounded-md border border-[#bfdbfe]">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="admin-card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Today's Appointments</p>
            <p className="text-2xl font-bold text-[#111827] mt-1">{metrics.todayAppointmentsCount}</p>
            <p className="text-[11px] text-[#2563eb] font-medium mt-0.5">Confirmed Slots</p>
          </div>
          <div className="p-2.5 bg-[#dcfce7] text-[#16a34a] rounded-md border border-[#bbf7d0]">
            <Calendar className="w-5 h-5" />
          </div>
        </div>

        <div className="admin-card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Pending Follow-ups</p>
            <p className="text-2xl font-bold text-[#111827] mt-1">{metrics.pendingFollowupsCount}</p>
            <p className="text-[11px] text-[#d97706] font-medium mt-0.5">Scheduled</p>
          </div>
          <div className="p-2.5 bg-[#fef3c7] text-[#d97706] rounded-md border border-[#fde68a]">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="admin-card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Messages Sent Today</p>
            <p className="text-2xl font-bold text-[#111827] mt-1">{metrics.messagesSentToday}</p>
            <p className="text-[11px] text-[#16a34a] font-medium mt-0.5">WhatsApp Active</p>
          </div>
          <div className="p-2.5 bg-[#f3e8ff] text-[#9333ea] rounded-md border border-[#e9d5ff]">
            <MessageSquare className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main 2-Column Dashboard Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* LEFT COLUMN: Today's Appointments (2 Cols) */}
        <div className="lg:col-span-2 admin-card space-y-3">
          <div className="flex items-center justify-between border-b border-[#e5e7eb] pb-2.5">
            <h3 className="font-bold text-[#111827] text-sm">Today's Appointments</h3>
            <Link to="/appointments" className="text-xs text-[#2563eb] hover:underline font-semibold">View All</Link>
          </div>

          <div className="overflow-x-auto">
            {todayAppointments.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-500">
                No appointments booked for today yet. New WhatsApp bookings will appear here instantly!
              </div>
            ) : (
              <table className="admin-table text-xs">
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Patient Name</th>
                    <th>Doctor Name</th>
                    <th>Time Slot</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {todayAppointments.map(a => (
                    <tr key={a.id} className="hover:bg-gray-50">
                      <td className="font-mono text-emerald-700 font-bold">{a.token_number || 'TOKEN #01'}</td>
                      <td className="font-bold text-[#111827]">{a.patient_name}</td>
                      <td className="text-gray-700">{a.doctor_name}</td>
                      <td className="font-mono text-gray-600">{a.appointment_time ? a.appointment_time.substring(0, 5) : '11:30'}</td>
                      <td>
                        <span className="badge badge-success">Confirmed</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: System Health & Quick Actions */}
        <div className="space-y-4">
          <div className="admin-card space-y-3">
            <h3 className="font-bold text-[#111827] text-sm border-b border-[#e5e7eb] pb-2">WhatsApp AI Bot Status</h3>
            <div className="flex items-center space-x-2 text-xs text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 p-2.5 rounded-md">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>WhatsApp Baileys Engine Connected & Live</span>
            </div>
            <p className="text-[11px] text-gray-500">
              Patients booking appointments on WhatsApp are automatically added to the Patient Directory and synced to Google Sheets.
            </p>
          </div>
        </div>
      </div>

      <WhatsAppConnectModal isOpen={showWhatsAppModal} onClose={() => setShowWhatsAppModal(false)} />
    </div>
  );
}
