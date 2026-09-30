import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Calendar, Clock, MessageSquare, CheckCircle2, AlertCircle, Smartphone } from 'lucide-react';
import WhatsAppConnectModal from '../components/WhatsAppConnectModal';

export default function DashboardHome() {
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);

  const appointments = [
    { id: 1, patient: 'Rahul Kumar', doctor: 'Dr. Amit Sharma', time: '09:30 AM', status: 'Confirmed' },
    { id: 2, patient: 'Priya Singh', doctor: 'Dr. Neha Verma', time: '10:15 AM', status: 'Waiting' },
    { id: 3, patient: 'Arjun Singh', doctor: 'Dr. Raj Kumar', time: '11:00 AM', status: 'Confirmed' },
    { id: 4, patient: 'Sunita Devi', doctor: 'Dr. Priya Gupta', time: '11:45 AM', status: 'Waiting' },
    { id: 5, patient: 'Kavita Verma', doctor: 'Dr. Rajesh Patel', time: '02:00 PM', status: 'Confirmed' }
  ];

  const followups = [
    { id: 1, patient: 'Anita Devi', date: 'Tomorrow', doctor: 'Dr. Neha Verma', status: 'Pending' },
    { id: 2, patient: 'Sanjay Gupta', date: '25 Sep', doctor: 'Dr. Amit Sharma', status: 'Scheduled' },
    { id: 3, patient: 'Ramesh Kumar', date: '28 Sep', doctor: 'Dr. Raj Kumar', status: 'Scheduled' }
  ];

  const activities = [
    { id: 1, title: 'Patient registered', desc: 'Ramesh Kumar was added', time: '10 mins ago' },
    { id: 2, title: 'Appointment booked', desc: 'Sunita Devi booked Dr. Neha Verma', time: '25 mins ago' },
    { id: 3, title: 'Follow-up message sent', desc: 'Reminder sent to Rahul Kumar', time: '1 hour ago' },
    { id: 4, title: 'Doctor added', desc: 'Dr. Amit Sharma was added', time: '2 hours ago' },
    { id: 5, title: 'Campaign completed', desc: 'Health Camp Notice sent to 1,284 patients', time: '3 hours ago' }
  ];

  return (
    <div className="space-y-4">
      {/* Dashboard Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-[#e5e7eb]">
        <div>
          <h2 className="text-2xl font-bold text-[#111827]">Dashboard</h2>
          <p className="text-xs text-[#6b7280] mt-0.5">Hospital overview and today's activity.</p>
        </div>

        <button 
          onClick={() => setShowWhatsAppModal(true)}
          className="wp-button-primary mt-2 sm:mt-0 flex items-center gap-1.5"
        >
          <Smartphone className="w-4 h-4" /> Link WhatsApp Device
        </button>
      </div>

      {/* 4 Compact Statistic Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="admin-card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Total Patients</p>
            <p className="text-2xl font-bold text-[#111827] mt-1">1,284</p>
            <p className="text-[11px] text-[#16a34a] font-medium mt-0.5">↑ 12 this week</p>
          </div>
          <div className="p-2.5 bg-[#eff6ff] text-[#2563eb] rounded-md border border-[#bfdbfe]">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="admin-card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Today's Appointments</p>
            <p className="text-2xl font-bold text-[#111827] mt-1">42</p>
            <p className="text-[11px] text-[#2563eb] font-medium mt-0.5">32 confirmed, 10 waiting</p>
          </div>
          <div className="p-2.5 bg-[#dcfce7] text-[#16a34a] rounded-md border border-[#bbf7d0]">
            <Calendar className="w-5 h-5" />
          </div>
        </div>

        <div className="admin-card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Pending Follow-ups</p>
            <p className="text-2xl font-bold text-[#111827] mt-1">18</p>
            <p className="text-[11px] text-[#d97706] font-medium mt-0.5">Due for reminder today</p>
          </div>
          <div className="p-2.5 bg-[#fef3c7] text-[#d97706] rounded-md border border-[#fde68a]">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="admin-card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Messages Sent Today</p>
            <p className="text-2xl font-bold text-[#111827] mt-1">326</p>
            <p className="text-[11px] text-[#16a34a] font-medium mt-0.5">WhatsApp delivery 99.2%</p>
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
            <Link to="/appointments" className="text-xs text-[#2563eb] hover:underline font-semibold">
              View All
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {appointments.map((apt) => (
                  <tr key={apt.id}>
                    <td className="font-bold text-[#111827]">{apt.patient}</td>
                    <td>{apt.doctor}</td>
                    <td className="font-mono text-xs font-semibold">{apt.time}</td>
                    <td>
                      <span className={apt.status === 'Confirmed' ? 'badge badge-success' : 'badge badge-warning'}>
                        {apt.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* RIGHT COLUMN: Upcoming Follow-ups & System Status (1 Col) */}
        <div className="space-y-4">
          {/* Upcoming Follow-ups Table Card */}
          <div className="admin-card space-y-3">
            <div className="flex items-center justify-between border-b border-[#e5e7eb] pb-2">
              <h3 className="font-bold text-[#111827] text-sm">Upcoming Follow-ups</h3>
              <Link to="/followups" className="text-xs text-[#2563eb] hover:underline font-semibold">
                View All
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Patient</th>
                    <th>Date</th>
                    <th>Doctor</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {followups.map((fol) => (
                    <tr key={fol.id}>
                      <td className="font-bold text-[#111827]">{fol.patient}</td>
                      <td className="font-mono text-xs">{fol.date}</td>
                      <td className="text-xs">{fol.doctor}</td>
                      <td>
                        <span className={fol.status === 'Pending' ? 'badge badge-warning' : 'badge badge-info'}>
                          {fol.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* System Status Compact Card */}
          <div className="admin-card space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#e5e7eb] pb-2">
              <h3 className="font-bold text-[#111827] text-sm">System Status</h3>
              <button 
                onClick={() => setShowWhatsAppModal(true)}
                className="text-[11px] text-[#2563eb] hover:underline font-bold"
              >
                Configure Device
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div 
                onClick={() => setShowWhatsAppModal(true)}
                className="flex items-center justify-between py-1 border-b border-[#f3f4f6] cursor-pointer hover:bg-slate-50 px-1 rounded transition-colors"
              >
                <span className="text-[#4b5563]">WhatsApp Gateway</span>
                <span className="flex items-center gap-1.5 font-bold text-[#16a34a]">
                  <span className="w-2 h-2 rounded-full bg-[#16a34a]"></span> Connected
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#f3f4f6]">
                <span className="text-[#4b5563]">Automation</span>
                <span className="flex items-center gap-1.5 font-bold text-[#16a34a]">
                  <span className="w-2 h-2 rounded-full bg-[#16a34a]"></span> Running
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#f3f4f6]">
                <span className="text-[#4b5563]">Database</span>
                <span className="flex items-center gap-1.5 font-bold text-[#16a34a]">
                  <span className="w-2 h-2 rounded-full bg-[#16a34a]"></span> Connected
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-[#4b5563]">AI Service</span>
                <span className="flex items-center gap-1.5 font-bold text-[#16a34a]">
                  <span className="w-2 h-2 rounded-full bg-[#16a34a]"></span> Healthy
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activity Timeline */}
      <div className="admin-card space-y-3">
        <h3 className="font-bold text-[#111827] text-sm border-b border-[#e5e7eb] pb-2">Recent Activity</h3>
        <div className="space-y-2 text-xs">
          {activities.map((act) => (
            <div key={act.id} className="flex justify-between items-center py-1.5 border-b border-[#f3f4f6] last:border-0">
              <div>
                <span className="font-bold text-[#111827]">{act.title}: </span>
                <span className="text-[#4b5563]">{act.desc}</span>
              </div>
              <span className="text-[11px] text-[#9ca3af] font-mono shrink-0 ml-2">{act.time}</span>
            </div>
          ))}
        </div>
      </div>

      {/* WhatsApp Connect Modal */}
      <WhatsAppConnectModal 
        isOpen={showWhatsAppModal} 
        onClose={() => setShowWhatsAppModal(false)} 
      />
    </div>
  );
}
