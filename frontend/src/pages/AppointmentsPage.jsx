import React, { useState } from 'react';
import { Plus, List, Calendar as CalendarIcon, Filter, Clock, CheckCircle2, User, Eye, Edit, Trash2 } from 'lucide-react';

export default function AppointmentsPage() {
  const [viewMode, setViewMode] = useState('List');
  const [timeFilter, setTimeFilter] = useState('Today');
  const [doctorFilter, setDoctorFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const [appointments, setAppointments] = useState([
    { id: 1, token: 'TOKEN #01', code: 'HSP-48291', time: '09:00 AM', date: 'Today', patient: 'Ramesh Kumar', doctor: 'Dr. Amit Sharma', department: 'General Medicine', status: 'Confirmed' },
    { id: 2, token: 'TOKEN #02', code: 'HSP-59102', time: '09:30 AM', date: 'Today', patient: 'Sunita Devi', doctor: 'Dr. Neha Verma', department: 'Neurology', status: 'Waiting' },
    { id: 3, token: 'TOKEN #03', code: 'HSP-20491', time: '10:00 AM', date: 'Today', patient: 'Arjun Singh', doctor: 'Dr. Raj Kumar', department: 'General Medicine', status: 'Confirmed' },
    { id: 4, token: 'TOKEN #04', code: 'HSP-94812', time: '11:15 AM', date: 'Today', patient: 'Anita Devi', doctor: 'Dr. Priya Gupta', department: 'Neurology', status: 'Pending' },
    { id: 5, token: 'TOKEN #05', code: 'HSP-38192', time: '02:00 PM', date: 'Tomorrow', patient: 'Rahul Kumar', doctor: 'Dr. Rajesh Patel', department: 'Pediatrics', status: 'Confirmed' }
  ]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [newApt, setNewApt] = useState({ patient: '', doctor: 'Dr. Amit Sharma', department: 'General Medicine', time: '09:00 AM', date: 'Today' });

  const handleAddApt = (e) => {
    e.preventDefault();
    if (!newApt.patient) return;
    const tokenSeq = appointments.length + 1;
    const tokenStr = `TOKEN #${tokenSeq < 10 ? '0' + tokenSeq : tokenSeq}`;
    setAppointments([...appointments, { id: Date.now(), token: tokenStr, code: 'HSP-' + Math.floor(10000 + Math.random() * 90000), ...newApt, status: 'Confirmed' }]);
    setShowAddModal(false);
    setNewApt({ patient: '', doctor: 'Dr. Amit Sharma', department: 'General Medicine', time: '09:00 AM', date: 'Today' });
  };

  const filtered = appointments.filter(a => {
    if (timeFilter !== 'All' && a.date !== timeFilter) return false;
    if (doctorFilter !== 'All' && a.doctor !== doctorFilter) return false;
    if (deptFilter !== 'All' && a.department !== deptFilter) return false;
    if (statusFilter !== 'All' && a.status !== statusFilter) return false;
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

        <div className="mt-2 sm:mt-0">
          <button onClick={() => setShowAddModal(true)} className="btn-primary inline-flex items-center gap-1.5 text-xs">
            <Plus className="w-4 h-4" /> Book Appointment
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="admin-card flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        {/* View Tabs */}
        <div className="flex items-center space-x-1 border border-gray-300 rounded-md p-0.5 bg-gray-50 shrink-0">
          <button
            onClick={() => setViewMode('List')}
            className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              viewMode === 'List' ? 'bg-white text-blue-700 shadow-2xs font-bold border border-gray-200' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <List className="w-3.5 h-3.5" /> List View
          </button>
          <button
            onClick={() => setViewMode('Calendar')}
            className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              viewMode === 'Calendar' ? 'bg-white text-blue-700 shadow-2xs font-bold border border-gray-200' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <CalendarIcon className="w-3.5 h-3.5" /> Calendar View
          </button>
        </div>

        {/* Dropdown Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center space-x-1.5">
            <span className="text-gray-500 font-semibold">Time:</span>
            <select value={timeFilter} onChange={(e) => setTimeFilter(e.target.value)} className="admin-input w-auto text-xs py-1">
              <option value="All">All Days</option>
              <option value="Today">Today</option>
              <option value="Tomorrow">Tomorrow</option>
            </select>
          </div>

          <div className="flex items-center space-x-1.5">
            <span className="text-gray-500 font-semibold">Doctor:</span>
            <select value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)} className="admin-input w-auto text-xs py-1">
              <option value="All">All Doctors</option>
              <option value="Dr. Amit Sharma">Dr. Amit Sharma</option>
              <option value="Dr. Neha Verma">Dr. Neha Verma</option>
              <option value="Dr. Raj Kumar">Dr. Raj Kumar</option>
            </select>
          </div>

          <div className="flex items-center space-x-1.5">
            <span className="text-gray-500 font-semibold">Department:</span>
            <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="admin-input w-auto text-xs py-1">
              <option value="All">All Departments</option>
              <option value="General Medicine">General Medicine</option>
              <option value="Neurology">Neurology</option>
              <option value="Cardiology">Cardiology</option>
            </select>
          </div>

          <div className="flex items-center space-x-1.5">
            <span className="text-gray-500 font-semibold">Status:</span>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="admin-input w-auto text-xs py-1">
              <option value="All">All Statuses</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Waiting">Waiting</option>
              <option value="Pending">Pending</option>
            </select>
          </div>
        </div>
      </div>

      {/* Appointments Data Table */}
      {viewMode === 'List' ? (
        <div className="admin-card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th className="w-24">Token</th>
                  <th className="w-24">Time</th>
                  <th>Patient Name</th>
                  <th>Doctor</th>
                  <th>Department</th>
                  <th className="w-24">Status</th>
                  <th className="w-28 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(a => (
                  <tr key={a.id} className="hover:bg-gray-50 transition-colors">
                    <td className="font-mono text-xs font-bold text-blue-700">{a.token || 'TOKEN #01'}</td>
                    <td className="font-mono text-xs font-semibold text-gray-700">{a.time}</td>
                    <td className="font-bold text-gray-900">{a.patient}</td>
                    <td className="text-gray-800 font-medium">{a.doctor}</td>
                    <td className="text-gray-600">{a.department}</td>
                    <td>
                      <span className={
                        a.status === 'Confirmed' ? 'badge badge-success' :
                        a.status === 'Waiting' ? 'badge badge-warning' : 'badge badge-info'
                      }>
                        {a.status}
                      </span>
                    </td>
                    <td className="text-right space-x-2">
                      <button className="text-blue-600 hover:text-blue-800 font-semibold text-xs inline-flex items-center gap-0.5">
                        <Eye className="w-3 h-3" /> View
                      </button>
                      <button className="text-gray-600 hover:text-gray-900 font-semibold text-xs inline-flex items-center gap-0.5">
                        <Edit className="w-3 h-3" /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="admin-card p-8 text-center space-y-3">
          <CalendarIcon className="w-10 h-10 text-gray-400 mx-auto" />
          <h3 className="font-bold text-gray-800 text-sm">Doctor Calendar Roster</h3>
          <p className="text-xs text-gray-500">Scheduled patient consultations for Vardan Hospital doctors.</p>
        </div>
      )}

      {/* New Appointment Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-gray-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-300 rounded-md p-5 w-full max-w-md shadow-xl space-y-4">
            <div className="flex justify-between items-center border-b border-gray-200 pb-2.5">
              <h3 className="font-bold text-gray-900 text-sm">Book New Patient Appointment</h3>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 font-bold">✕</button>
            </div>

            <form onSubmit={handleAddApt} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-gray-700 mb-1 block">Patient Full Name *</label>
                <input 
                  type="text" 
                  required 
                  value={newApt.patient} 
                  onChange={(e) => setNewApt({ ...newApt, patient: e.target.value })} 
                  className="admin-input" 
                  placeholder="e.g. Ramesh Kumar"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Doctor</label>
                  <select 
                    value={newApt.doctor} 
                    onChange={(e) => setNewApt({ ...newApt, doctor: e.target.value })} 
                    className="admin-input"
                  >
                    <option value="Dr. Amit Sharma">Dr. Amit Sharma</option>
                    <option value="Dr. Neha Verma">Dr. Neha Verma</option>
                    <option value="Dr. Raj Kumar">Dr. Raj Kumar</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Department</label>
                  <select 
                    value={newApt.department} 
                    onChange={(e) => setNewApt({ ...newApt, department: e.target.value })} 
                    className="admin-input"
                  >
                    <option value="General Medicine">General Medicine</option>
                    <option value="Neurology">Neurology</option>
                    <option value="Cardiology">Cardiology</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Time Slot</label>
                  <input 
                    type="text" 
                    value={newApt.time} 
                    onChange={(e) => setNewApt({ ...newApt, time: e.target.value })} 
                    className="admin-input font-mono" 
                    placeholder="09:00 AM"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Date</label>
                  <input 
                    type="text" 
                    value={newApt.date} 
                    onChange={(e) => setNewApt({ ...newApt, date: e.target.value })} 
                    className="admin-input" 
                    placeholder="Today"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end space-x-2 border-t border-gray-200">
                <button type="button" onClick={() => setShowAddModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Confirm Appointment</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
