import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { User, Phone, Calendar, MessageSquare, Clock, ArrowLeft, Edit, Plus } from 'lucide-react';

export default function PatientProfilePage() {
  const { id } = useParams();
  const [activeTab, setActiveTab] = useState('Overview');

  const patient = {
    id: id || '1',
    name: 'Ramesh Kumar',
    phone: '98765 43210',
    age: 42,
    gender: 'Male',
    address: 'Model Town, Delhi',
    registeredAt: '2026-09-14',
    doctor: 'Dr. Amit Sharma',
    department: 'Cardiology',
    status: 'Active'
  };

  const appointments = [
    { id: 101, date: '2026-09-23', time: '09:30 AM', doctor: 'Dr. Amit Sharma', department: 'Cardiology', status: 'Confirmed' },
    { id: 102, date: '2026-08-15', time: '11:00 AM', doctor: 'Dr. Amit Sharma', department: 'Cardiology', status: 'Completed' }
  ];

  const followups = [
    { id: 201, date: '2026-09-30', reason: '10-day medication review', status: 'Scheduled', doctor: 'Dr. Amit Sharma' }
  ];

  const messages = [
    { id: 301, sender: 'Patient', text: 'Kal doctor ko dikhana hai.', time: '10:10 AM' },
    { id: 302, sender: 'Bot', text: 'Ji. Aap Dr. Amit Sharma se appointment lena chahte hain?', time: '10:11 AM' },
    { id: 303, sender: 'Patient', text: 'Haan.', time: '10:12 AM' }
  ];

  return (
    <div className="space-y-4">
      {/* Back Button */}
      <div>
        <Link to="/patients" className="text-xs text-slate-500 hover:text-[#2563eb] flex items-center gap-1 font-semibold">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Patients List
        </Link>
      </div>

      {/* Patient Profile Header Card */}
      <div className="wp-card flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          <div className="w-14 h-14 bg-slate-100 border border-slate-300 rounded-md flex items-center justify-center text-slate-600 font-bold text-lg">
            RK
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-xl font-bold text-slate-800">{patient.name}</h2>
              <span className="wp-badge-success">{patient.status}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1 font-medium">
              <span className="font-mono text-slate-700 font-bold">📱 {patient.phone}</span>
              <span>•</span>
              <span>Age {patient.age}</span>
              <span>•</span>
              <span>{patient.gender}</span>
              <span>•</span>
              <span>{patient.address}</span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-2">
          <button className="wp-button-secondary">
            <Edit className="w-3.5 h-3.5" /> Edit Profile
          </button>
          <Link to="/appointments" className="wp-button-primary">
            <Plus className="w-3.5 h-3.5" /> Book Appointment
          </Link>
          <Link to="/messages" className="wp-button-secondary">
            <MessageSquare className="w-3.5 h-3.5" /> Send Message
          </Link>
        </div>
      </div>

      {/* Tabs Menu */}
      <div className="wp-card p-0 border-b-0 overflow-hidden">
        <div className="flex border-b border-slate-200 bg-slate-50 text-xs font-semibold">
          {['Overview', 'Appointments', 'Follow-ups', 'Messages'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2.5 border-r border-slate-200 transition-colors ${
                activeTab === tab
                  ? 'bg-white text-[#2563eb] border-t-2 border-t-[#2563eb] font-bold'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="p-4 bg-white">
          {activeTab === 'Overview' && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-slate-800 border-b border-slate-200 pb-2">Patient Activity Timeline</h3>
              <div className="space-y-3 text-xs">
                <div className="flex items-start space-x-3 pb-3 border-b border-slate-100">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 mt-1.5"></div>
                  <div>
                    <p className="font-bold text-slate-800">Appointment Confirmed with Dr. Amit Sharma</p>
                    <p className="text-slate-500">23 Sep 2026 at 09:30 AM (Cardiology)</p>
                  </div>
                </div>

                <div className="flex items-start space-x-3 pb-3 border-b border-slate-100">
                  <div className="w-2 h-2 rounded-full bg-blue-500 mt-1.5"></div>
                  <div>
                    <p className="font-bold text-slate-800">WhatsApp Inquiry Processed</p>
                    <p className="text-slate-500">Automated appointment booking confirmation sent.</p>
                  </div>
                </div>

                <div className="flex items-start space-x-3">
                  <div className="w-2 h-2 rounded-full bg-slate-400 mt-1.5"></div>
                  <div>
                    <p className="font-bold text-slate-800">Patient Record Registered</p>
                    <p className="text-slate-500">Added to hospital system on {patient.registeredAt}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'Appointments' && (
            <table className="wp-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Time</th>
                  <th>Doctor</th>
                  <th>Department</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {appointments.map(a => (
                  <tr key={a.id}>
                    <td className="font-mono">{a.date}</td>
                    <td className="font-mono font-semibold">{a.time}</td>
                    <td className="font-bold">{a.doctor}</td>
                    <td>{a.department}</td>
                    <td><span className="wp-badge-success">{a.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'Follow-ups' && (
            <table className="wp-table">
              <thead>
                <tr>
                  <th>Follow-up Date</th>
                  <th>Reason</th>
                  <th>Doctor</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {followups.map(f => (
                  <tr key={f.id}>
                    <td className="font-mono">{f.date}</td>
                    <td>{f.reason}</td>
                    <td className="font-bold">{f.doctor}</td>
                    <td><span className="wp-badge-info">{f.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'Messages' && (
            <div className="space-y-2 bg-slate-50 p-3 border border-slate-200 rounded-md">
              {messages.map(m => (
                <div key={m.id} className={`p-2.5 rounded-md text-xs border ${m.sender === 'Patient' ? 'bg-white border-slate-300' : 'bg-blue-50 border-blue-200 text-blue-900'}`}>
                  <p className="font-bold">{m.sender}</p>
                  <p className="mt-0.5">{m.text}</p>
                  <span className="text-[10px] text-slate-400 block text-right">{m.time}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
