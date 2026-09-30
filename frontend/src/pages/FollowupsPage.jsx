import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { Send, Clock, Calendar, CheckCircle2, RefreshCw, AlertCircle, FileText } from 'lucide-react';

export default function FollowupsPage() {
  const { authHeader } = useAuth();
  const [activeTab, setActiveTab] = useState('Due Today');
  const [followups, setFollowups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchFollowups(true);
    const interval = setInterval(() => {
      fetchFollowups(false);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const fetchFollowups = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/followups', { headers: { ...authHeader() } });
      const data = await res.json();
      if (data.success) {
        setFollowups(data.data || []);
      } else {
        setError(data.message || 'Failed to load follow-ups');
      }
    } catch (err) {
      console.warn('Error fetching follow-ups:', err.message);
      setError('Network error while loading follow-ups');
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const handleSendReminder = async (id) => {
    try {
      const res = await fetch(`/api/followups/${id}/reminder`, {
        method: 'POST',
        headers: { ...authHeader() }
      });
      const data = await res.json();
      if (data.success) {
        fetchFollowups(false);
        alert('WhatsApp follow-up reminder dispatched successfully!');
      } else {
        alert(data.message || 'Failed to send reminder');
      }
    } catch (err) {
      alert('Error dispatching reminder');
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split('T')[0];

  const filtered = followups.filter(f => {
    if (activeTab === 'Due Today') return f.followup_date === todayStr && f.status !== 'completed';
    if (activeTab === 'Tomorrow') return f.followup_date === tomorrowStr;
    if (activeTab === 'Upcoming') return f.followup_date > tomorrowStr;
    if (activeTab === 'Completed') return f.status === 'completed' || f.status === 'reminded';
    if (activeTab === 'Missed') return f.followup_date < todayStr && f.status !== 'completed';
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex justify-between items-center pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Follow-ups Management</h2>
          <p className="text-xs text-slate-500">Track medication reviews, lab test follow-ups, and post-op reminders in real-time.</p>
        </div>

        <button onClick={() => fetchFollowups(true)} className="btn-secondary text-xs flex items-center space-x-1">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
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
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center justify-center space-y-2">
                <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
                <span>Loading live follow-ups...</span>
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400 space-y-2">
                <Clock className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="font-semibold text-slate-700">No {activeTab} Follow-ups</p>
                <p className="text-slate-500 text-[11px]">Follow-ups scheduled for patients will appear here automatically.</p>
              </div>
            ) : (
              <table className="wp-table">
                <thead>
                  <tr>
                    <th>Patient Name</th>
                    <th>Doctor</th>
                    <th>Follow-up Date</th>
                    <th>Reason / Notes</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(f => (
                    <tr key={f.id}>
                      <td className="font-bold text-slate-800">{f.patient_name || 'Patient'}</td>
                      <td>{f.doctor_name || 'Doctor'}</td>
                      <td className="font-mono text-xs">{f.followup_date}</td>
                      <td>{f.reason || f.notes || 'Medication Review'}</td>
                      <td>
                        <span className={
                          f.status === 'completed' || f.status === 'reminded' ? 'wp-badge-success' :
                          f.status === 'scheduled' ? 'wp-badge-warning' : 'wp-badge-danger'
                        }>
                          {f.status ? f.status.toUpperCase() : 'SCHEDULED'}
                        </span>
                      </td>
                      <td className="space-x-1.5">
                        {f.status !== 'completed' && (
                          <button onClick={() => handleSendReminder(f.id)} className="wp-button-primary text-[11px] py-0.5 px-2">
                            Send Reminder
                          </button>
                        )}
                        {f.patient_id && (
                          <Link to={`/patients/${f.patient_id}`} className="text-[#2563eb] hover:underline font-semibold text-[11px]">
                            View Patient
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
