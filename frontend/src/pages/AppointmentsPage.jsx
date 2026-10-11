import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, List, Calendar as CalendarIcon, Filter, Clock, CheckCircle2, User, Eye, RefreshCw } from 'lucide-react';
import api from '../services/api';

export default function AppointmentsPage() {
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [timeFilter, setTimeFilter] = useState('All');
  const [doctorFilter, setDoctorFilter] = useState('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newApt, setNewApt] = useState({
    patientName: '',
    phone: '',
    age: 30,
    gender: 'Male',
    doctorId: '',
    appointmentDate: new Date().toISOString().split('T')[0],
    appointmentTime: '11:00:00'
  });

  const fetchAppointments = async () => {
    setLoading(true);
    try {
      const res = await api.get('/appointments');
      if (res.data?.data) {
        setAppointments(res.data.data);
      }
      const docRes = await api.get('/doctors');
      if (docRes.data?.data) {
        setDoctors(docRes.data.data);
      }
    } catch (err) {
      console.warn('Failed to fetch appointments:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, []);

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
      await api.post('/appointments', {
        doctorId: newApt.doctorId,
        patientName: newApt.patientName.trim(),
        patientPhone: newApt.phone.trim(),
        phone: newApt.phone.trim(),
        age: Number(newApt.age) || 30,
        gender: newApt.gender || 'Male',
        appointmentDate: newApt.appointmentDate,
        appointmentTime: newApt.appointmentTime || '11:00:00',
        bookingSource: 'manual'
      });
      await fetchAppointments();
      setShowAddModal(false);
      setNewApt({
        patientName: '',
        phone: '',
        age: 30,
        gender: 'Male',
        doctorId: '',
        appointmentDate: new Date().toISOString().split('T')[0],
        appointmentTime: '11:00:00'
      });
    } catch (err) {
      alert('Appointment book karne me error: ' + (err.response?.data?.message || err.message));
    } finally {
      setSubmitting(false);
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const filtered = appointments.filter(a => {
    if (timeFilter === 'Today' && a.appointment_date !== todayStr) return false;
    if (doctorFilter !== 'All' && a.doctor_id !== doctorFilter) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Page Sub-Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200">
        <div>
          <h2 className="text-xl font-bold text-gray-900 tracking-tight">Appointment Register</h2>
          <p className="text-xs text-gray-500 mt-0.5">Manage patient consultation slots, token numbers, and doctor daily rosters.</p>
        </div>

        <div className="mt-2 sm:mt-0 flex items-center space-x-2">
          <button onClick={fetchAppointments} className="btn-secondary text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button onClick={() => setShowAddModal(true)} className="btn-primary inline-flex items-center gap-1.5 text-xs">
            <Plus className="w-4 h-4" /> Book Appointment
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="admin-card flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-1.5">
            <span className="text-gray-500 font-semibold">Date Filter:</span>
            <select value={timeFilter} onChange={(e) => setTimeFilter(e.target.value)} className="admin-input w-auto text-xs py-1">
              <option value="All">All Dates</option>
              <option value="Today">Today Only ({todayStr})</option>
            </select>
          </div>

          <div className="flex items-center space-x-1.5">
            <span className="text-gray-500 font-semibold">Doctor Filter:</span>
            <select value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)} className="admin-input w-auto text-xs py-1">
              <option value="All">All Doctors</option>
              {doctors.map(d => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Appointments Data Table */}
      <div className="admin-card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-xs text-gray-500">Loading live appointments...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500">
              No appointments found. Book an appointment on WhatsApp to see live tokens!
            </div>
          ) : (
            <table className="admin-table">
              <thead>
                <tr>
                  <th className="w-24">Token No</th>
                  <th>Appointment Code</th>
                  <th>Patient Name</th>
                  <th>Doctor Name</th>
                  <th>Date</th>
                  <th>Time Slot</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(a => (
                  <tr key={a.id} className="hover:bg-gray-50 transition-colors">
                    <td className="font-mono text-emerald-700 text-xs font-bold">{a.token_number || 'TOKEN #01'}</td>
                    <td className="font-mono text-gray-500 text-xs font-bold">{a.appointment_code}</td>
                    <td className="font-bold text-gray-900">{a.patient_name}</td>
                    <td className="font-semibold text-gray-800">{a.doctor_name}</td>
                    <td className="font-mono text-xs text-gray-600">{a.appointment_date}</td>
                    <td className="font-mono text-xs text-gray-700">{a.appointment_time ? a.appointment_time.substring(0, 5) : '11:30'}</td>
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

      {/* Add Appointment Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-gray-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-300 rounded-md p-5 w-full max-w-md shadow-xl space-y-4">
            <div className="flex justify-between items-center border-b border-gray-200 pb-2.5">
              <h3 className="font-bold text-gray-900 text-sm">Book Manual Appointment</h3>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 font-bold">✕</button>
            </div>

            <form onSubmit={handleAddApt} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-gray-700 mb-1 block">Patient Name *</label>
                <input 
                  type="text" 
                  required 
                  value={newApt.patientName} 
                  onChange={(e) => setNewApt({ ...newApt, patientName: e.target.value })} 
                  className="admin-input" 
                  placeholder="e.g. Ramesh Kumar"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Phone Number</label>
                  <input 
                    type="text" 
                    value={newApt.phone} 
                    onChange={(e) => setNewApt({ ...newApt, phone: e.target.value })} 
                    className="admin-input" 
                    placeholder="9876543210"
                  />
                </div>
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
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Date</label>
                  <input 
                    type="date" 
                    value={newApt.appointmentDate} 
                    onChange={(e) => setNewApt({ ...newApt, appointmentDate: e.target.value })} 
                    className="admin-input" 
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Time Slot</label>
                  <input 
                    type="time" 
                    value={newApt.appointmentTime} 
                    onChange={(e) => setNewApt({ ...newApt, appointmentTime: e.target.value })} 
                    className="admin-input" 
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end space-x-2 border-t border-gray-200">
                <button type="button" onClick={() => setShowAddModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={submitting} className="btn-primary">
                  {submitting ? 'Booking Appointment...' : 'Book Appointment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
