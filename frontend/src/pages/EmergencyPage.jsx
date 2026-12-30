import React, { useState, useEffect } from 'react';
import { AlertCircle, Plus, RefreshCw, Activity, HeartPulse, UserCheck, CheckCircle2 } from 'lucide-react';
import api from '../services/api';

export default function EmergencyPage() {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [selectedCase, setSelectedCase] = useState(null);
  const [showStatusModal, setShowStatusModal] = useState(false);

  // Form states
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('Male');
  const [triagePriority, setTriagePriority] = useState('Severe');
  const [symptoms, setSymptoms] = useState('');
  const [attendingDoctor, setAttendingDoctor] = useState('Dr. Naseeb Ali');
  const [vitals, setVitals] = useState('BP 120/80, HR 80, SpO2 98%');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Status update states
  const [newStatus, setNewStatus] = useState('');
  const [newVitals, setNewVitals] = useState('');
  const [newPriority, setNewPriority] = useState('');

  const fetchCases = async () => {
    setLoading(true);
    try {
      const res = await api.get('/emergency');
      if (res.data?.data) {
        setCases(res.data.data);
      }
    } catch (err) {
      console.warn('Failed to load emergency cases:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCases();
  }, []);

  const activeCases = cases.filter(c => c.status !== 'Discharged');
  const severeCount = cases.filter(c => c.triage_priority === 'Severe' || c.triage_priority === 'Critical').length;
  const icuAdmittedCount = cases.filter(c => c.status === 'Admitted to ICU').length;
  const stabilizedCount = cases.filter(c => c.status === 'Stabilized').length;

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!patientName.trim()) return;

    setSubmitting(true);
    try {
      await api.post('/emergency', {
        patient_name: patientName.trim(),
        phone: phone.trim(),
        age: age ? parseInt(age, 10) : null,
        gender,
        triage_priority: triagePriority,
        symptoms: symptoms.trim(),
        attending_doctor: attendingDoctor,
        vitals: vitals.trim(),
        notes: notes.trim()
      });
      setShowRegisterModal(false);
      // Reset form
      setPatientName('');
      setPhone('');
      setAge('');
      setSymptoms('');
      setNotes('');
      fetchCases();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to register emergency case');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenStatusModal = (c) => {
    setSelectedCase(c);
    setNewStatus(c.status);
    setNewVitals(c.vitals || '');
    setNewPriority(c.triage_priority || 'Severe');
    setShowStatusModal(true);
  };

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCase) return;

    setSubmitting(true);
    try {
      await api.put(`/emergency/${selectedCase.id}`, {
        status: newStatus,
        vitals: newVitals,
        triage_priority: newPriority,
        attending_doctor: selectedCase.attending_doctor,
        notes: selectedCase.notes
      });
      setShowStatusModal(false);
      fetchCases();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update emergency case');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-700" />
            <span>Emergency Cases</span>
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Casualty triage, stabilization vitals, and doctor assignment.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button onClick={fetchCases} className="btn-secondary text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button onClick={() => setShowRegisterModal(true)} className="btn-danger text-xs">
            <Plus className="w-4 h-4" /> Register Case
          </button>
        </div>
      </div>

      {/* Unified Stat Strip */}
      <div className="stat-strip grid grid-cols-2 md:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Active Cases</p>
          <p className="text-2xl font-bold text-rose-700 mt-1">{activeCases.length}</p>
          <p className="text-xs text-slate-600 mt-1">Under Supervision</p>
        </div>

        <div className="p-4">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">High / Severe</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">{severeCount}</p>
          <p className="text-xs text-slate-600 mt-1">Priority Triage</p>
        </div>

        <div className="p-4">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Shifted to ICU</p>
          <p className="text-2xl font-bold text-[#0f4c81] mt-1">{icuAdmittedCount}</p>
          <p className="text-xs text-slate-600 mt-1">Critical Care</p>
        </div>

        <div className="p-4">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Stabilized</p>
          <p className="text-2xl font-bold text-[#0f766e] mt-1">{stabilizedCount}</p>
          <p className="text-xs text-slate-600 mt-1">Safe &amp; Responding</p>
        </div>
      </div>

      {/* Emergency Cases Table */}
      <div className="admin-card overflow-hidden p-0">
        <div className="p-3 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
          <h3 className="font-bold text-xs text-gray-700 uppercase tracking-wider">
            Live Emergency Patients Log
          </h3>
          <span className="text-xs text-gray-500">
            Attending ER Physician: <strong className="text-gray-900">Dr. Naseeb Ali / 24x7 Duty EMO</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-100/75 text-gray-700 border-b border-gray-200 font-bold uppercase text-[11px]">
              <tr>
                <th className="py-2.5 px-3">Case Code</th>
                <th className="py-2.5 px-3">Patient Name</th>
                <th className="py-2.5 px-3">Age/Gender</th>
                <th className="py-2.5 px-3">Priority</th>
                <th className="py-2.5 px-3">Symptoms / Chief Complaint</th>
                <th className="py-2.5 px-3">Vitals</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Arrived At</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 text-gray-800">
              {cases.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-gray-500 italic">
                    No active emergency records in database.
                  </td>
                </tr>
              ) : (
                cases.map((c) => {
                  const isSevere = c.triage_priority === 'Severe' || c.triage_priority === 'Critical';
                  return (
                    <tr key={c.id} className="hover:bg-gray-50/75 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-red-700">{c.case_code}</td>
                      <td className="py-2.5 px-3 font-semibold text-gray-900">
                        {c.patient_name}
                        {c.phone && <div className="text-[10px] text-gray-400 font-normal">{c.phone}</div>}
                      </td>
                      <td className="py-2.5 px-3 text-gray-600">{c.age ? `${c.age} yrs` : '-'} ({c.gender})</td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          isSevere ? 'bg-red-100 text-red-800 border border-red-200' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {c.triage_priority}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 max-w-[200px] truncate" title={c.symptoms}>
                        {c.symptoms || 'Emergency admission'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-gray-700">{c.vitals || '-'}</td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          c.status === 'Under Treatment' ? 'bg-amber-100 text-amber-800' :
                          c.status === 'Admitted to ICU' ? 'bg-blue-100 text-blue-800' :
                          c.status === 'Stabilized' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                        }`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-gray-500 text-[11px]">
                        {new Date(c.arrived_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button 
                          onClick={() => handleOpenStatusModal(c)}
                          className="px-2.5 py-1 rounded text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-300 transition-colors"
                        >
                          Update Status
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Register Emergency Case Modal */}
      {showRegisterModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg p-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="font-bold text-base text-gray-900 flex items-center gap-1.5 text-red-700">
                <AlertCircle className="w-5 h-5 text-red-600" />
                Register Emergency Inpatient
              </h3>
              <button onClick={() => setShowRegisterModal(false)} className="text-gray-400 hover:text-gray-600 font-bold text-lg">&times;</button>
            </div>

            <form onSubmit={handleRegisterSubmit} className="space-y-3 mt-4 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Patient Full Name *</label>
                  <input 
                    type="text" 
                    required 
                    placeholder="e.g. Mohd. Arif"
                    value={patientName} 
                    onChange={e => setPatientName(e.target.value)}
                    className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-red-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Contact Phone</label>
                  <input 
                    type="text" 
                    placeholder="e.g. +91 98123 45678"
                    value={phone} 
                    onChange={e => setPhone(e.target.value)}
                    className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-red-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Age</label>
                  <input 
                    type="number" 
                    placeholder="e.g. 45"
                    value={age} 
                    onChange={e => setAge(e.target.value)}
                    className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Gender</label>
                  <select 
                    value={gender} 
                    onChange={e => setGender(e.target.value)}
                    className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Triage Priority *</label>
                  <select 
                    value={triagePriority} 
                    onChange={e => setTriagePriority(e.target.value)}
                    className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs font-bold text-red-700 bg-white"
                  >
                    <option value="Critical">Critical (Immediate)</option>
                    <option value="Severe">Severe (Urgent)</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Mild">Mild</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Symptoms / Chief Complaint *</label>
                <textarea 
                  rows={2} 
                  required
                  placeholder="e.g. Acute breathlessness, chest discomfort, vomiting"
                  value={symptoms} 
                    onChange={e => setSymptoms(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs"
                ></textarea>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Attending Doctor</label>
                  <input 
                    type="text" 
                    value={attendingDoctor} 
                    onChange={e => setAttendingDoctor(e.target.value)}
                    className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Vitals (BP, HR, SpO2)</label>
                  <input 
                    type="text" 
                    value={vitals} 
                    onChange={e => setVitals(e.target.value)}
                    className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-gray-200">
                <button type="button" onClick={() => setShowRegisterModal(false)} className="px-3 py-1.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-100 font-medium">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded bg-red-600 text-white font-semibold hover:bg-red-700 disabled:opacity-50">
                  {submitting ? 'Registering...' : 'Register ER Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Status Modal */}
      {showStatusModal && selectedCase && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="font-bold text-base text-gray-900">
                Update Case: {selectedCase.case_code} ({selectedCase.patient_name})
              </h3>
              <button onClick={() => setShowStatusModal(false)} className="text-gray-400 hover:text-gray-600 font-bold text-lg">&times;</button>
            </div>

            <form onSubmit={handleStatusSubmit} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Clinical Status *</label>
                <select 
                  value={newStatus} 
                  onChange={e => setNewStatus(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white font-semibold"
                >
                  <option value="Under Treatment">Under Treatment</option>
                  <option value="Admitted to ICU">Admitted to ICU</option>
                  <option value="Stabilized">Stabilized</option>
                  <option value="Shifted to General Ward">Shifted to General Ward</option>
                  <option value="Discharged">Discharged</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Current Vitals</label>
                <input 
                  type="text" 
                  value={newVitals} 
                  onChange={e => setNewVitals(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Triage Priority</label>
                <select 
                  value={newPriority} 
                  onChange={e => setNewPriority(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="Critical">Critical</option>
                  <option value="Severe">Severe</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Mild">Mild</option>
                </select>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-gray-200">
                <button type="button" onClick={() => setShowStatusModal(false)} className="px-3 py-1.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-100 font-medium">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-50">
                  {submitting ? 'Saving...' : 'Update Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
