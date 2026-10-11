import React, { useState, useEffect } from 'react';
import { 
  Users, UserPlus, Phone, Clock, ShieldCheck, Search, Filter, 
  Trash2, Edit, RefreshCw, AlertCircle, CheckCircle2, UserCheck, Stethoscope
} from 'lucide-react';
import api from '../services/api';

export default function StaffPage() {
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  
  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    role: '',
    department: 'General Medicine',
    phone: '',
    shift: 'Day Shift (08:00 AM - 04:00 PM)',
    status: 'Active'
  });
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const fetchStaff = async () => {
    try {
      setLoading(true);
      const res = await api.get('/staff');
      if (res.data?.data) {
        setStaffList(res.data.data);
      }
    } catch (err) {
      console.error('Failed to fetch staff list:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStaff();
  }, []);

  const handleOpenAdd = () => {
    setEditingStaff(null);
    setFormData({
      name: '',
      role: '',
      department: 'General Medicine',
      phone: '',
      shift: 'Day Shift (08:00 AM - 04:00 PM)',
      status: 'Active'
    });
    setShowAddModal(true);
  };

  const handleOpenEdit = (staff) => {
    setEditingStaff(staff);
    setFormData({
      name: staff.name || '',
      role: staff.role || '',
      department: staff.department || 'General Medicine',
      phone: staff.phone || '',
      shift: staff.shift || 'Day Shift (08:00 AM - 04:00 PM)',
      status: staff.status || 'Active'
    });
    setShowAddModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage({ type: '', text: '' });

    try {
      if (editingStaff) {
        await api.put(`/staff/${editingStaff.id}`, formData);
        setMessage({ type: 'success', text: 'Staff record updated successfully!' });
      } else {
        await api.post('/staff', formData);
        setMessage({ type: 'success', text: 'New staff member added successfully!' });
      }
      setShowAddModal(false);
      fetchStaff();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (staff) => {
    const nextStatus = staff.status === 'Active' ? 'On Leave' : 'Active';
    try {
      await api.put(`/staff/${staff.id}`, { ...staff, status: nextStatus });
      fetchStaff();
    } catch (err) {
      alert('Failed to update status: ' + err.message);
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Are you sure you want to remove ${name} from the staff list?`)) return;
    try {
      await api.delete(`/staff/${id}`);
      fetchStaff();
    } catch (err) {
      alert('Failed to delete staff member: ' + err.message);
    }
  };

  // Metrics calculation
  const totalStaff = staffList.length;
  const activeStaff = staffList.filter(s => s.status === 'Active').length;
  const doctorsCount = staffList.filter(s => (s.role || '').toLowerCase().includes('doctor') || (s.role || '').toLowerCase().includes('consultant')).length;
  const nursingCount = staffList.filter(s => (s.role || '').toLowerCase().includes('nurse') || (s.role || '').toLowerCase().includes('nursing') || (s.role || '').toLowerCase().includes('sister')).length;

  const departments = ['ALL', ...new Set(staffList.map(s => s.department).filter(Boolean))];

  const filteredStaff = staffList.filter(s => {
    const matchesSearch = 
      (s.name || '').toLowerCase().includes(search.toLowerCase()) ||
      (s.role || '').toLowerCase().includes(search.toLowerCase()) ||
      (s.staff_code || '').toLowerCase().includes(search.toLowerCase());
    const matchesDept = deptFilter === 'ALL' || s.department === deptFilter;
    return matchesSearch && matchesDept;
  });

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-[#e5e7eb]">
        <div>
          <h2 className="text-2xl font-bold text-[#111827]">Staff & Duty Roster</h2>
          <p className="text-xs text-[#6b7280] mt-0.5">Manage hospital personnel, clinical shifts, and on-duty attendance.</p>
        </div>

        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button onClick={fetchStaff} className="btn-secondary text-xs flex items-center gap-1">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button onClick={handleOpenAdd} className="btn-primary text-xs flex items-center gap-1.5">
            <UserPlus className="w-3.5 h-3.5" /> Add Staff Member
          </button>
        </div>
      </div>

      {/* Alert Notification */}
      {message.text && (
        <div className={`p-3 rounded-md text-xs flex items-center justify-between ${
          message.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
        }`}>
          <div className="flex items-center gap-2">
            {message.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-rose-600" />}
            <span>{message.text}</span>
          </div>
          <button onClick={() => setMessage({ type: '', text: '' })} className="font-bold">&times;</button>
        </div>
      )}

      {/* 4 Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="admin-card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Total Hospital Staff</p>
            <p className="text-2xl font-bold text-[#111827] mt-1">{totalStaff}</p>
            <p className="text-[11px] text-[#2563eb] font-medium mt-0.5">Registered Employees</p>
          </div>
          <div className="p-2.5 bg-[#eff6ff] text-[#2563eb] rounded-md border border-[#bfdbfe]">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="admin-card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Active On Duty</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{activeStaff}</p>
            <p className="text-[11px] text-emerald-700 font-medium mt-0.5">{Math.round((activeStaff / (totalStaff || 1)) * 100)}% Present Today</p>
          </div>
          <div className="p-2.5 bg-[#dcfce7] text-[#16a34a] rounded-md border border-[#bbf7d0]">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="admin-card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Medical Officers</p>
            <p className="text-2xl font-bold text-[#111827] mt-1">{doctorsCount}</p>
            <p className="text-[11px] text-blue-600 font-medium mt-0.5">Consultants & EMOs</p>
          </div>
          <div className="p-2.5 bg-blue-50 text-blue-600 rounded-md border border-blue-200">
            <Stethoscope className="w-5 h-5" />
          </div>
        </div>

        <div className="admin-card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Nursing & Support</p>
            <p className="text-2xl font-bold text-[#111827] mt-1">{nursingCount}</p>
            <p className="text-[11px] text-amber-600 font-medium mt-0.5">ICU & Ward Nursing</p>
          </div>
          <div className="p-2.5 bg-amber-50 text-amber-600 rounded-md border border-amber-200">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-lg border border-[#e5e7eb]">
        <div className="relative w-full sm:w-72">
          <input
            type="text"
            placeholder="Search by name, role or employee code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="admin-input pl-8 py-1.5 text-xs w-full"
          />
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-3.5 h-3.5 text-gray-500" />
          <span className="text-xs font-medium text-gray-600">Department:</span>
          <select 
            value={deptFilter} 
            onChange={(e) => setDeptFilter(e.target.value)}
            className="admin-input py-1 px-2 text-xs"
          >
            {departments.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Staff Roster Table */}
      <div className="admin-card">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-xs text-gray-500">Loading staff records from database...</div>
          ) : filteredStaff.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500">No staff members found matching criteria.</div>
          ) : (
            <table className="admin-table text-xs">
              <thead>
                <tr>
                  <th>Employee Code</th>
                  <th>Staff Name</th>
                  <th>Designation / Role</th>
                  <th>Department</th>
                  <th>Contact Phone</th>
                  <th>Duty Shift</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredStaff.map((staff) => (
                  <tr key={staff.id} className="hover:bg-gray-50 transition-colors">
                    <td className="font-mono font-bold text-blue-700">
                      {staff.staff_code || 'EMP-00'}
                    </td>
                    <td>
                      <div className="font-bold text-[#111827] flex items-center gap-2">
                        <div className="w-7 h-7 bg-blue-100 text-blue-700 font-bold rounded-full flex items-center justify-center text-xs">
                          {staff.name ? staff.name.charAt(0) : 'S'}
                        </div>
                        <span>{staff.name}</span>
                      </div>
                    </td>
                    <td className="text-gray-700 font-medium">
                      {staff.role}
                    </td>
                    <td>
                      <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-medium text-[11px] border border-gray-200">
                        {staff.department}
                      </span>
                    </td>
                    <td className="font-mono text-gray-600">
                      {staff.phone ? (
                        <span className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-emerald-600" />
                          {staff.phone}
                        </span>
                      ) : (
                        <span className="text-gray-400 italic">Not listed</span>
                      )}
                    </td>
                    <td className="text-gray-600">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-amber-500" />
                        {staff.shift}
                      </span>
                    </td>
                    <td>
                      <button 
                        onClick={() => handleToggleStatus(staff)}
                        title="Click to toggle status"
                        className={`px-2 py-0.5 rounded text-[11px] font-bold border cursor-pointer transition-colors ${
                          staff.status === 'Active' 
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100' 
                            : 'bg-amber-50 text-amber-700 border-amber-300 hover:bg-amber-100'
                        }`}
                      >
                        {staff.status === 'Active' ? 'Active' : 'On Leave'}
                      </button>
                    </td>
                    <td className="text-right space-x-1">
                      <button 
                        onClick={() => handleOpenEdit(staff)}
                        className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                        title="Edit staff details"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button 
                        onClick={() => handleDelete(staff.id, staff.name)}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                        title="Remove staff member"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add / Edit Staff Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-[#111827] text-base">
                {editingStaff ? 'Edit Staff Member' : 'Register New Staff Member'}
              </h3>
              <button 
                onClick={() => setShowAddModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg leading-none"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dr. Ramesh Gupta"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="admin-input w-full text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Designation / Role *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Senior Medical Officer / Staff Nurse"
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  className="admin-input w-full text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Department</label>
                  <select
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    className="admin-input w-full text-xs"
                  >
                    <option value="General Medicine">General Medicine</option>
                    <option value="Emergency & Trauma">Emergency & Trauma</option>
                    <option value="ICU & Inpatient Care">ICU & Inpatient Care</option>
                    <option value="Pathology & Biochemistry">Pathology & Biochemistry</option>
                    <option value="Radiology / Imaging">Radiology / Imaging</option>
                    <option value="Reception & Helpdesk">Reception & Helpdesk</option>
                    <option value="Administration">Administration</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="admin-input w-full text-xs"
                  >
                    <option value="Active">Active</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Off Duty">Off Duty</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  placeholder="+919812345678"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="admin-input w-full text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Assigned Shift / Timings</label>
                <input
                  type="text"
                  placeholder="e.g. Day Shift (08:00 AM - 04:00 PM)"
                  value={formData.shift}
                  onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
                  className="admin-input w-full text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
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
                  className="btn-primary text-xs"
                >
                  {submitting ? 'Saving...' : editingStaff ? 'Update Staff' : 'Add Staff'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
