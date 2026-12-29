import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  AlertTriangle, AlertCircle, Plus, RefreshCw, Activity, HeartPulse, 
  UserCheck, CheckCircle2, Phone, ArrowRight, BedDouble, ShieldAlert,
  Send, Stethoscope, Search
} from 'lucide-react';
import api from '../services/api';

export default function EpdPage() {
  const navigate = useNavigate();
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedTriageFilter, setSelectedTriageFilter] = useState('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // MODAL 1: Emergency Patient Entry
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('Male');
  const [broughtBy, setBroughtBy] = useState('108 Ambulance');
  const [triagePriority, setTriagePriority] = useState('Severe');
  const [symptoms, setSymptoms] = useState('');
  const [attendingDoctor, setAttendingDoctor] = useState('Dr. Naseeb Ali');
  const [vitals, setVitals] = useState('BP 110/70, HR 88, SpO2 96%');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // MODAL 2: Triage & Disposition Update
  const [selectedCase, setSelectedCase] = useState(null);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [newStatus, setNewStatus] = useState('');
  const [newVitals, setNewVitals] = useState('');
  const [newPriority, setNewPriority] = useState('');
  const [statusNotes, setStatusNotes] = useState('');

  const fetchCases = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const res = await api.get('/epd');
      if (res.data?.data && Array.isArray(res.data.data)) {
        setCases(res.data.data);
      } else {
        setCases([]);
      }
    } catch (err) {
      console.warn('Failed to load EPD cases:', err.message);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchCases(true);
    const interval = setInterval(() => {
      fetchCases(false);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const activeCases = cases.filter(c => c.status !== 'Discharged');
  const codeRedCount = cases.filter(c => c.triage_priority === 'Critical' || c.triage_priority === 'Immediate').length;
  const severeOrangeCount = cases.filter(c => c.triage_priority === 'Severe' || c.triage_priority === 'High').length;
  const icuShiftedCount = cases.filter(c => c.status === 'Admitted to ICU' || c.status === 'Shifted to IPD').length;
  const stabilizedCount = cases.filter(c => c.status === 'Stabilized').length;

  const handleOpenRegisterModal = () => {
    setPatientName('');
    setPhone('');
    setAge('');
    setGender('Male');
    setBroughtBy('108 Ambulance');
    setTriagePriority('Severe');
    setSymptoms('');
    setAttendingDoctor('Dr. Naseeb Ali');
    setVitals('BP 110/70, HR 88, SpO2 96%');
    setNotes('');
    setShowRegisterModal(true);
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!patientName.trim()) return;

    setSubmitting(true);
    try {
      const fullSymptoms = `[Brought by: ${broughtBy}] - ${symptoms.trim()}`;
      await api.post('/epd', {
        patient_name: patientName.trim(),
        phone: phone.trim(),
        age: age ? parseInt(age, 10) : null,
        gender,
        triage_priority: triagePriority,
        symptoms: fullSymptoms,
        attending_doctor: attendingDoctor,
        vitals: vitals.trim(),
        notes: notes.trim()
      });

      setShowRegisterModal(false);
      fetchCases(false);
    } catch (err) {
      alert('Failed to register emergency case: ' + (err.response?.data?.message || err.message));
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenStatusModal = (c) => {
    setSelectedCase(c);
    setNewStatus(c.status);
    setNewVitals(c.vitals || '');
    setNewPriority(c.triage_priority || 'Severe');
    setStatusNotes(c.notes || '');
    setShowStatusModal(true);
  };

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCase) return;

    setSubmitting(true);
    try {
      await api.put(`/epd/${selectedCase.id}`, {
        status: newStatus,
        vitals: newVitals,
        triage_priority: newPriority,
        attending_doctor: selectedCase.attending_doctor,
        notes: statusNotes
      });
      setShowStatusModal(false);
      fetchCases(false);
    } catch (err) {
      alert('Failed to update emergency case: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleShiftToIpd = (c) => {
    // Navigate to IPD admissions page with pre-filled state
    navigate('/ipd');
  };

  // Filtered cases
  const filteredCases = cases.filter(c => {
    if (selectedTriageFilter !== 'all' && c.triage_priority !== selectedTriageFilter) return false;
    if (selectedStatusFilter !== 'all' && c.status !== selectedStatusFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const name = (c.patient_name || '').toLowerCase();
      const code = (c.case_code || '').toLowerCase();
      if (!name.includes(q) && !code.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-gray-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
              EPD (Emergency Patient Department / Casualty)
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span>
              24x7 Trauma Resuscitation Active
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Rapid casualty triage, acute trauma stabilization, emergency medical officer (EMO) handover, and 1-click IPD/ICU transfer.
          </p>
        </div>

        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button 
            type="button"
            onClick={handleOpenRegisterModal} 
            className="wp-button-primary text-xs flex items-center space-x-1.5 py-1.5 px-3 shadow-xs bg-rose-600 hover:bg-rose-700"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Fast Emergency Entry</span>
          </button>
          <button 
            type="button"
            onClick={() => fetchCases(true)} 
            className="btn-secondary text-xs flex items-center space-x-1 py-1.5 px-3"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh ER</span>
          </button>
        </div>
      </div>

      {/* 4 EPD Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="admin-card p-3 border-l-4 border-l-rose-600">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Active ER Casualty</p>
          <p className="text-2xl font-bold text-rose-700 mt-0.5">{activeCases.length}</p>
          <p className="text-[10px] text-gray-500 mt-0.5">Under ER Supervision</p>
        </div>

        <div className="admin-card p-3 border-l-4 border-l-red-600">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Code Red (Immediate)</p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <p className="text-2xl font-bold text-red-600">{codeRedCount}</p>
            {codeRedCount > 0 && <span className="w-2 h-2 rounded-full bg-red-600 animate-ping"></span>}
          </div>
          <p className="text-[10px] text-red-700 mt-0.5">Immediate resuscitation</p>
        </div>

        <div className="admin-card p-3 border-l-4 border-l-amber-500">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Severe / Code Orange</p>
          <p className="text-2xl font-bold text-amber-600 mt-0.5">{severeOrangeCount}</p>
          <p className="text-[10px] text-amber-700 mt-0.5">Attend within 10 minutes</p>
        </div>

        <div className="admin-card p-3 border-l-4 border-l-emerald-600">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Stabilized Patients</p>
          <p className="text-2xl font-bold text-emerald-600 mt-0.5">{stabilizedCount}</p>
          <p className="text-[10px] text-emerald-700 mt-0.5">Safe & Vitals Normal</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="admin-card p-3 bg-white border border-gray-200 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center space-x-1.5">
            <label className="font-semibold text-gray-700">Triage Priority:</label>
            <select
              value={selectedTriageFilter}
              onChange={(e) => setSelectedTriageFilter(e.target.value)}
              className="border border-gray-300 rounded px-2 py-1 bg-white font-medium text-xs"
            >
              <option value="all">All Priorities</option>
              <option value="Critical">Code Red (Critical / Immediate)</option>
              <option value="Severe">Code Orange (Severe)</option>
              <option value="Moderate">Code Yellow (Moderate)</option>
              <option value="Mild">Code Green (Mild)</option>
            </select>
          </div>

          <div className="flex items-center space-x-1.5 pl-2 border-l border-gray-200">
            <label className="font-semibold text-gray-700">Status:</label>
            <select
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value)}
              className="border border-gray-300 rounded px-2 py-1 bg-white font-medium text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="Under Treatment">Under Treatment in Casualty</option>
              <option value="Admitted to ICU">Admitted to ICU / IPD</option>
              <option value="Stabilized">Stabilized</option>
              <option value="Shifted to OT">Shifted to OT</option>
              <option value="Discharged">Discharged</option>
            </select>
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search emergency case or patient..."
            className="pl-8 pr-3 py-1 text-xs border border-gray-300 rounded-md w-48 sm:w-60 bg-white"
          />
        </div>
      </div>

      {/* Live Emergency Log Table */}
      <div className="admin-card p-0 overflow-hidden border border-gray-200 bg-white shadow-2xs">
        <div className="p-3 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
          <h3 className="font-bold text-xs text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-rose-600" />
            Live Casualty Triage Register
          </h3>
          <span className="text-xs text-gray-500 font-medium">
            24x7 Emergency Medical Officer: <strong className="text-gray-900">Dr. Raj Kumar (EMO)</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-xs text-gray-500 flex flex-col items-center justify-center space-y-2">
              <RefreshCw className="w-5 h-5 animate-spin text-rose-600" />
              <span>Loading live emergency records...</span>
            </div>
          ) : filteredCases.length === 0 ? (
            <div className="text-center py-10 text-xs text-gray-400 space-y-2">
              <AlertTriangle className="w-8 h-8 text-gray-300 mx-auto" />
              <p className="font-semibold text-gray-700 text-sm">No Active Emergency Cases in Casualty</p>
              <p className="text-gray-500 text-[11px]">All emergency cases stabilized or transferred.</p>
              <button
                type="button"
                onClick={handleOpenRegisterModal}
                className="mt-2 text-xs font-semibold text-rose-600 bg-rose-50 px-3 py-1.5 rounded-md border border-rose-200 hover:bg-rose-100 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Fast Emergency Registration
              </button>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-700 font-bold uppercase text-[11px] border-b border-gray-200">
                <tr>
                  <th className="py-2.5 px-3">Case Code</th>
                  <th className="py-2.5 px-3">Patient Details</th>
                  <th className="py-2.5 px-3">Triage Level</th>
                  <th className="py-2.5 px-3">Chief Symptoms / Trauma Details</th>
                  <th className="py-2.5 px-3">Vitals</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Casualty Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 text-gray-800">
                {filteredCases.map((c) => {
                  const isRed = c.triage_priority === 'Critical' || c.triage_priority === 'Immediate';
                  const isOrange = c.triage_priority === 'Severe' || c.triage_priority === 'High';

                  return (
                    <tr key={c.id} className="hover:bg-gray-50/75 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-rose-700">
                        {c.case_code}
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-gray-900">{c.patient_name}</p>
                        <p className="text-[11px] text-gray-500 font-mono">
                          {c.age ? `${c.age}y` : ''} {c.gender} • {c.phone || 'No phone'}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold border ${
                          isRed
                            ? 'bg-red-100 text-red-900 border-red-300 animate-pulse'
                            : isOrange
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                        }`}>
                          {isRed && <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-ping"></span>}
                          {c.triage_priority}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 max-w-[220px] truncate text-gray-800" title={c.symptoms}>
                        {c.symptoms || 'Acute casualty arrival'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-gray-700 font-semibold">
                        {c.vitals || 'Vitals pending'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-100 text-gray-800 border border-gray-200">
                          {c.status || 'Under Treatment'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenStatusModal(c)}
                          className="bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[11px] py-1 px-2.5 rounded shadow-2xs inline-flex items-center gap-1"
                        >
                          <Activity className="w-3 h-3" /> Update Triage
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShiftToIpd(c)}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-[11px] py-1 px-2 rounded shadow-2xs inline-flex items-center gap-1"
                          title="Shift patient to Inpatient Bed"
                        >
                          <BedDouble className="w-3 h-3" /> Shift to IPD
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* MODAL 1: Fast Emergency Patient Entry */}
      {showRegisterModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-lg w-full p-5 space-y-4 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between border-b pb-2.5">
              <div>
                <h3 className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  Fast Emergency Patient Registration
                </h3>
                <p className="text-[11px] text-gray-500">Rapid triage priority entry & EMO notification.</p>
              </div>
              <button 
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleRegisterSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-rose-50/40 p-2.5 rounded-lg border border-rose-100">
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Patient Full Name *</label>
                  <input
                    type="text"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="e.g. Mohd. Shakeel (or Unknown Male)"
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                    required
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Attendant / Contact Phone</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Age</label>
                  <input
                    type="number"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="e.g. 28"
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Gender</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              {/* Triage Priority & Brought By */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Triage Priority *</label>
                  <select
                    value={triagePriority}
                    onChange={(e) => setTriagePriority(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-bold"
                  >
                    <option value="Critical">🔴 Code Red (Immediate Resuscitation)</option>
                    <option value="Severe">🟠 Code Orange (Severe Trauma / Emergency)</option>
                    <option value="Moderate">🟡 Code Yellow (Urgent / Moderate)</option>
                    <option value="Mild">🟢 Code Green (Non-Urgent / Minor)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Brought By</label>
                  <select
                    value={broughtBy}
                    onChange={(e) => setBroughtBy(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                  >
                    <option value="108 Ambulance">108 Government Ambulance</option>
                    <option value="Family / Self">Family / Self Brought</option>
                    <option value="Police Vehicle">Police Vehicle</option>
                    <option value="Private Ambulance">Private Ambulance</option>
                  </select>
                </div>
              </div>

              {/* Attending Doctor */}
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Attending Emergency Medical Officer</label>
                <input
                  type="text"
                  value={attendingDoctor}
                  onChange={(e) => setAttendingDoctor(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                />
              </div>

              {/* Chief Symptoms / Trauma */}
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Presenting Complaint / Symptoms *</label>
                <textarea
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  placeholder="e.g. RTA road traffic injury with head trauma, acute chest pain radiating to left arm, severe respiratory distress..."
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full h-16 font-medium"
                  required
                />
              </div>

              {/* Initial Vitals */}
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Emergency Vitals (BP, HR, SpO2, GCS)</label>
                <input
                  type="text"
                  value={vitals}
                  onChange={(e) => setVitals(e.target.value)}
                  placeholder="e.g. BP 90/60, HR 110, SpO2 91%, GCS 13"
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-mono font-semibold"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="wp-button-primary text-xs flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700"
                >
                  {submitting ? 'Registering...' : 'Register Emergency Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Triage & Disposition Update */}
      {showStatusModal && selectedCase && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-rose-600" />
                Update Casualty Status: {selectedCase.patient_name}
              </h3>
              <button 
                type="button"
                onClick={() => setShowStatusModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleStatusSubmit} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Casualty Disposition Status *</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-bold"
                >
                  <option value="Under Treatment">Under Treatment in Casualty</option>
                  <option value="Stabilized">Stabilized</option>
                  <option value="Admitted to ICU">Admitted to ICU / IPD</option>
                  <option value="Shifted to OT">Shifted to OT (Emergency Surgery)</option>
                  <option value="Referred">Referred to Higher Center (Lucknow)</option>
                  <option value="Discharged">Discharged from Casualty</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Triage Priority</label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                >
                  <option value="Critical">Code Red (Critical / Immediate)</option>
                  <option value="Severe">Code Orange (Severe)</option>
                  <option value="Moderate">Code Yellow (Moderate)</option>
                  <option value="Mild">Code Green (Mild)</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Updated Vitals</label>
                <input
                  type="text"
                  value={newVitals}
                  onChange={(e) => setNewVitals(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-mono"
                  placeholder="e.g. BP 120/80, HR 78, SpO2 99%"
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Doctor's Clinical Remarks / Stabilization Summary</label>
                <textarea
                  value={statusNotes}
                  onChange={(e) => setStatusNotes(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full h-18"
                  placeholder="Doctor notes, interventions given, oxygen therapy, IV fluids..."
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowStatusModal(false)}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="wp-button-primary text-xs flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700"
                >
                  {submitting ? 'Updating...' : 'Update Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
