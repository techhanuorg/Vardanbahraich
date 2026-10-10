import React, { useState, useEffect } from 'react';
import { UserCog, Plus, RefreshCw, X, Phone, Clock, CheckCircle2, Shield } from 'lucide-react';
import api from '../services/api';

export default function StaffPage() {
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    role: 'Staff Nurse',
    department: 'General Medicine',
    phone: '',
    shift: 'Day Shift (08:00 AM - 04:00 PM)'
  });
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  const fetchStaff = async () => {
    setLoading(true);
    try {
      const res = await api.get('/staff');
      if (res.data?.data) {
        setStaff(res.data.data);
      }
    } catch (err) {
      console.warn('Failed to fetch staff:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStaff();
  }, []);

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    setSubmitting(true);
    try {
      const res = await api.post('/staff', formData);
      setMessage({ type: 'success', text: res.data?.message || 'Staff member added successfully' });
      setShowAddModal(false);
      setFormData({
        name: '',
        role: 'Staff Nurse',
        department: 'General Medicine',
        phone: '',
        shift: 'Day Shift (08:00 AM - 04:00 PM)'
      });
      fetchStaff();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to add staff' });
    } finally {
      setSubmitting(false);
      setTimeout(() => setMessage(null), 5000);
    }
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#e5e7eb] gap-2">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Hospital Staff & Employee Directory</h2>
          <p className="text-xs text-gray-500">Manage doctors, clinical nursing staff, laboratory technicians & emergency personnel.</p>
        </div>

        <div className="flex items-center space-x-2">
          <button onClick={fetchStaff} className="btn-secondary text-xs flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-1.5 px-3 rounded-lg text-xs flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> + Add Staff Member
          </button>
        </div>
      </div>

      {/* Notifications */}
      {message && (
        <div className={`p-3 rounded-lg text-xs font-semibold flex items-center justify-between ${
          message.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
        }`}>
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} className="text-gray-500 hover:text-gray-800">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Staff Grid Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {staff.map((s) => (
          <div key={s.id} className="bg-white rounded-xl border border-gray-200 p-4 shadow-2xs flex flex-col justify-between hover:shadow-md transition-shadow">
            <div>
              <div className="flex items-start justify-between pb-2 border-b border-gray-100">
                <div className="flex items-center space-x-2.5">
                  <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs shrink-0">
                    {s.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-gray-900 leading-tight">{s.name}</h4>
                    <p className="text-[11px] text-blue-600 font-semibold">{s.role}</p>
                  </div>
                </div>

                <span className="text-[10px] bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                  {s.status || 'Active'}
                </span>
              </div>

              <div className="mt-3 space-y-1.5 text-xs text-gray-600">
                <p className="flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  <span><strong>Dept:</strong> {s.department || 'Clinical Care'}</span>
                </p>
                <p className="flex items-center gap-1.5 truncate">
                  <Clock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  <span><strong>Shift:</strong> {s.shift}</span>
                </p>
                {s.phone && (
                  <p className="flex items-center gap-1.5 text-gray-700">
                    <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                    <span>{s.phone}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-400">
              <span className="font-mono">{s.staff_code}</span>
              <span className="text-emerald-600 font-medium">Verified Staff</span>
            </div>
          </div>
        ))}
      </div>

      {/* Add Staff Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-5 border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">Add New Hospital Staff</h3>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sister Sunita Rawat"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="admin-input w-full py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Designation / Role *</label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                    className="admin-input w-full py-2 text-xs font-semibold"
                  >
                    <option value="Senior Consultant Physician">Senior Consultant Physician</option>
                    <option value="Emergency Medical Officer">Emergency Medical Officer</option>
                    <option value="Head Nursing Officer">Head Nursing Officer</option>
                    <option value="Staff Nurse">Staff Nurse</option>
                    <option value="Senior Lab Technician">Senior Lab Technician</option>
                    <option value="Digital Radiographer">Digital Radiographer</option>
                    <option value="Front Desk Receptionist">Front Desk Receptionist</option>
                    <option value="Ward Boy / Attendant">Ward Boy / Attendant</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Department</label>
                  <select
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    className="admin-input w-full py-2 text-xs"
                  >
                    <option value="General Medicine">General Medicine</option>
                    <option value="Emergency & Trauma">Emergency & Trauma</option>
                    <option value="ICU & Inpatient Care">ICU & Inpatient Care</option>
                    <option value="Pathology & Biochemistry">Pathology & Biochemistry</option>
                    <option value="Radiology & Imaging">Radiology & Imaging</option>
                    <option value="Reception & Helpdesk">Reception & Helpdesk</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Phone Number</label>
                <input
                  type="tel"
                  placeholder="e.g. +91 98123 45680"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="admin-input w-full py-2 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Duty Shift Timings</label>
                <select
                  value={formData.shift}
                  onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
                  className="admin-input w-full py-2 text-xs"
                >
                  <option value="Day Shift (08:00 AM - 04:00 PM)">Day Shift (08:00 AM - 04:00 PM)</option>
                  <option value="Evening Shift (04:00 PM - 12:00 AM)">Evening Shift (04:00 PM - 12:00 AM)</option>
                  <option value="Night Shift (08:00 PM - 08:00 AM)">Night Shift (08:00 PM - 08:00 AM)</option>
                  <option value="24x7 Emergency Rotation">24x7 Emergency Rotation</option>
                </select>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end space-x-2">
                <button type="button" onClick={() => setShowAddModal(false)} className="btn-secondary text-xs">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg text-xs disabled:opacity-50 shadow-2xs"
                >
                  {submitting ? 'Adding...' : 'Add Staff Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
