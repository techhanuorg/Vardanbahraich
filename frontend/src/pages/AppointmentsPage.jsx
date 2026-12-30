import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, List, Calendar as CalendarIcon, Filter, Clock, CheckCircle2, User, Eye, RefreshCw, Send, Play, Users } from 'lucide-react';
import api from '../services/api';
import { getISTDateString } from '../utils/istDate';

const RELATION_OPTIONS = ['Self', 'Papa', 'Mummy', 'Wife', 'Beta', 'Beti', 'Other'];

export default function AppointmentsPage() {
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [timeFilter, setTimeFilter] = useState('All');
  const [doctorFilter, setDoctorFilter] = useState('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [liveQueue, setLiveQueue] = useState({ currentToken: 0, waitingCount: 0, completedCount: 0, waitingList: [] });
  const [slots, setSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [familyMembers, setFamilyMembers] = useState([]);
  const [queueBusyId, setQueueBusyId] = useState('');
  const [sendingTokenId, setSendingTokenId] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [newApt, setNewApt] = useState({
    patientName: '',
    patientRelation: 'Self',
    phone: '',
    age: 30,
    gender: 'Male',
    doctorId: '',
    appointmentDate: getISTDateString(0),
    appointmentTime: '11:00:00'
  });

  const todayStr = getISTDateString(0);

  const fetchAppointments = async () => {
    setLoading(true);
    try {
      const [aptRes, docRes, qRes] = await Promise.all([
        api.get('/appointments'),
        api.get('/doctors'),
        api.get('/queue/live', { params: { doctor_id: doctorFilter !== 'All' ? doctorFilter : '', date: todayStr } }).catch(() => ({ data: { data: null } }))
      ]);
      if (aptRes.data?.data) {
        setAppointments(aptRes.data.data);
      }
      if (docRes.data?.data) {
        setDoctors(docRes.data.data);
      }
      if (qRes.data?.data) {
        setLiveQueue(qRes.data.data);
      }
    } catch (err) {
      console.warn('Failed to fetch appointments:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, [doctorFilter]);

  useEffect(() => {
    if (!showAddModal || !newApt.doctorId || !newApt.appointmentDate) {
      setSlots([]);
      return;
    }
    let cancelled = false;
    setSlotsLoading(true);
    api
      .get('/appointments/slots', {
        params: { doctor_id: newApt.doctorId, date: newApt.appointmentDate, include_booked: '1' }
      })
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        setSlots(list);
        const firstOpen = list.find((s) => s.available);
        if (firstOpen && !list.some((s) => s.time === newApt.appointmentTime && s.available)) {
          setNewApt((prev) => ({ ...prev, appointmentTime: firstOpen.time }));
        }
      })
      .catch(() => {
        if (!cancelled) setSlots([]);
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showAddModal, newApt.doctorId, newApt.appointmentDate]);

  useEffect(() => {
    const digits = String(newApt.phone || '').replace(/[^\d]/g, '');
    if (!showAddModal || digits.length < 10) {
      setFamilyMembers([]);
      return;
    }
    let cancelled = false;
    api
      .get('/patients/family', { params: { phone: digits } })
      .then((res) => {
        if (!cancelled) setFamilyMembers(Array.isArray(res.data?.data) ? res.data.data : []);
      })
      .catch(() => {
        if (!cancelled) setFamilyMembers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [showAddModal, newApt.phone]);

  const handleSelectFamilyMember = (member) => {
    setNewApt((prev) => ({
      ...prev,
      patientName: member.member_name || prev.patientName,
      patientRelation: member.relation || 'Self',
      age: member.age || prev.age,
      gender: member.gender || prev.gender
    }));
  };

  const handleQueueAction = async (aptId, action) => {
    setQueueBusyId(aptId);
    setActionMsg('');
    try {
      const res = await api.post(`/appointments/${aptId}/${action}`);
      if (res.data?.message) setActionMsg(res.data.message);
      await fetchAppointments();
    } catch (err) {
      alert(err.response?.data?.message || `Failed to mark ${action}`);
    } finally {
      setQueueBusyId('');
    }
  };

  const handleSendTokenWhatsApp = async (apt) => {
    setSendingTokenId(apt.id);
    setActionMsg('');
    try {
      const res = await api.post(`/appointments/${apt.id}/send-token`, {
        phone: apt.patient_phone || ''
      });
      setActionMsg(res.data?.message || 'Token slip sent on WhatsApp!');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to send Token slip');
    } finally {
      setSendingTokenId('');
    }
  };

  const handleAddApt = async (e) => {
    e.preventDefault();
    if (!newApt.patientName.trim()) {
      alert('Kripya Patient ka Naam likhein.');
      return;
    }
    if (!newApt.doctorId) {
      alert('Kripya Doctor select karein.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/appointments', {
        doctorId: newApt.doctorId,
        patientName: newApt.patientName.trim(),
        patientMemberName: newApt.patientName.trim(),
        patientRelation: newApt.patientRelation || 'Self',
        patientPhone: newApt.phone.trim(),
        phone: newApt.phone.trim(),
        age: Number(newApt.age) || 30,
        gender: newApt.gender || 'Male',
        appointmentDate: newApt.appointmentDate,
        appointmentTime: newApt.appointmentTime || '11:00:00',
        bookingSource: 'manual'
      });
      const bookedToken = res.data?.data?.token_number;
      setActionMsg(`Booked Token #${bookedToken} for ${newApt.patientName.trim()} (${newApt.patientRelation})`);
      await fetchAppointments();
      setShowAddModal(false);
      setNewApt({
        patientName: '',
        patientRelation: 'Self',
        phone: '',
        age: 30,
        gender: 'Male',
        doctorId: '',
        appointmentDate: getISTDateString(0),
        appointmentTime: '11:00:00'
      });
    } catch (err) {
      const alt = err.response?.data?.alternativeSlots;
      const altText = Array.isArray(alt) && alt.length > 0
        ? `\nNext available slots: ${alt.map((s) => s.formattedTime).join(', ')}`
        : '';
      alert('Appointment book karne me error: ' + (err.response?.data?.message || err.message) + altText);
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = appointments.filter(a => {
    if (timeFilter === 'Today' && a.appointment_date !== todayStr) return false;
    if (doctorFilter !== 'All' && a.doctor_id !== doctorFilter) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Page Sub-Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Appointments</h2>
          <p className="text-xs text-slate-600 mt-1">Daily consultation slots, token queue, and doctor rosters.</p>
        </div>

        <div className="flex items-center space-x-2">
          <button onClick={fetchAppointments} className="btn-secondary text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button onClick={() => setShowAddModal(true)} className="btn-primary text-xs">
            <Plus className="w-4 h-4" /> Book Appointment
          </button>
        </div>
      </div>

      {/* Inline Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 py-1 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center space-x-1.5">
            <label htmlFor="apt-date-filter" className="text-slate-700 font-semibold">Date:</label>
            <select id="apt-date-filter" value={timeFilter} onChange={(e) => setTimeFilter(e.target.value)} className="admin-input w-auto text-xs py-1">
              <option value="All">All Dates</option>
              <option value="Today">Today ({todayStr})</option>
            </select>
          </div>

          <div className="flex items-center space-x-1.5">
            <label htmlFor="apt-doc-filter" className="text-slate-700 font-semibold">Doctor:</label>
            <select id="apt-doc-filter" value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)} className="admin-input w-auto text-xs py-1">
              <option value="All">All Doctors</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Live Queue Control Bar */}
      <div className="bg-slate-50 border border-slate-200 rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">Current Token #:</span>
            <span className="font-mono font-bold text-sm px-2 py-0.5 rounded bg-blue-100 text-[#0f4c81]">
              #{liveQueue.currentToken || 0}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">Waiting:</span>
            <span className="font-bold text-amber-700">{liveQueue.waitingCount || 0}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">Completed:</span>
            <span className="font-bold text-[#0f766e]">{liveQueue.completedCount || 0}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {liveQueue.waitingList?.[0] && (
            <button
              type="button"
              disabled={queueBusyId === liveQueue.waitingList[0].id}
              onClick={() => handleQueueAction(liveQueue.waitingList[0].id, 'next')}
              className="btn-primary text-xs py-1 px-2.5"
            >
              <Play className="w-3 h-3" /> Next Patient (#{liveQueue.waitingList[0].token_seq || liveQueue.waitingList[0].token_number})
            </button>
          )}
          {liveQueue.currentAppointment && (
            <button
              type="button"
              disabled={queueBusyId === liveQueue.currentAppointment.id}
              onClick={() => handleQueueAction(liveQueue.currentAppointment.id, 'complete')}
              className="btn-secondary text-xs py-1 px-2.5 text-[#0f766e]"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Completed (#{liveQueue.currentToken})
            </button>
          )}
        </div>
      </div>

      {actionMsg && (
        <div className="p-2.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
          <span>{actionMsg}</span>
          <button type="button" onClick={() => setActionMsg('')} className="font-bold px-1">&times;</button>
        </div>
      )}

      {/* Appointments Data Table */}
      <div className="admin-card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-6 text-left text-xs text-slate-600">Loading appointments...</div>
          ) : filtered.length === 0 ? (
            <div className="p-6 text-left text-xs text-slate-600">
              No appointments scheduled for the selected filters.
            </div>
          ) : (
            <table className="admin-table">
              <thead>
                <tr>
                  <th className="w-24">Token #</th>
                  <th>Patient Name</th>
                  <th>Actions</th>
                  <th>Doctor Name</th>
                  <th>Date</th>
                  <th>Time Slot</th>
                  <th>Queue Status</th>
                  <th>Code</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => {
                  const rawToken = String(a.token_number ?? '1').replace(/^[^\d]*/, '') || '1';
                  const qs = a.queue_status || a.status || 'waiting';
                  const isCompleted = qs === 'completed' || a.status === 'completed';
                  const isCancelled = qs === 'cancelled' || a.status === 'cancelled';
                  const isInConsult = qs === 'in_consultation';

                  return (
                    <tr key={a.id} className="hover:bg-gray-50 transition-colors">
                      <td>
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-emerald-50 text-[#0f766e] border border-emerald-200">
                          TOKEN #{rawToken}
                        </span>
                      </td>
                      <td>
                        <div className="font-bold text-gray-900">
                          {a.patient_member_name || a.patient_name}
                          {a.patient_relation && a.patient_relation !== 'Self' && (
                            <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-[#0f4c81]">
                              {a.patient_relation}
                            </span>
                          )}
                        </div>
                        {a.patient_phone && <div className="text-[11px] font-mono text-slate-500">{a.patient_phone}</div>}
                      </td>
                      <td className="space-x-1.5 whitespace-nowrap">
                        {!isCompleted && !isCancelled && (
                          <>
                            {!isInConsult && (
                              <button
                                type="button"
                                disabled={queueBusyId === a.id}
                                onClick={() => handleQueueAction(a.id, 'next')}
                                className="btn-secondary py-1 px-2 text-[11px]"
                                title="Call patient into cabin"
                              >
                                Next Patient
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={queueBusyId === a.id}
                              onClick={() => handleQueueAction(a.id, 'complete')}
                              className="btn-secondary py-1 px-2 text-[11px] text-[#0f766e]"
                              title="Mark consultation completed"
                            >
                              Completed
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={sendingTokenId === a.id}
                          onClick={() => handleSendTokenWhatsApp(a)}
                          className="btn-secondary py-1 px-2 text-[11px] text-[#0f4c81]"
                          title="Send Token PNG slip to WhatsApp"
                        >
                          <Send className="w-3 h-3" /> {sendingTokenId === a.id ? 'Sending...' : 'Send Token on WhatsApp'}
                        </button>
                      </td>
                      <td className="font-semibold text-gray-800">{a.doctor_name}</td>
                      <td className="font-mono text-xs text-gray-600">{a.appointment_date}</td>
                      <td className="font-mono text-xs text-gray-700">{a.appointment_time ? a.appointment_time.substring(0, 5) : '11:30'}</td>
                      <td>
                        <span className={`badge ${
                          isInConsult ? 'badge-info' : isCompleted ? 'badge-success' : isCancelled ? 'badge-danger' : 'badge-warning'
                        }`}>
                          {qs.replace('_', ' ').toUpperCase()}
                        </span>
                      </td>
                      <td className="font-mono text-gray-500 text-xs">{a.appointment_code}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add Appointment Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-gray-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-300 rounded-md p-5 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl space-y-4">
            <div className="flex justify-between items-center border-b border-gray-200 pb-2.5">
              <h3 className="font-bold text-gray-900 text-sm">Book Appointment</h3>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 font-bold">✕</button>
            </div>

            <form onSubmit={handleAddApt} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">WhatsApp Phone Number</label>
                  <input 
                    type="text" 
                    value={newApt.phone} 
                    onChange={(e) => setNewApt({ ...newApt, phone: e.target.value })} 
                    className="admin-input" 
                    placeholder="9876543210"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Booking For (Relation)</label>
                  <select
                    value={newApt.patientRelation}
                    onChange={(e) => setNewApt({ ...newApt, patientRelation: e.target.value })}
                    className="admin-input font-medium"
                  >
                    {RELATION_OPTIONS.map((rel) => (
                      <option key={rel} value={rel}>{rel}</option>
                    ))}
                  </select>
                </div>
              </div>

              {familyMembers.length > 0 && (
                <div className="p-2.5 rounded bg-blue-50 border border-blue-200 space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#0f4c81] flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> Saved Family Members on this Phone (1-Click Select):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {familyMembers.map((fm) => (
                      <button
                        key={fm.id}
                        type="button"
                        onClick={() => handleSelectFamilyMember(fm)}
                        className="px-2 py-1 rounded bg-white border border-blue-300 text-xs font-semibold text-slate-800 hover:bg-blue-100"
                      >
                        {fm.member_name} ({fm.relation || 'Self'})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="font-semibold text-gray-700 mb-1 block">Patient Name *</label>
                  <input 
                    type="text" 
                    required 
                    value={newApt.patientName} 
                    onChange={(e) => setNewApt({ ...newApt, patientName: e.target.value })} 
                    className="admin-input" 
                    placeholder="e.g. Sunita Devi"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Age / Gender</label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      value={newApt.age}
                      onChange={(e) => setNewApt({ ...newApt, age: e.target.value })}
                      className="admin-input w-16"
                      placeholder="30"
                    />
                    <select
                      value={newApt.gender}
                      onChange={(e) => setNewApt({ ...newApt, gender: e.target.value })}
                      className="admin-input"
                    >
                      <option value="Male">M</option>
                      <option value="Female">F</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Doctor *</label>
                  <select 
                    required
                    value={newApt.doctorId} 
                    onChange={(e) => setNewApt({ ...newApt, doctorId: e.target.value })} 
                    className="admin-input font-medium"
                  >
                    <option value="">-- Select Doctor --</option>
                    {doctors.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.specialization || d.department || 'General'})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Date (IST)</label>
                  <input 
                    type="date" 
                    value={newApt.appointmentDate} 
                    onChange={(e) => setNewApt({ ...newApt, appointmentDate: e.target.value })} 
                    className="admin-input" 
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-gray-700 mb-1 block">
                  Time Slot Picker {slotsLoading && <span className="text-slate-400">(Loading slots...)</span>}
                </label>
                {slots.length > 0 ? (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-40 overflow-y-auto p-1 border border-slate-200 rounded bg-slate-50">
                    {slots.map((s) => {
                      const selected = newApt.appointmentTime === s.time && s.available;
                      return (
                        <button
                          key={s.time}
                          type="button"
                          disabled={!s.available}
                          onClick={() => s.available && setNewApt({ ...newApt, appointmentTime: s.time })}
                          className={`py-1.5 px-2 rounded text-[11px] font-semibold border transition-colors ${
                            !s.available
                              ? 'bg-slate-200 text-slate-500 border-slate-300 cursor-not-allowed line-through'
                              : selected
                              ? 'bg-[#0f4c81] text-white border-[#0f4c81]'
                              : 'bg-white text-slate-800 border-slate-300 hover:border-[#0f4c81]'
                          }`}
                        >
                          {s.formattedTime} {!s.available ? '(Booked)' : ''}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <input 
                    type="time" 
                    value={newApt.appointmentTime} 
                    onChange={(e) => setNewApt({ ...newApt, appointmentTime: e.target.value })} 
                    className="admin-input" 
                  />
                )}
              </div>

              <div className="modal-footer-sticky pt-3 flex justify-end space-x-2">
                <button type="button" onClick={() => setShowAddModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={submitting} className="btn-primary">
                  {submitting ? 'Booking Appointment...' : 'Book & Generate Token'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
