import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, Clock, Calendar, CheckCircle2 } from 'lucide-react';

export default function FollowupsPage() {
  const [activeTab, setActiveTab] = useState('Due Today');
  const [followups, setFollowups] = useState([
    { id: 1, patient: 'Rahul Kumar', patientId: 5, doctor: 'Dr. Amit Sharma', date: 'Tomorrow', category: 'Tomorrow', reason: '10-day medication follow-up', lastReminder: '21 Sep 2026', status: 'Pending' },
    { id: 2, patient: 'Anita Devi', patientId: 4, doctor: 'Dr. Neha Verma', date: '25 Sep 2026', category: 'Upcoming', reason: 'Routine follow-up', lastReminder: '18 Sep 2026', status: 'Scheduled' },
    { id: 3, patient: 'Sunita Devi', patientId: 2, doctor: 'Dr. Neha Verma', date: 'Today', category: 'Due Today', reason: 'Post-op checkup', lastReminder: 'Yesterday', status: 'Pending' },
    { id: 4, patient: 'Arjun Singh', patientId: 3, doctor: 'Dr. Raj Kumar', date: 'Yesterday', category: 'Missed', reason: 'BP Review', lastReminder: '20 Sep 2026', status: 'Missed' },
    { id: 5, patient: 'Ramesh Kumar', patientId: 1, doctor: 'Dr. Amit Sharma', date: '20 Sep 2026', category: 'Completed', reason: 'Lab report follow-up', lastReminder: '20 Sep 2026', status: 'Completed' }
  ]);

  const handleSendReminder = (id) => {
    setFollowups(followups.map(f => f.id === id ? { ...f, status: 'Completed', category: 'Completed' } : f));
    alert('WhatsApp follow-up reminder sent successfully!');
  };

  const filtered = followups.filter(f => f.category === activeTab);

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex justify-between items-center pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Follow-ups</h2>
          <p className="text-xs text-slate-500">Track medication reviews, lab test follow-ups, and post-op reminders.</p>
        </div>
      </div>

      {/* Tabs Menu */}
      <div className="wp-card p-0 border-b-0 overflow-hidden">
        <div className="flex flex-wrap border-b border-slate-200 bg-slate-50 text-xs font-semibold">
          {['Due Today', 'Tomorrow', 'Upcoming', 'Completed', 'Missed'].map((tab) => (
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

        {/* Follow-ups Table */}
        <div className="p-4 bg-white">
          <div className="overflow-x-auto">
            <table className="wp-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Follow-up Date</th>
                  <th>Reason</th>
                  <th>Last Reminder</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length > 0 ? (
                  filtered.map(f => (
                    <tr key={f.id}>
                      <td className="font-bold text-slate-800">{f.patient}</td>
                      <td>{f.doctor}</td>
                      <td className="font-mono text-xs">{f.date}</td>
                      <td>{f.reason}</td>
                      <td className="font-mono text-[11px] text-slate-500">{f.lastReminder}</td>
                      <td>
                        <span className={
                          f.status === 'Completed' ? 'wp-badge-success' :
                          f.status === 'Pending' ? 'wp-badge-warning' :
                          f.status === 'Missed' ? 'wp-badge-danger' : 'wp-badge-info'
                        }>
                          {f.status}
                        </span>
                      </td>
                      <td className="space-x-1.5">
                        {f.status !== 'Completed' && (
                          <button onClick={() => handleSendReminder(f.id)} className="wp-button-primary text-[11px] py-0.5 px-2">
                            Send Reminder
                          </button>
                        )}
                        <button className="wp-button-secondary text-[11px] py-0.5 px-2">
                          Reschedule
                        </button>
                        <Link to={`/patients/${f.patientId}`} className="text-[#2563eb] hover:underline font-semibold text-[11px]">
                          View Patient
                        </Link>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" className="text-center py-6 text-slate-400 italic">
                      No follow-ups in {activeTab} category.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
