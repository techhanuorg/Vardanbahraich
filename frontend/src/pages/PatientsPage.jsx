import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Filter, Download, MessageSquare, Eye, RefreshCw } from 'lucide-react';
import api from '../services/api';

export default function PatientsPage() {
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [genderFilter, setGenderFilter] = useState('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newPatient, setNewPatient] = useState({ name: '', phone: '', age: '', gender: 'Male', address: '' });

  const fetchPatients = async () => {
    setLoading(true);
    try {
      const res = await api.get('/patients');
      if (res.data?.data?.patients) {
        setPatients(res.data.data.patients);
      }
    } catch (err) {
      console.warn('Failed to fetch patients:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPatients();
  }, []);

  const handleAddPatient = async (e) => {
    e.preventDefault();
    if (!newPatient.name || !newPatient.phone) return;
    try {
      await api.post('/patients', newPatient);
      fetchPatients();
      setShowAddModal(false);
      setNewPatient({ name: '', phone: '', age: '', gender: 'Male', address: '' });
    } catch (err) {
      console.error('Failed to create patient:', err);
    }
  };

  const handleDeletePatient = async (id, name) => {
    if (!window.confirm(`Are you sure you want to delete patient "${name}"? This patient will only be removed because you manually confirmed.`)) return;
    try {
      await api.delete(`/patients/${id}`);
      fetchPatients();
    } catch (err) {
      alert('Failed to delete patient: ' + (err.response?.data?.message || err.message));
    }
  };

  const filtered = patients.filter(p => {
    const matchesSearch = (p.name || '').toLowerCase().includes(searchTerm.toLowerCase()) || (p.phone || '').includes(searchTerm);
    const matchesGender = genderFilter === 'All' || (p.gender || '').toLowerCase() === genderFilter.toLowerCase();
    return matchesSearch && matchesGender;
  });

  return (
    <div className="space-y-4">
      {/* Page Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200">
        <div>
          <h2 className="text-xl font-bold text-gray-900 tracking-tight">Patient Directory</h2>
          <p className="text-xs text-gray-500 mt-0.5">Manage patient database, medical records, and appointment history.</p>
        </div>

        <div className="mt-2 sm:mt-0 flex items-center space-x-2">
          <button onClick={fetchPatients} className="btn-secondary text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button onClick={() => setShowAddModal(true)} className="btn-primary text-xs">
            <Plus className="w-4 h-4" /> Add Patient
          </button>
          <Link to="/imports" className="btn-secondary text-xs">
            <Download className="w-4 h-4" /> Import CSV
          </Link>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="admin-card flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex items-center space-x-2 flex-1 max-w-md">
          <div className="relative w-full">
            <input 
              type="text" 
              placeholder="Search patient by name or phone..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="admin-input pl-8 text-xs py-1.5"
            />
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          </div>
        </div>

        {/* Filters */}
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-1.5">
            <span className="text-gray-500 font-semibold">Gender Filter:</span>
            <select value={genderFilter} onChange={(e) => setGenderFilter(e.target.value)} className="admin-input w-auto text-xs py-1">
              <option value="All">All Genders</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
          </div>
        </div>
      </div>

      {/* Patients Data Table */}
      <div className="admin-card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-xs text-gray-500">Loading patients from database...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500">
              No patients found in system. Book an appointment on WhatsApp to add live patients automatically!
            </div>
          ) : (
            <table className="admin-table">
              <thead>
                <tr>
                  <th className="w-28">Patient ID</th>
                  <th>Full Name</th>
                  <th>Phone Number</th>
                  <th>Age</th>
                  <th>Gender</th>
                  <th>Source</th>
                  <th>Registered On</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(p => (
                  <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                    <td className="font-mono text-gray-500 text-xs font-bold">{p.patient_code || p.id}</td>
                    <td className="font-bold text-gray-900">{p.name}</td>
                    <td className="font-mono text-gray-700">{p.phone}</td>
                    <td>{p.age ? `${p.age} yrs` : 'N/A'}</td>
                    <td className="capitalize">{p.gender}</td>
                    <td className="uppercase text-[10px] font-semibold text-emerald-700">{p.source || 'whatsapp'}</td>
                    <td className="font-mono text-xs text-gray-600">{new Date(p.created_at || Date.now()).toLocaleDateString()}</td>
                    <td>
                      <span className="badge badge-success">Active</span>
                    </td>
                    <td className="text-right space-x-2 whitespace-nowrap">
                      <Link to={`/patients/${p.id}`} className="text-blue-600 hover:text-blue-800 font-semibold text-xs inline-flex items-center gap-0.5">
                        <Eye className="w-3 h-3" /> Profile
                      </Link>
                      <button 
                        type="button"
                        onClick={() => handleDeletePatient(p.id, p.name)}
                        className="text-rose-600 hover:text-rose-800 font-semibold text-xs ml-2 cursor-pointer hover:underline"
                        title="Delete patient manually"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add Patient Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-gray-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-300 rounded-md p-5 w-full max-w-md shadow-xl space-y-4">
            <div className="flex justify-between items-center border-b border-gray-200 pb-2.5">
              <h3 className="font-bold text-gray-900 text-sm">Add New Patient Record</h3>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 font-bold">✕</button>
            </div>

            <form onSubmit={handleAddPatient} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-gray-700 mb-1 block">Full Name *</label>
                <input 
                  type="text" 
                  required 
                  value={newPatient.name} 
                  onChange={(e) => setNewPatient({ ...newPatient, name: e.target.value })} 
                  className="admin-input" 
                  placeholder="e.g. Ramesh Kumar"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Phone Number *</label>
                  <input 
                    type="text" 
                    required 
                    value={newPatient.phone} 
                    onChange={(e) => setNewPatient({ ...newPatient, phone: e.target.value })} 
                    className="admin-input" 
                    placeholder="9876543210"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Age</label>
                  <input 
                    type="number" 
                    value={newPatient.age} 
                    onChange={(e) => setNewPatient({ ...newPatient, age: e.target.value })} 
                    className="admin-input" 
                    placeholder="e.g. 42"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-gray-700 mb-1 block">Gender</label>
                <select 
                  value={newPatient.gender} 
                  onChange={(e) => setNewPatient({ ...newPatient, gender: e.target.value })} 
                  className="admin-input"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>

              <div className="pt-3 flex justify-end space-x-2 border-t border-gray-200">
                <button type="button" onClick={() => setShowAddModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Save Patient</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
