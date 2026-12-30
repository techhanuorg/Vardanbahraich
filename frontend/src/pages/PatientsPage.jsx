import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Download, Eye, RefreshCw, X } from 'lucide-react';
import api from '../services/api';

export default function PatientsPage() {
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [genderFilter, setGenderFilter] = useState('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newPatient, setNewPatient] = useState({ name: '', phone: '', age: '', gender: 'Male', address: '' });
  const [savingPatient, setSavingPatient] = useState(false);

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
    setSavingPatient(true);
    try {
      await api.post('/patients', newPatient);
      fetchPatients();
      setShowAddModal(false);
      setNewPatient({ name: '', phone: '', age: '', gender: 'Male', address: '' });
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create patient');
    } finally {
      setSavingPatient(false);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Patients</h2>
          <p className="text-xs text-slate-600 mt-1">Registered patient records and visit history.</p>
        </div>

        <div className="flex items-center space-x-2">
          <button type="button" onClick={fetchPatients} disabled={loading} className="btn-secondary text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{loading ? 'Loading...' : 'Refresh'}</span>
          </button>
          <button type="button" onClick={() => setShowAddModal(true)} className="btn-primary text-xs">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Patient</span>
          </button>
          <Link to="/imports" className="btn-secondary text-xs">
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Import CSV</span>
          </Link>
        </div>
      </div>

      {/* Inline Search & Filter Toolbar (Avoids heavy wrapper card) */}
      <div className="flex flex-wrap items-center gap-4 text-xs pb-2">
        <div className="flex items-center gap-2 flex-1 min-w-[260px] max-w-md">
          <label htmlFor="patient-search" className="text-xs font-semibold text-slate-700 whitespace-nowrap">
            Search:
          </label>
          <div className="relative flex-1">
            <input
              id="patient-search"
              type="text"
              placeholder="Patient name or mobile number"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="admin-input pl-8 text-xs"
            />
            <Search className="w-3.5 h-3.5 text-slate-600 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="patient-gender-filter" className="text-xs font-semibold text-slate-700 whitespace-nowrap">
            Gender:
          </label>
          <select
            id="patient-gender-filter"
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value)}
            className="admin-input w-auto text-xs"
          >
            <option value="All">All Genders</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
          </select>
        </div>
      </div>

      {/* Patients Data Table */}
      <div className="admin-card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-6 text-left text-xs text-slate-600">Loading patients...</div>
          ) : filtered.length === 0 ? (
            <div className="p-6 text-left text-xs text-slate-600">
              No patients registered yet. Click Add Patient or register via WhatsApp to begin.
            </div>
          ) : (
            <table className="admin-table">
              <thead>
                <tr>
                  <th className="w-28">Patient ID</th>
                  <th>Full Name</th>
                  <th>Actions</th>
                  <th>Phone Number</th>
                  <th>Age</th>
                  <th>Gender</th>
                  <th>Source</th>
                  <th>Registered On</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(p => (
                  <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                    <td className="font-mono text-gray-600 text-xs font-bold">{p.patient_code || p.id}</td>
                    <td className="font-bold text-gray-900">{p.name}</td>
                    <td className="space-x-2 whitespace-nowrap">
                      <Link to={`/patients/${p.id}`} className="text-blue-700 hover:underline font-semibold text-xs inline-flex items-center gap-0.5">
                        <Eye className="w-3 h-3" aria-hidden="true" /> Profile
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDeletePatient(p.id, p.name)}
                        className="text-gray-600 hover:text-rose-700 font-semibold text-xs ml-2 cursor-pointer hover:underline"
                        title="Delete patient manually"
                      >
                        Delete
                      </button>
                    </td>
                    <td className="font-mono text-gray-700">{p.phone}</td>
                    <td>{p.age ? `${p.age} yrs` : 'N/A'}</td>
                    <td className="capitalize">{p.gender}</td>
                    <td className="uppercase text-xs font-semibold text-emerald-700">{p.source || 'whatsapp'}</td>
                    <td className="font-mono text-xs text-gray-600">{new Date(p.created_at || Date.now()).toLocaleDateString()}</td>
                    <td>
                      <span className="badge badge-success">Active</span>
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
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 rounded-lg p-5 w-full max-w-md shadow-xl space-y-4 modal-panel text-left">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="font-bold text-slate-900 text-sm">Add Patient Record</h3>
              <button type="button" onClick={() => setShowAddModal(false)} aria-label="Close modal" className="text-slate-500 hover:text-slate-900 p-1 rounded">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddPatient} className="space-y-3 text-xs">
              <div>
                <label htmlFor="new-patient-name" className="font-semibold text-gray-700 mb-1 block">Full Name *</label>
                <input
                  id="new-patient-name"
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
                  <label htmlFor="new-patient-phone" className="font-semibold text-gray-700 mb-1 block">Phone Number *</label>
                  <input
                    id="new-patient-phone"
                    type="text"
                    required
                    value={newPatient.phone}
                    onChange={(e) => setNewPatient({ ...newPatient, phone: e.target.value })}
                    className="admin-input"
                    placeholder="9876543210"
                  />
                </div>
                <div>
                  <label htmlFor="new-patient-age" className="font-semibold text-gray-700 mb-1 block">Age</label>
                  <input
                    id="new-patient-age"
                    type="number"
                    value={newPatient.age}
                    onChange={(e) => setNewPatient({ ...newPatient, age: e.target.value })}
                    className="admin-input"
                    placeholder="e.g. 42"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="new-patient-gender" className="font-semibold text-gray-700 mb-1 block">Gender</label>
                <select
                  id="new-patient-gender"
                  value={newPatient.gender}
                  onChange={(e) => setNewPatient({ ...newPatient, gender: e.target.value })}
                  className="admin-input"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>

              <div className="modal-footer-sticky flex justify-end space-x-2">
                <button type="button" onClick={() => setShowAddModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={savingPatient} className="btn-primary">
                  {savingPatient ? 'Saving...' : 'Save Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
