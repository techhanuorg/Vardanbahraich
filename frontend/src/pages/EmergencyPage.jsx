import React, { useState, useEffect } from 'react';
import { AlertTriangle, Plus, RefreshCw, X, HeartPulse, Clock, Activity, CheckCircle2, ArrowRight } from 'lucide-react';
import api from '../services/api';

export default function EmergencyPage() {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [formData, setFormData] = useState({
    patient_name: '',
    phone: '',
    age: '',
    gender: 'Male',
    triage_priority: 'Severe',
    symptoms: '',
    attending_doctor: 'Dr. Raj Kumar',
    vitals: '',
    notes: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  const fetchEmergencyCases = async () => {
    setLoading(true);
    try {
      const res = await api.get('/emergency');
      if (res.data?.data) {
        setCases(res.data.data);
      }
    } catch (err) {
      console.warn('Failed to fetch emergency cases:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmergencyCases();
  }, []);

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!formData.patient_name.trim()) return;

    setSubmitting(true);
    try {
      const res = await api.post('/emergency', formData);
      setMessage({ type: 'success', text: res.data?.message || 'Emergency case registered successfully' });
      setShowAddModal(false);
      setFormData({
        patient_name: '',
        phone: '',
        age: '',
        gender: 'Male',
        triage_priority: 'Severe',
        symptoms: '',
        attending_doctor: 'Dr. Raj Kumar',
        vitals: '',
        notes: ''
      });
      fetchEmergencyCases();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Registration failed' });
    } finally {
      setSubmitting(false);
      setTimeout(() => setMessage(null), 5000);
    }
  };

  const handleUpdateStatus = async (id, newStatus) => {
    try {
      const res = await api.put(`/emergency/${id}/status`, { status: newStatus });
      setMessage({ type: 'success', text: res.data?.message || 'Status updated' });
      fetchEmergencyCases();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Update failed' });
    } finally {
      setTimeout(() => setMessage(null), 5000);
    }
  };

  const activeCases = cases.filter(c => c.status !== 'Discharged');
  const criticalCount = activeCases.filter(c => c.triage_priority === 'Critical').length;
  const severeCount = activeCases.filter(c => c.triage_priority === 'Severe').length;

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#e5e7eb] gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-gray-900">24x7 Emergency Room & Triage</h2>
            <span className="animate-pulse bg-rose-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">
              Live Trauma Desk
            </span>
          </div>
          <p className="text-xs text-gray-500">Immediate trauma care, triage prioritization & emergency room admissions.</p>
        </div>

        <div className="flex items-center space-x-2">
          <button onClick={fetchEmergencyCases} className="btn-secondary text-xs flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="bg-rose-600 hover:bg-rose-700 text-white font-semibold py-1.5 px-3 rounded-lg text-xs flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> + New Emergency Intake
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

      {/* Triage Level Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500 uppercase">Active Emergency Cases</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{activeCases.length}</p>
          <p className="text-[11px] text-gray-500">In ER / Under Treatment</p>
        </div>

        <div className="bg-white rounded-xl border border-rose-200 bg-rose-50/20 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-rose-600 uppercase">Critical Priority (Red)</p>
          <p className="text-2xl font-bold text-rose-700 mt-1">{criticalCount}</p>
          <p className="text-[11px] text-rose-600 font-medium">Requires immediate resuscitation</p>
        </div>

        <div className="bg-white rounded-xl border border-amber-200 bg-amber-50/20 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-amber-600 uppercase">Severe Priority (Yellow)</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">{severeCount}</p>
          <p className="text-[11px] text-amber-600 font-medium">Urgent medical intervention</p>
        </div>

        <div className="bg-white rounded-xl border border-emerald-200 bg-emerald-50/20 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-emerald-600 uppercase">Attending Doctor</p>
          <p className="text-base font-bold text-gray-900 mt-1.5 truncate">Dr. Raj Kumar</p>
          <p className="text-[11px] text-emerald-700 font-medium">24x7 EMO On Duty</p>
        </div>
      </div>

      {/* Emergency Cases Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-2xs">
        <div className="p-3.5 border-b border-gray-200 bg-gray-50/70 flex items-center justify-between">
          <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Emergency Intake Tracker</h3>
          <span className="text-xs text-gray-500 font-medium">Showing {cases.length} cases</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-500 border-b border-gray-200 font-semibold">
              <tr>
                <th className="py-2.5 px-4">Case Code</th>
                <th className="py-2.5 px-4">Patient Details</th>
                <th className="py-2.5 px-4">Triage Priority</th>
                <th className="py-2.5 px-4">Symptoms & Vitals</th>
                <th className="py-2.5 px-4">Attending Doctor</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {cases.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-gray-400">
                    No emergency cases recorded currently.
                  </td>
                </tr>
              ) : (
                cases.map((c) => {
                  const isCritical = c.triage_priority === 'Critical';
                  const isSevere = c.triage_priority === 'Severe';

                  return (
                    <tr key={c.id} className="hover:bg-gray-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-blue-700">
                        {c.case_code}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-bold text-gray-900">{c.patient_name}</p>
                        <p className="text-[11px] text-gray-500">{c.age} yrs • {c.gender} {c.phone ? `• ${c.phone}` : ''}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          isCritical 
                            ? 'bg-rose-100 text-rose-800 border border-rose-300' 
                            : (isSevere ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-emerald-100 text-emerald-800 border border-emerald-300')
                        }`}>
                          {c.triage_priority}
                        </span>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <p className="text-gray-900 font-medium truncate">{c.symptoms}</p>
                        <p className="text-[11px] text-gray-500 truncate">Vitals: {c.vitals || 'Not recorded'}</p>
                      </td>
                      <td className="py-3 px-4 font-medium text-gray-800">
                        {c.attending_doctor || 'Dr. Raj Kumar'}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          c.status === 'Under Treatment'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : (c.status === 'Admitted IPD' ? 'bg-purple-50 text-purple-700 border border-purple-200' : 'bg-gray-100 text-gray-700')
                        }`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end space-x-1.5">
                          {c.status === 'Under Treatment' && (
                            <>
                              <button
                                onClick={() => handleUpdateStatus(c.id, 'Admitted IPD')}
                                className="px-2 py-1 rounded bg-purple-50 text-purple-700 hover:bg-purple-100 font-semibold text-[10px] border border-purple-200"
                                title="Transfer and admit to IPD bed"
                              >
                                Admit IPD
                              </button>
                              <button
                                onClick={() => handleUpdateStatus(c.id, 'Discharged')}
                                className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold text-[10px] border border-emerald-200"
                              >
                                Discharge
                              </button>
                            </>
                          )}
                          {c.status === 'Admitted IPD' && (
                            <button
                              onClick={() => handleUpdateStatus(c.id, 'Discharged')}
                              className="px-2 py-1 rounded bg-gray-100 text-gray-700 hover:bg-gray-200 font-semibold text-[10px]"
                            >
                              Discharge
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Emergency Admission Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-5 border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                <h3 className="text-base font-bold text-gray-900">New Emergency Patient Intake</h3>
              </div>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Patient Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="Enter Patient Full Name"
                    value={formData.patient_name}
                    onChange={(e) => setFormData({ ...formData, patient_name: e.target.value })}
                    className="admin-input w-full py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    placeholder="e.g. 9451100221"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="admin-input w-full py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Age</label>
                  <input
                    type="number"
                    placeholder="e.g. 45"
                    value={formData.age}
                    onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                    className="admin-input w-full py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Gender</label>
                  <select
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                    className="admin-input w-full py-2 text-xs"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Triage Priority *</label>
                  <select
                    value={formData.triage_priority}
                    onChange={(e) => setFormData({ ...formData, triage_priority: e.target.value })}
                    className="admin-input w-full py-2 text-xs font-bold text-rose-700"
                  >
                    <option value="Critical">Critical (Red)</option>
                    <option value="Severe">Severe (Yellow)</option>
                    <option value="Stable">Stable (Green)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Symptoms / Chief Complaint *</label>
                <textarea
                  rows="2"
                  required
                  placeholder="e.g. Severe Chest Discomfort, Diaphoresis & BP 180/110"
                  value={formData.symptoms}
                  onChange={(e) => setFormData({ ...formData, symptoms: e.target.value })}
                  className="admin-input w-full py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Initial Vitals (Pulse, BP, SpO2)</label>
                  <input
                    type="text"
                    placeholder="Pulse 110, BP 180/110, SpO2 93%"
                    value={formData.vitals}
                    onChange={(e) => setFormData({ ...formData, vitals: e.target.value })}
                    className="admin-input w-full py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Attending Doctor</label>
                  <select
                    value={formData.attending_doctor}
                    onChange={(e) => setFormData({ ...formData, attending_doctor: e.target.value })}
                    className="admin-input w-full py-2 text-xs"
                  >
                    <option value="Dr. Raj Kumar">Dr. Raj Kumar (Emergency MO)</option>
                    <option value="Dr. Amit Sharma">Dr. Amit Sharma (General Physician)</option>
                    <option value="Dr. Priya Gupta">Dr. Priya Gupta (Pediatrics)</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end space-x-2">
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
                  className="bg-rose-600 hover:bg-rose-700 text-white font-semibold py-2 px-4 rounded-lg text-xs disabled:opacity-50 shadow-2xs"
                >
                  {submitting ? 'Registering...' : 'Register Emergency Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
