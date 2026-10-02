import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Send, Clock, Calendar, RefreshCw, Plus, Edit, FileText, CheckCircle2 } from 'lucide-react';
import api from '../services/api';

export default function FollowupsPage() {
  const [activeTab, setActiveTab] = useState('Due Today');
  const [followups, setFollowups] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);

  // New Follow-up Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newPatientId, setNewPatientId] = useState('');
  const [newDoctorId, setNewDoctorId] = useState('');
  const [newDurationDays, setNewDurationDays] = useState(7);
  const [newFollowupDate, setNewFollowupDate] = useState('');
  const [newReason, setNewReason] = useState('Doctor Visit Prescription Review');
  const [newNotes, setNewNotes] = useState('');
  const [sendWhatsAppReq, setSendWhatsAppReq] = useState(true);

  // Edit Modal State
  const [editingFollowup, setEditingFollowup] = useState(null);
  const [editDate, setEditDate] = useState('');
  const [editStatus, setEditStatus] = useState('scheduled');
  const [editNotes, setEditNotes] = useState('');

  useEffect(() => {
    fetchData(true);
    const interval = setInterval(() => {
      fetchData(false);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const fetchData = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const [folRes, patRes, docRes] = await Promise.all([
        api.get('/followups'),
        api.get('/patients'),
        api.get('/doctors')
      ]);

      if (folRes.data?.success) setFollowups(folRes.data.data || []);
      if (patRes.data?.success) setPatients(patRes.data.data || []);
      if (docRes.data?.success) setDoctors(docRes.data.data || []);
    } catch (err) {
      console.warn('Error fetching follow-ups data:', err.message);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const handleCreateFollowup = async (e) => {
    e.preventDefault();
    if (!newPatientId) {
      alert('Kripya Patient chunein');
      return;
    }

    try {
      const res = await api.post('/followups', {
        patientId: newPatientId,
        doctorId: newDoctorId || (doctors[0]?.id || 'doc_001'),
        durationDays: newDurationDays,
        followupDate: newFollowupDate || null,
        reason: newReason,
        notes: newNotes,
        sendWhatsAppRequest: sendWhatsAppReq
      });

      if (res.data?.success) {
        alert('✅ Follow-up Schedule successfully created!');
        setShowAddModal(false);
        fetchData(false);
      } else {
        alert(res.data?.message || 'Failed to create follow-up');
      }
    } catch (err) {
      alert('Error creating follow-up: ' + err.message);
    }
  };

  const handleRequestPrescription = async (followup) => {
    try {
      const res = await api.post('/followups/request-prescription', {
        patientId: followup.patient_id,
        doctorId: followup.doctor_id,
        appointmentId: followup.appointment_id
      });
      if (res.data?.success) {
        alert('📱 WhatsApp Prescription Request sent to patient!');
        fetchData(false);
      } else {
        alert(res.data?.message || 'Failed to send prescription request');
      }
    } catch (err) {
      alert('Error sending request: ' + err.message);
    }
  };

  const handleSendReminder = async (id) => {
    try {
      const res = await api.post(`/followups/${id}/reminder`);
      if (res.data?.success) {
        fetchData(false);
        alert('✅ WhatsApp follow-up reminder sent successfully!');
      } else {
        alert(res.data?.message || 'Failed to send reminder');
      }
    } catch (err) {
      alert('Error dispatching reminder: ' + err.message);
    }
  };

  const handleUpdateFollowup = async (e) => {
    e.preventDefault();
    if (!editingFollowup) return;

    try {
      const res = await api.put(`/followups/${editingFollowup.id}`, {
        followupDate: editDate,
        status: editStatus,
        notes: editNotes
      });

      if (res.data?.success) {
        alert('✅ Follow-up updated successfully!');
        setEditingFollowup(null);
        fetchData(false);
      } else {
        alert(res.data?.message || 'Failed to update follow-up');
      }
    } catch (err) {
      alert('Error updating follow-up: ' + err.message);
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
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Follow-ups & Prescription Management</h2>
          <p className="text-xs text-slate-500">Auto-request prescription & schedule follow-up dates via WhatsApp.</p>
        </div>

        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button onClick={() => setShowAddModal(true)} className="wp-button-primary text-xs flex items-center space-x-1 py-1.5 px-3">
            <Plus className="w-3.5 h-3.5" />
            <span>Schedule Follow-up</span>
          </button>
          <button onClick={() => fetchData(true)} className="wp-button-secondary text-xs flex items-center space-x-1 py-1.5 px-3">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Tabs Menu */}
      <div className="wp-card p-0 border-b-0 overflow-hidden">
        <div className="flex flex-wrap border-b border-slate-200 bg-slate-50 text-xs font-semibold">
          {['Due Today', 'Tomorrow', 'Upcoming', 'Completed', 'Missed', 'All'].map((tab) => (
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
                <p className="text-slate-500 text-[11px]">Follow-ups scheduled automatically or manually will appear here.</p>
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
                    <th className="text-right">Reception Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(f => (
                    <tr key={f.id}>
                      <td className="font-bold text-slate-800">{f.patient_name || 'Patient'}</td>
                      <td>{f.doctor_name || 'Doctor'}</td>
                      <td className="font-mono text-xs font-semibold text-blue-700">{f.followup_date}</td>
                      <td className="text-xs">{f.reason || f.notes || 'Prescription Review'}</td>
                      <td>
                        <span className={
                          f.status === 'completed' || f.status === 'reminded' ? 'wp-badge-success' :
                          f.status === 'prescription_requested' ? 'wp-badge-info bg-cyan-100 text-cyan-800' :
                          f.status === 'scheduled' ? 'wp-badge-warning' : 'wp-badge-danger'
                        }>
                          {f.status ? f.status.toUpperCase().replace('_', ' ') : 'SCHEDULED'}
                        </span>
                      </td>
                      <td className="text-right space-x-1.5">
                        <button
                          onClick={() => handleRequestPrescription(f)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] py-1 px-2.5 rounded shadow-2xs inline-flex items-center gap-1"
                          title="Send automated WhatsApp prescription request"
                        >
                          <Send className="w-3 h-3" /> Parcha Bhejo
                        </button>
                        <button
                          onClick={() => {
                            setEditingFollowup(f);
                            setEditDate(f.followup_date);
                            setEditStatus(f.status || 'scheduled');
                            setEditNotes(f.notes || '');
                          }}
                          className="wp-button-secondary text-[11px] py-1 px-2"
                        >
                          <Edit className="w-3 h-3" /> Edit
                        </button>
                        {f.status !== 'completed' && (
                          <button onClick={() => handleSendReminder(f.id)} className="wp-button-primary text-[11px] py-1 px-2">
                            Reminder Bhejo
                          </button>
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

      {/* MODAL 1: Schedule New Follow-up */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">🏥 Schedule Follow-up / Request Prescription</h3>
            
            <form onSubmit={handleCreateFollowup} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Select Patient *</label>
                <select
                  value={newPatientId}
                  onChange={(e) => setNewPatientId(e.target.value)}
                  className="wp-input w-full"
                  required
                >
                  <option value="">-- Choose Patient --</option>
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>{p.name} ({p.phone})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold block mb-1">Attending Doctor</label>
                <select
                  value={newDoctorId}
                  onChange={(e) => setNewDoctorId(e.target.value)}
                  className="wp-input w-full"
                >
                  <option value="">-- Choose Doctor --</option>
                  {doctors.map(d => (
                    <option key={d.id} value={d.id}>{d.name} ({d.specialty})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold block mb-1">Duration (Days)</label>
                  <select
                    value={newDurationDays}
                    onChange={(e) => setNewDurationDays(e.target.value)}
                    className="wp-input w-full"
                  >
                    <option value={3}>3 Days</option>
                    <option value={7}>7 Days (1 Week)</option>
                    <option value={10}>10 Days</option>
                    <option value={15}>15 Days</option>
                    <option value={30}>30 Days (1 Month)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Or Specific Date</label>
                  <input
                    type="date"
                    value={newFollowupDate}
                    onChange={(e) => setNewFollowupDate(e.target.value)}
                    className="wp-input w-full"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1">Reason / Instructions</label>
                <input
                  type="text"
                  value={newReason}
                  onChange={(e) => setNewReason(e.target.value)}
                  className="wp-input w-full"
                  placeholder="e.g. Prescription review, Lab test report check"
                />
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="sendWhatsApp"
                  checked={sendWhatsAppReq}
                  onChange={(e) => setSendWhatsAppReq(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                />
                <label htmlFor="sendWhatsApp" className="text-xs font-semibold text-slate-700">
                  Patient ko turant WhatsApp par Parcha / Prescription auto-request bhejein
                </label>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <button type="button" onClick={() => setShowAddModal(false)} className="wp-button-secondary text-xs">
                  Cancel
                </button>
                <button type="submit" className="wp-button-primary text-xs">
                  Save Follow-up
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Edit / Reschedule Follow-up */}
      {editingFollowup && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">✏️ Edit Follow-up: {editingFollowup.patient_name}</h3>
            
            <form onSubmit={handleUpdateFollowup} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Follow-up Date *</label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="wp-input w-full"
                  required
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="wp-input w-full"
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="prescription_requested">Prescription Requested</option>
                  <option value="reminded">Reminded</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="font-semibold block mb-1">Notes / Remarks</label>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="wp-input w-full h-20"
                  placeholder="Notes from receptionist or patient reply..."
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <button type="button" onClick={() => setEditingFollowup(null)} className="wp-button-secondary text-xs">
                  Cancel
                </button>
                <button type="submit" className="wp-button-primary text-xs">
                  Update Follow-up
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
