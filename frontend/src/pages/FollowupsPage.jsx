import React, { useState, useEffect } from 'react';
import { 
  Send, Clock, Calendar, RefreshCw, Plus, Edit, FileText, 
  CheckCircle2, UserCheck, Phone, Check, AlertCircle, 
  MessageSquare, UserPlus, Users
} from 'lucide-react';
import api from '../services/api';

export default function FollowupsPage() {
  const [activeTab, setActiveTab] = useState('Due Today');
  const [followups, setFollowups] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);

  // New Follow-up Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [patientMode, setPatientMode] = useState('existing'); // 'existing' | 'manual'
  const [selectedPatientId, setSelectedPatientId] = useState('');
  
  // Manual Patient Fields
  const [manualPatientName, setManualPatientName] = useState('');
  const [manualPatientPhone, setManualPatientPhone] = useState('');

  // Doctor & Timing Fields
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [durationDays, setDurationDays] = useState(7);
  const [customFollowupDate, setCustomFollowupDate] = useState('');
  const [reason, setReason] = useState('Doctor Visit Prescription Review');
  const [notes, setNotes] = useState('');
  const [sendWhatsAppReq, setSendWhatsAppReq] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Edit / Reschedule Modal State
  const [editingFollowup, setEditingFollowup] = useState(null);
  const [editDate, setEditDate] = useState('');
  const [editStatus, setEditStatus] = useState('scheduled');
  const [editNotes, setEditNotes] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);

  const fetchData = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const [folRes, patRes, docRes] = await Promise.all([
        api.get('/followups'),
        api.get('/patients'),
        api.get('/doctors')
      ]);

      if (folRes.data?.success && Array.isArray(folRes.data.data)) {
        setFollowups(folRes.data.data);
      } else {
        setFollowups([]);
      }

      // Safe extraction: patients API returns { success: true, data: { patients: [...] } }
      const patientList = Array.isArray(patRes.data?.data)
        ? patRes.data.data
        : (Array.isArray(patRes.data?.data?.patients) ? patRes.data.data.patients : []);
      setPatients(patientList);

      // Safe extraction for doctors
      const doctorList = Array.isArray(docRes.data?.data) ? docRes.data.data : [];
      setDoctors(doctorList);

      // Set default doctor if available
      if (doctorList.length > 0 && !selectedDoctorId) {
        setSelectedDoctorId(doctorList[0].id);
      }
    } catch (err) {
      console.warn('Error fetching follow-ups data:', err.message);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(true);
    const interval = setInterval(() => {
      fetchData(false);
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  const handleOpenAddModal = () => {
    // Reset form states
    setPatientMode('existing');
    setSelectedPatientId(patients.length > 0 ? patients[0].id : '');
    setManualPatientName('');
    setManualPatientPhone('');
    setSelectedDoctorId(doctors.length > 0 ? doctors[0].id : '');
    setDurationDays(7);
    setCustomFollowupDate('');
    setReason('Doctor Visit Prescription Review');
    setNotes('');
    setSendWhatsAppReq(true);
    setShowAddModal(true);
  };

  const handleCreateFollowup = async (e) => {
    e.preventDefault();

    let payload = {
      doctorId: selectedDoctorId || (doctors[0]?.id || 'doc_001'),
      durationDays: Number(durationDays) || 7,
      followupDate: customFollowupDate || null,
      reason: reason.trim() || 'Prescription Review',
      notes: notes.trim(),
      sendWhatsAppRequest: sendWhatsAppReq
    };

    if (patientMode === 'existing') {
      if (!selectedPatientId) {
        alert('Kripya list se ek Patient chunein ya "Manual Entry" tab par click karein.');
        return;
      }
      payload.patientId = selectedPatientId;
    } else {
      if (!manualPatientName.trim()) {
        alert('Kripya Patient ka Naam likhein.');
        return;
      }
      payload.patientName = manualPatientName.trim();
      payload.patientPhone = manualPatientPhone.trim();
    }

    setSubmitting(true);
    try {
      const res = await api.post('/followups', payload);
      if (res.data?.success) {
        setShowAddModal(false);
        fetchData(false);
      } else {
        alert(res.data?.message || 'Failed to create follow-up');
      }
    } catch (err) {
      alert('Error creating follow-up: ' + (err.response?.data?.message || err.message));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestPrescription = async (followup) => {
    try {
      const res = await api.post('/followups/request-prescription', {
        patientId: followup.patient_id,
        doctorId: followup.doctor_id,
        appointmentId: followup.appointment_id,
        phone: followup.phone || followup.patient_phone
      });
      if (res.data?.success) {
        alert('📱 WhatsApp Prescription Request patient ko bhej di gayi!');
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
        alert('✅ WhatsApp Follow-up Reminder safaltapoorvak bhej diya gaya!');
      } else {
        alert(res.data?.message || 'Failed to send reminder');
      }
    } catch (err) {
      alert('Error dispatching reminder: ' + err.message);
    }
  };

  const handleMarkCompleted = async (followup) => {
    try {
      const res = await api.put(`/followups/${followup.id}`, {
        status: 'completed',
        notes: (followup.notes ? followup.notes + ' | ' : '') + 'Marked completed by Reception'
      });
      if (res.data?.success) {
        fetchData(false);
      }
    } catch (err) {
      alert('Error marking completed: ' + err.message);
    }
  };

  const handleUpdateFollowup = async (e) => {
    e.preventDefault();
    if (!editingFollowup) return;

    setEditSubmitting(true);
    try {
      const res = await api.put(`/followups/${editingFollowup.id}`, {
        followupDate: editDate,
        status: editStatus,
        notes: editNotes
      });

      if (res.data?.success) {
        setEditingFollowup(null);
        fetchData(false);
      } else {
        alert(res.data?.message || 'Failed to update follow-up');
      }
    } catch (err) {
      alert('Error updating follow-up: ' + err.message);
    } finally {
      setEditSubmitting(false);
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split('T')[0];

  const filtered = followups.filter(f => {
    if (activeTab === 'Due Today') return f.followup_date === todayStr && f.status !== 'completed';
    if (activeTab === 'Tomorrow') return f.followup_date === tomorrowStr;
    if (activeTab === 'Upcoming') return f.followup_date > tomorrowStr;
    if (activeTab === 'Completed') return f.status === 'completed';
    if (activeTab === 'Missed') return f.followup_date < todayStr && f.status !== 'completed';
    return true; // 'All'
  });

  const dueTodayCount = followups.filter(f => f.followup_date === todayStr && f.status !== 'completed').length;
  const prescriptionPendingCount = followups.filter(f => f.status === 'prescription_requested').length;
  const completedCount = followups.filter(f => f.status === 'completed').length;

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-2 border-b border-gray-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-gray-900">Follow-ups & Clinical Re-visits</h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
              Manual + Automated WhatsApp
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Doctor prescription reviews, medication course follow-ups, and automated WhatsApp patient reminders.
          </p>
        </div>

        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button 
            type="button"
            onClick={handleOpenAddModal} 
            className="wp-button-primary text-xs flex items-center space-x-1.5 py-1.5 px-3 shadow-xs hover:opacity-90"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Schedule Follow-up</span>
          </button>
          <button 
            type="button"
            onClick={() => fetchData(true)} 
            className="btn-secondary text-xs flex items-center space-x-1 py-1.5 px-3"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 4 Stat Overview Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="admin-card p-3 border-l-4 border-l-blue-600">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Total Follow-ups</p>
          <p className="text-2xl font-bold text-gray-900 mt-0.5">{followups.length}</p>
          <p className="text-[10px] text-gray-500 mt-0.5">Active database records</p>
        </div>

        <div className="admin-card p-3 border-l-4 border-l-amber-500">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Due Today</p>
          <p className="text-2xl font-bold text-amber-600 mt-0.5">{dueTodayCount}</p>
          <p className="text-[10px] text-amber-700 mt-0.5">Visits scheduled for today</p>
        </div>

        <div className="admin-card p-3 border-l-4 border-l-cyan-500">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Parcha / Pending</p>
          <p className="text-2xl font-bold text-cyan-700 mt-0.5">{prescriptionPendingCount}</p>
          <p className="text-[10px] text-cyan-800 mt-0.5">WhatsApp prescription requests</p>
        </div>

        <div className="admin-card p-3 border-l-4 border-l-emerald-500">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Completed</p>
          <p className="text-2xl font-bold text-emerald-600 mt-0.5">{completedCount}</p>
          <p className="text-[10px] text-emerald-700 mt-0.5">Patients re-consulted</p>
        </div>
      </div>

      {/* Tabs Menu & Table */}
      <div className="admin-card p-0 overflow-hidden border border-gray-200">
        <div className="flex flex-wrap border-b border-gray-200 bg-gray-50 text-xs font-semibold">
          {['Due Today', 'Tomorrow', 'Upcoming', 'Completed', 'Missed', 'All'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2.5 border-r border-gray-200 transition-colors ${
                activeTab === tab
                  ? 'bg-white text-blue-600 border-t-2 border-t-blue-600 font-bold shadow-2xs'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Follow-ups Table */}
        <div className="p-0 bg-white">
          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-xs text-gray-500 flex flex-col items-center justify-center space-y-2">
                <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
                <span>Loading live follow-up schedules...</span>
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-10 text-xs text-gray-400 space-y-2">
                <Clock className="w-8 h-8 text-gray-300 mx-auto" />
                <p className="font-semibold text-gray-700 text-sm">No {activeTab} Follow-ups</p>
                <p className="text-gray-500 text-[11px]">
                  Follow-ups scheduled automatically via WhatsApp or manually by reception will appear here.
                </p>
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="mt-2 text-xs font-semibold text-blue-600 bg-blue-50 px-3 py-1.5 rounded-md border border-blue-200 hover:bg-blue-100 inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Schedule New Follow-up
                </button>
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-700 font-bold uppercase text-[11px] border-b border-gray-200">
                  <tr>
                    <th className="py-2.5 px-3">Patient Details</th>
                    <th className="py-2.5 px-3">Doctor</th>
                    <th className="py-2.5 px-3">Follow-up Date</th>
                    <th className="py-2.5 px-3">Reason / Notes</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 text-gray-800">
                  {filtered.map(f => (
                    <tr key={f.id} className="hover:bg-gray-50/75 transition-colors">
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-gray-900">{f.patient_name || 'Valued Patient'}</p>
                        <p className="text-[11px] text-gray-500 flex items-center gap-1 font-mono">
                          <Phone className="w-2.5 h-2.5 text-gray-400" />
                          {f.phone || f.patient_phone || 'No phone'}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-gray-800">
                        {f.doctor_name || 'Dr. Amit Sharma'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                          {f.followup_date}
                        </span>
                        {f.followup_date === todayStr && (
                          <span className="ml-1.5 inline-block text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.2 rounded">
                            Today
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 max-w-[200px] truncate text-gray-700" title={f.reason || f.notes}>
                        <p className="font-semibold text-gray-900 truncate">{f.reason || 'Prescription Review'}</p>
                        {f.notes && <p className="text-[11px] text-gray-500 truncate">{f.notes}</p>}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${
                          f.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : f.status === 'prescription_requested'
                            ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
                            : f.status === 'reminded'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}>
                          {f.status ? f.status.toUpperCase().replace('_', ' ') : 'SCHEDULED'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleRequestPrescription(f)}
                          className="bg-cyan-600 hover:bg-cyan-700 text-white font-semibold text-[11px] py-1 px-2.5 rounded shadow-2xs inline-flex items-center gap-1"
                          title="WhatsApp Prescription Request bhejein"
                        >
                          <Send className="w-3 h-3" /> Parcha Bhejo
                        </button>

                        {f.status !== 'completed' && (
                          <button 
                            type="button"
                            onClick={() => handleSendReminder(f.id)} 
                            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] py-1 px-2.5 rounded shadow-2xs inline-flex items-center gap-1"
                            title="Patient ko WhatsApp Reminder bhejein"
                          >
                            <MessageSquare className="w-3 h-3" /> Reminder
                          </button>
                        )}

                        {f.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => handleMarkCompleted(f)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] py-1 px-2 rounded shadow-2xs inline-flex items-center gap-1"
                            title="Consultation poori hui"
                          >
                            <Check className="w-3 h-3" /> Complete
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setEditingFollowup(f);
                            setEditDate(f.followup_date);
                            setEditStatus(f.status || 'scheduled');
                            setEditNotes(f.notes || '');
                          }}
                          className="btn-secondary text-[11px] py-1 px-2 inline-flex items-center gap-1"
                        >
                          <Edit className="w-3 h-3" /> Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* MODAL 1: Schedule New Follow-up (Manual + Automated) */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-lg w-full p-5 space-y-4 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between border-b pb-2.5">
              <div>
                <h3 className="font-bold text-gray-900 text-sm">🏥 Schedule Patient Follow-up</h3>
                <p className="text-[11px] text-gray-500">Configure manual appointment date or automated WhatsApp reminders.</p>
              </div>
              <button 
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                &times;
              </button>
            </div>
            
            {/* Patient Mode Tabs: Existing vs Manual Entry */}
            <div className="flex border border-gray-200 rounded-lg p-0.5 bg-gray-100 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPatientMode('existing')}
                className={`flex-1 py-1.5 px-3 rounded-md transition-colors flex items-center justify-center gap-1.5 ${
                  patientMode === 'existing'
                    ? 'bg-white text-blue-600 shadow-2xs font-bold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Registered Patient
              </button>
              <button
                type="button"
                onClick={() => setPatientMode('manual')}
                className={`flex-1 py-1.5 px-3 rounded-md transition-colors flex items-center justify-center gap-1.5 ${
                  patientMode === 'manual'
                    ? 'bg-white text-blue-600 shadow-2xs font-bold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" /> Manual / Walk-in Patient
              </button>
            </div>

            <form onSubmit={handleCreateFollowup} className="space-y-3 text-xs">
              {/* Option A: Existing Patient Selection */}
              {patientMode === 'existing' ? (
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Select Patient *</label>
                  {patients && patients.length > 0 ? (
                    <select
                      value={selectedPatientId}
                      onChange={(e) => setSelectedPatientId(e.target.value)}
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                      required
                    >
                      <option value="">-- Choose Registered Patient --</option>
                      {patients.map(p => (
                        <option key={p.id} value={p.id}>{p.name} ({p.phone || 'No phone'})</option>
                      ))}
                    </select>
                  ) : (
                    <div className="p-2 bg-amber-50 border border-amber-200 rounded text-amber-800 text-[11px]">
                      Koi registered patient nahi mila. Kripya upar <b>"Manual / Walk-in Patient"</b> tab select karke naam likhein.
                    </div>
                  )}
                </div>
              ) : (
                /* Option B: Manual Patient Details */
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-blue-50/50 p-2.5 rounded-lg border border-blue-100">
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Patient Full Name *</label>
                    <input
                      type="text"
                      value={manualPatientName}
                      onChange={(e) => setManualPatientName(e.target.value)}
                      placeholder="e.g. Ramesh Kumar"
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                      required
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Mobile Number (WhatsApp)</label>
                    <input
                      type="tel"
                      value={manualPatientPhone}
                      onChange={(e) => setManualPatientPhone(e.target.value)}
                      placeholder="e.g. 9876543210"
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-mono"
                    />
                  </div>
                </div>
              )}

              {/* Doctor Dropdown */}
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Attending Doctor *</label>
                <select
                  value={selectedDoctorId}
                  onChange={(e) => setSelectedDoctorId(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                >
                  {doctors && doctors.length > 0 ? (
                    doctors.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.specialization || d.specialty || 'General Specialist'})
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="doc_amit_sharma">Dr. Amit Sharma (General Physician)</option>
                      <option value="doc_neha_verma">Dr. Neha Verma (Neurology)</option>
                      <option value="doc_priya_gupta">Dr. Priya Gupta (Pediatrics)</option>
                      <option value="doc_raj_kumar">Dr. Raj Kumar (Emergency)</option>
                    </>
                  )}
                </select>
              </div>

              {/* Duration and Date */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Duration Preset</label>
                  <select
                    value={durationDays}
                    onChange={(e) => {
                      const days = Number(e.target.value);
                      setDurationDays(days);
                      if (days > 0) {
                        const target = new Date(Date.now() + (days * 86400000));
                        setCustomFollowupDate(target.toISOString().split('T')[0]);
                      }
                    }}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                  >
                    <option value={3}>3 Days (Post-acute)</option>
                    <option value={7}>7 Days (1 Week)</option>
                    <option value={10}>10 Days</option>
                    <option value={15}>15 Days</option>
                    <option value={30}>30 Days (1 Month)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Or Specific Date</label>
                  <input
                    type="date"
                    value={customFollowupDate}
                    onChange={(e) => setCustomFollowupDate(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                  />
                </div>
              </div>

              {/* Reason / Instructions */}
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Reason / Clinical Objective</label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setNewReason ? setReason(e.target.value) : setReason(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full"
                  placeholder="e.g. Doctor Visit Prescription Review, Blood Test Check"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Clinical Notes (Optional)</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full h-14"
                  placeholder="Additional instructions for patient or reception..."
                />
              </div>

              {/* Automated WhatsApp Toggle */}
              <div className="flex items-center space-x-2 p-2 bg-emerald-50/50 rounded-lg border border-emerald-100">
                <input
                  type="checkbox"
                  id="sendWhatsApp"
                  checked={sendWhatsAppReq}
                  onChange={(e) => setSendWhatsAppReq(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                />
                <label htmlFor="sendWhatsApp" className="text-xs font-semibold text-emerald-900 cursor-pointer">
                  Patient ko turant WhatsApp par automated Prescription request aur reminder bhejein
                </label>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <button 
                  type="button" 
                  onClick={() => setShowAddModal(false)} 
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={submitting}
                  className="wp-button-primary text-xs flex items-center gap-1.5"
                >
                  {submitting ? 'Saving...' : 'Save & Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Edit / Reschedule Follow-up */}
      {editingFollowup && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-bold text-gray-900 text-sm">
                ✏️ Edit Follow-up: {editingFollowup.patient_name || 'Patient'}
              </h3>
              <button 
                type="button"
                onClick={() => setEditingFollowup(null)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                &times;
              </button>
            </div>
            
            <form onSubmit={handleUpdateFollowup} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Follow-up Date *</label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="prescription_requested">Prescription Requested</option>
                  <option value="reminded">Reminded</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Notes / Remarks</label>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full h-20"
                  placeholder="Notes from receptionist or patient reply..."
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <button 
                  type="button" 
                  onClick={() => setEditingFollowup(null)} 
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={editSubmitting}
                  className="wp-button-primary text-xs"
                >
                  {editSubmitting ? 'Updating...' : 'Update Follow-up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
