import React, { useState, useEffect } from 'react';
import { 
  BedDouble, Plus, RefreshCw, UserCheck, AlertCircle, CheckCircle2, 
  Activity, ArrowRightLeft, LogOut, HeartPulse, UserPlus, Users, 
  Search, ShieldCheck, Phone, IndianRupee
} from 'lucide-react';
import api from '../services/api';

export default function IpdPage() {
  const [wards, setWards] = useState([]);
  const [beds, setBeds] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedWardFilter, setSelectedWardFilter] = useState('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // MODAL 1: IPD Admission State
  const [showAdmitModal, setShowAdmitModal] = useState(false);
  const [admitMode, setAdmitMode] = useState('manual'); // 'manual' | 'registered'
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualAge, setManualAge] = useState('');
  const [manualGender, setManualGender] = useState('Male');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [selectedWardId, setSelectedWardId] = useState('');
  const [selectedBedId, setSelectedBedId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [provisionalDiagnosis, setProvisionalDiagnosis] = useState('');
  const [expectedDischargeDate, setExpectedDischargeDate] = useState('');
  const [advanceDeposit, setAdvanceDeposit] = useState(2000);
  const [notes, setNotes] = useState('');
  const [admitSubmitting, setAdmitSubmitting] = useState(false);

  // MODAL 2: Clinical Rounds & Vitals State
  const [selectedBedForVitals, setSelectedBedForVitals] = useState(null);
  const [vitalsBp, setVitalsBp] = useState('120/80');
  const [vitalsHr, setVitalsHr] = useState('76');
  const [vitalsSpo2, setVitalsSpo2] = useState('98');
  const [vitalsTemp, setVitalsTemp] = useState('98.4');
  const [roundsNotes, setRoundsNotes] = useState('');
  const [vitalsSubmitting, setVitalsSubmitting] = useState(false);

  // MODAL 3: Inpatient Discharge Settlement State
  const [selectedBedForDischarge, setSelectedBedForDischarge] = useState(null);
  const [dischargeCondition, setDischargeCondition] = useState('Recovered');
  const [dischargeSummary, setDischargeSummary] = useState('Patient recovered successfully and is fit for discharge.');
  const [dischargeSubmitting, setDischargeSubmitting] = useState(false);

  const fetchData = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const [wardsRes, bedsRes, patRes, docRes] = await Promise.all([
        api.get('/wards'),
        api.get('/beds'),
        api.get('/patients'),
        api.get('/doctors')
      ]);

      if (wardsRes.data?.data) setWards(wardsRes.data.data);
      if (bedsRes.data?.data) setBeds(bedsRes.data.data);

      const patList = Array.isArray(patRes.data?.data) 
        ? patRes.data.data 
        : (Array.isArray(patRes.data?.data?.patients) ? patRes.data.data.patients : []);
      setPatients(patList);

      const docList = Array.isArray(docRes.data?.data) ? docRes.data.data : [];
      setDoctors(docList);
      if (docList.length > 0 && !selectedDoctorId) {
        setSelectedDoctorId(docList[0].id);
      }
    } catch (err) {
      console.warn('Failed to load IPD data:', err.message);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(true);
    const interval = setInterval(() => {
      fetchData(false);
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  const totalBedsCount = beds.length || 22;
  const occupiedBeds = beds.filter(b => b.status === 'occupied');
  const occupiedBedsCount = occupiedBeds.length;
  const availableBedsCount = totalBedsCount - occupiedBedsCount;
  const occupancyRate = totalBedsCount > 0 ? Math.round((occupiedBedsCount / totalBedsCount) * 100) : 0;

  const handleOpenAdmitModal = (preselectedBed = null) => {
    setAdmitMode('manual');
    setManualName('');
    setManualPhone('');
    setManualAge('');
    setManualGender('Male');
    setSelectedPatientId(patients.length > 0 ? patients[0].id : '');
    
    if (preselectedBed) {
      setSelectedWardId(preselectedBed.ward_id);
      setSelectedBedId(preselectedBed.id);
    } else {
      const firstAvailableBed = beds.find(b => b.status === 'available');
      if (firstAvailableBed) {
        setSelectedWardId(firstAvailableBed.ward_id);
        setSelectedBedId(firstAvailableBed.id);
      } else {
        setSelectedWardId(wards.length > 0 ? wards[0].id : '');
        setSelectedBedId('');
      }
    }

    if (doctors.length > 0) setSelectedDoctorId(doctors[0].id);
    setProvisionalDiagnosis('');
    const expDate = new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0];
    setExpectedDischargeDate(expDate);
    setAdvanceDeposit(2000);
    setNotes('');
    setShowAdmitModal(true);
  };

  const handleWardChange = (wardId) => {
    setSelectedWardId(wardId);
    const availableInWard = beds.find(b => b.ward_id === wardId && b.status === 'available');
    setSelectedBedId(availableInWard ? availableInWard.id : '');
  };

  const handleAdmitSubmit = async (e) => {
    e.preventDefault();
    if (!selectedBedId) {
      alert('Kripya ek available Bed select karein.');
      return;
    }

    setAdmitSubmitting(true);
    try {
      let finalPatientId = selectedPatientId;
      let finalPatientName = manualName.trim();
      let finalPhone = manualPhone.trim();

      if (admitMode === 'manual') {
        if (!finalPatientName) {
          alert('Kripya Patient ka Naam likhein');
          setAdmitSubmitting(false);
          return;
        }
        try {
          const createdP = await api.post('/patients', {
            name: finalPatientName,
            phone: finalPhone || '',
            age: manualAge ? parseInt(manualAge, 10) : 35,
            gender: manualGender,
            source: 'ipd_admission'
          });
          if (createdP.data?.data?.patient?.id) {
            finalPatientId = createdP.data.data.patient.id;
          }
        } catch (pe) {
          finalPatientId = 'pat_' + Date.now();
        }
      } else {
        const found = patients.find(p => p.id === selectedPatientId);
        if (found) {
          finalPatientName = found.name;
          finalPhone = found.phone || '';
        }
      }

      const docObj = doctors.find(d => d.id === selectedDoctorId);
      const doctorName = docObj ? docObj.name : 'Dr. Amit Sharma';

      const admissionNotes = `IPD Admission | Diagnosis: ${provisionalDiagnosis || 'Clinical Observation'} | Consultant: ${doctorName} | Advance: ₹${advanceDeposit}`;

      // Allocate Bed in SQLite
      await api.post('/beds/allocate', {
        bed_id: selectedBedId,
        patient_id: finalPatientId,
        patient_name: finalPatientName,
        patient_phone: finalPhone,
        notes: admissionNotes,
        expected_discharge: expectedDischargeDate
      });

      // Record Advance IPD Deposit in Bills
      if (Number(advanceDeposit) > 0) {
        try {
          await api.post('/bills', {
            patient_name: finalPatientName,
            patient_phone: finalPhone,
            bill_type: 'IPD Admission Advance',
            items: [{ name: 'IPD Admission Advance Deposit', price: Number(advanceDeposit), qty: 1 }],
            total_amount: Number(advanceDeposit),
            paid_amount: Number(advanceDeposit),
            payment_mode: 'Cash'
          });
        } catch (bErr) {}
      }

      setShowAdmitModal(false);
      fetchData(false);
    } catch (err) {
      alert('Error admitting patient: ' + (err.response?.data?.message || err.message));
    } finally {
      setAdmitSubmitting(false);
    }
  };

  const handleOpenVitalsModal = (bed) => {
    setSelectedBedForVitals(bed);
    setVitalsBp('120/80');
    setVitalsHr('76');
    setVitalsSpo2('98');
    setVitalsTemp('98.4');
    setRoundsNotes(bed.notes || '');
  };

  const handleSaveVitals = async (e) => {
    e.preventDefault();
    if (!selectedBedForVitals) return;

    setVitalsSubmitting(true);
    try {
      const vitalsStr = `Vitals [BP ${vitalsBp}, HR ${vitalsHr} bpm, SpO2 ${vitalsSpo2}%, Temp ${vitalsTemp}°F] - Notes: ${roundsNotes}`;
      // Update bed notes with current vitals
      await api.post('/beds/allocate', {
        bed_id: selectedBedForVitals.id,
        patient_id: selectedBedForVitals.patient_id,
        patient_name: selectedBedForVitals.patient_name,
        patient_phone: selectedBedForVitals.patient_phone,
        notes: vitalsStr,
        expected_discharge: selectedBedForVitals.expected_discharge
      });

      setSelectedBedForVitals(null);
      fetchData(false);
    } catch (err) {
      alert('Failed to update vitals: ' + err.message);
    } finally {
      setVitalsSubmitting(false);
    }
  };

  const handleOpenDischargeModal = (bed) => {
    setSelectedBedForDischarge(bed);
    setDischargeCondition('Recovered');
    setDischargeSummary(`Patient ${bed.patient_name} responded well to inpatient clinical treatment and is discharged in stable condition.`);
  };

  const handleConfirmDischarge = async (e) => {
    e.preventDefault();
    if (!selectedBedForDischarge) return;

    setDischargeSubmitting(true);
    try {
      // 1. Discharge bed in SQLite
      await api.post(`/beds/${selectedBedForDischarge.id}/discharge`);

      // 2. Automatically generate final discharge invoice
      try {
        await api.post('/bills', {
          patient_name: selectedBedForDischarge.patient_name,
          patient_phone: selectedBedForDischarge.patient_phone || '',
          bill_type: 'IPD Discharge Settlement',
          items: [
            { name: `Room & Nursing Care (${selectedBedForDischarge.bed_number})`, price: 1500, qty: 1 },
            { name: 'Doctor Consultation & Clinical Supervision', price: 800, qty: 1 }
          ],
          total_amount: 2300,
          paid_amount: 2300,
          payment_mode: 'Cash'
        });
      } catch (bErr) {}

      setSelectedBedForDischarge(null);
      fetchData(false);
    } catch (err) {
      alert('Failed to discharge patient: ' + err.message);
    } finally {
      setDischargeSubmitting(false);
    }
  };

  // Filtered beds
  const filteredBeds = beds.filter(b => {
    if (selectedWardFilter !== 'all' && b.ward_id !== selectedWardFilter) return false;
    if (selectedStatusFilter !== 'all' && b.status !== selectedStatusFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const num = (b.bed_number || '').toLowerCase();
      const pName = (b.patient_name || '').toLowerCase();
      if (!num.includes(q) && !pName.includes(q)) return false;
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
              <BedDouble className="w-5 h-5 text-indigo-600" />
              IPD (Inpatient Department)
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></span>
              22-Bed Ward Capacity
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Inpatient admissions, ward bed allocations, daily clinical rounds, vitals tracking, and discharge settlements.
          </p>
        </div>

        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button 
            type="button"
            onClick={() => handleOpenAdmitModal()} 
            className="wp-button-primary text-xs flex items-center space-x-1.5 py-1.5 px-3 shadow-xs bg-indigo-600 hover:bg-indigo-700"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Admit Inpatient (IPD)</span>
          </button>
          <button 
            type="button"
            onClick={() => fetchData(true)} 
            className="btn-secondary text-xs flex items-center space-x-1 py-1.5 px-3"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Beds</span>
          </button>
        </div>
      </div>

      {/* 4 IPD Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="admin-card p-3 border-l-4 border-l-indigo-600">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Admitted Inpatients</p>
          <p className="text-2xl font-bold text-indigo-700 mt-0.5">{occupiedBedsCount}</p>
          <p className="text-[10px] text-gray-500 mt-0.5">Under 24x7 Inpatient Care</p>
        </div>

        <div className="admin-card p-3 border-l-4 border-l-emerald-500">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Available Beds</p>
          <p className="text-2xl font-bold text-emerald-600 mt-0.5">{availableBedsCount}</p>
          <p className="text-[10px] text-emerald-700 mt-0.5">Ready for immediate admission</p>
        </div>

        <div className="admin-card p-3 border-l-4 border-l-amber-500">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Bed Occupancy Rate</p>
          <div className="flex items-baseline gap-1 mt-0.5">
            <p className="text-2xl font-bold text-amber-600">{occupancyRate}%</p>
            <span className="text-[10px] text-gray-500">({occupiedBedsCount}/{totalBedsCount})</span>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-1 mt-1 overflow-hidden">
            <div className="bg-amber-500 h-1 rounded-full" style={{ width: `${occupancyRate}%` }}></div>
          </div>
        </div>

        <div className="admin-card p-3 border-l-4 border-l-blue-600">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Wards Active</p>
          <p className="text-2xl font-bold text-gray-900 mt-0.5">{wards.length || 4}</p>
          <p className="text-[10px] text-blue-700 mt-0.5">General, Female, ICU & Private</p>
        </div>
      </div>

      {/* Filter and View Bar */}
      <div className="admin-card p-3 bg-white border border-gray-200 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center space-x-1.5">
            <label className="font-semibold text-gray-700">Filter Ward:</label>
            <select
              value={selectedWardFilter}
              onChange={(e) => setSelectedWardFilter(e.target.value)}
              className="border border-gray-300 rounded px-2 py-1 bg-white font-medium text-xs"
            >
              <option value="all">All Wards (22 Beds)</option>
              {wards.map(w => (
                <option key={w.id} value={w.id}>{w.name} ({w.total_beds} beds)</option>
              ))}
            </select>
          </div>

          <div className="flex items-center space-x-1.5 pl-2 border-l border-gray-200">
            <label className="font-semibold text-gray-700">Status:</label>
            <select
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value)}
              className="border border-gray-300 rounded px-2 py-1 bg-white font-medium text-xs"
            >
              <option value="all">All Beds</option>
              <option value="available">Vacant (Available)</option>
              <option value="occupied">Occupied (Admitted)</option>
            </select>
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search bed no or patient..."
            className="pl-8 pr-3 py-1 text-xs border border-gray-300 rounded-md w-48 sm:w-60 bg-white"
          />
        </div>
      </div>

      {/* Visual Ward & Bed Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-xs text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
            <BedDouble className="w-4 h-4 text-indigo-600" />
            Interactive Ward Bed Layout ({filteredBeds.length} Beds)
          </h3>
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1 text-[11px] text-emerald-700 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Vacant
            </span>
            <span className="flex items-center gap-1 text-[11px] text-amber-800 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Occupied
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {filteredBeds.map(bed => {
            const isOccupied = bed.status === 'occupied';
            const ward = wards.find(w => w.id === bed.ward_id);

            return (
              <div
                key={bed.id}
                className={`p-3 rounded-xl border transition-all ${
                  isOccupied
                    ? 'bg-amber-50/60 border-amber-200 shadow-2xs'
                    : 'bg-emerald-50/50 border-emerald-200 hover:shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-gray-900">{bed.bed_number}</span>
                  <span className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded uppercase ${
                    isOccupied ? 'bg-amber-200 text-amber-900' : 'bg-emerald-200 text-emerald-900'
                  }`}>
                    {isOccupied ? 'Admitted' : 'Vacant'}
                  </span>
                </div>

                <p className="text-[10px] text-gray-500 mt-1 truncate">{ward?.name || 'General Ward'}</p>

                {isOccupied ? (
                  <div className="mt-2 pt-2 border-t border-amber-200/60 space-y-1">
                    <p className="font-bold text-xs text-gray-900 truncate" title={bed.patient_name}>
                      {bed.patient_name}
                    </p>
                    {bed.patient_phone && (
                      <p className="text-[10px] text-gray-500 font-mono flex items-center gap-0.5">
                        <Phone className="w-2.5 h-2.5" /> {bed.patient_phone}
                      </p>
                    )}
                    <div className="flex items-center gap-1 pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenVitalsModal(bed)}
                        className="text-[10px] bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-2 py-0.5 rounded shadow-2xs"
                      >
                        Vitals
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenDischargeModal(bed)}
                        className="text-[10px] bg-rose-600 hover:bg-rose-700 text-white font-semibold px-2 py-0.5 rounded shadow-2xs"
                      >
                        Discharge
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 pt-2 border-t border-emerald-200/60">
                    <button
                      type="button"
                      onClick={() => handleOpenAdmitModal(bed)}
                      className="w-full text-center text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-1 rounded shadow-2xs flex items-center justify-center gap-1"
                    >
                      <Plus className="w-2.5 h-2.5" /> Admit Here
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Admitted Inpatients Roster Table */}
      <div className="admin-card p-0 overflow-hidden border border-gray-200 bg-white shadow-2xs mt-4">
        <div className="p-3 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
          <h3 className="font-bold text-xs text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-indigo-600" />
            Admitted Inpatients Clinical Roster ({occupiedBeds.length} Patients)
          </h3>
          <span className="text-xs text-gray-500 font-medium">
            24x7 Doctor Rounds & Nursing Care
          </span>
        </div>

        <div className="overflow-x-auto">
          {occupiedBeds.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-400 space-y-1">
              <BedDouble className="w-8 h-8 text-gray-300 mx-auto" />
              <p className="font-semibold text-gray-700 text-sm">No Patients Currently Admitted in IPD</p>
              <p className="text-gray-500 text-[11px]">All 22 hospital beds are currently vacant and available.</p>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-700 font-bold uppercase text-[11px] border-b border-gray-200">
                <tr>
                  <th className="py-2.5 px-3">Bed No</th>
                  <th className="py-2.5 px-3">Patient Details</th>
                  <th className="py-2.5 px-3">Ward</th>
                  <th className="py-2.5 px-3">Admission Notes / Vitals</th>
                  <th className="py-2.5 px-3">Admitted Since</th>
                  <th className="py-2.5 px-3 text-right">Inpatient Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 text-gray-800">
                {occupiedBeds.map(b => {
                  const ward = wards.find(w => w.id === b.ward_id);
                  return (
                    <tr key={b.id} className="hover:bg-gray-50/75 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">
                        {b.bed_number}
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-gray-900">{b.patient_name}</p>
                        <p className="text-[11px] text-gray-500 font-mono">{b.patient_phone || 'No contact'}</p>
                      </td>
                      <td className="py-2.5 px-3 text-gray-700 font-medium">
                        {ward?.name || 'General Ward'}
                      </td>
                      <td className="py-2.5 px-3 max-w-[260px] truncate text-gray-700" title={b.notes}>
                        {b.notes || 'Under clinical monitoring'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-gray-500">
                        {b.allocated_at ? b.allocated_at.substring(0, 10) : 'Today'}
                      </td>
                      <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenVitalsModal(b)}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-[11px] py-1 px-2.5 rounded shadow-2xs inline-flex items-center gap-1"
                        >
                          <HeartPulse className="w-3 h-3" /> Vitals & Rounds
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenDischargeModal(b)}
                          className="bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[11px] py-1 px-2.5 rounded shadow-2xs inline-flex items-center gap-1"
                        >
                          <LogOut className="w-3 h-3" /> Discharge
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

      {/* MODAL 1: Inpatient Admission */}
      {showAdmitModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-lg w-full p-5 space-y-4 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between border-b pb-2.5">
              <div>
                <h3 className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
                  <BedDouble className="w-4 h-4 text-indigo-600" />
                  Inpatient (IPD) Admission & Bed Allocation
                </h3>
                <p className="text-[11px] text-gray-500">Allocate patient to ward bed & assign primary consultant.</p>
              </div>
              <button 
                type="button"
                onClick={() => setShowAdmitModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                &times;
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="flex border border-gray-200 rounded-lg p-0.5 bg-gray-100 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setAdmitMode('manual')}
                className={`flex-1 py-1.5 px-3 rounded-md transition-colors flex items-center justify-center gap-1.5 ${
                  admitMode === 'manual'
                    ? 'bg-white text-indigo-600 shadow-2xs font-bold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" /> Direct Inpatient Entry
              </button>
              <button
                type="button"
                onClick={() => setAdmitMode('registered')}
                className={`flex-1 py-1.5 px-3 rounded-md transition-colors flex items-center justify-center gap-1.5 ${
                  admitMode === 'registered'
                    ? 'bg-white text-indigo-600 shadow-2xs font-bold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Select Registered Patient
              </button>
            </div>

            <form onSubmit={handleAdmitSubmit} className="space-y-3 text-xs">
              {admitMode === 'manual' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-indigo-50/40 p-2.5 rounded-lg border border-indigo-100">
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Patient Full Name *</label>
                    <input
                      type="text"
                      value={manualName}
                      onChange={(e) => setManualName(e.target.value)}
                      placeholder="e.g. Anand Kumar"
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                      required
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Attendant / Mobile Number</label>
                    <input
                      type="tel"
                      value={manualPhone}
                      onChange={(e) => setManualPhone(e.target.value)}
                      placeholder="e.g. 9876543210"
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Age</label>
                    <input
                      type="number"
                      value={manualAge}
                      onChange={(e) => setManualAge(e.target.value)}
                      placeholder="e.g. 42"
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Gender</label>
                    <select
                      value={manualGender}
                      onChange={(e) => setManualGender(e.target.value)}
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Select Patient *</label>
                  <select
                    value={selectedPatientId}
                    onChange={(e) => setSelectedPatientId(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                    required
                  >
                    <option value="">-- Choose Patient --</option>
                    {patients.map(p => (
                      <option key={p.id} value={p.id}>{p.name} ({p.phone || 'No phone'})</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Ward and Bed Selection */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Ward Selection *</label>
                  <select
                    value={selectedWardId}
                    onChange={(e) => handleWardChange(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                    required
                  >
                    {wards.map(w => (
                      <option key={w.id} value={w.id}>
                        {w.name} (Rent: ₹{w.charge_per_day}/day)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Available Bed *</label>
                  <select
                    value={selectedBedId}
                    onChange={(e) => setSelectedBedId(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-bold font-mono"
                    required
                  >
                    <option value="">-- Select Vacant Bed --</option>
                    {beds
                      .filter(b => b.status === 'available' && (!selectedWardId || b.ward_id === selectedWardId))
                      .map(b => (
                        <option key={b.id} value={b.id}>{b.bed_number}</option>
                      ))}
                  </select>
                </div>
              </div>

              {/* Primary Consultant Doctor */}
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Consultant Physician In-Charge *</label>
                <select
                  value={selectedDoctorId}
                  onChange={(e) => setSelectedDoctorId(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                >
                  {doctors.map(d => (
                    <option key={d.id} value={d.id}>{d.name} ({d.specialization || 'General'})</option>
                  ))}
                </select>
              </div>

              {/* Provisional Diagnosis */}
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Provisional Diagnosis / Reason for Admission</label>
                <input
                  type="text"
                  value={provisionalDiagnosis}
                  onChange={(e) => setProvisionalDiagnosis(e.target.value)}
                  placeholder="e.g. Severe Dengue, Acute Gastroenteritis, Post-Op Monitoring"
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                  required
                />
              </div>

              {/* Advance Deposit & Expected Stay */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Initial Advance Deposit (₹)</label>
                  <input
                    type="number"
                    value={advanceDeposit}
                    onChange={(e) => setAdvanceDeposit(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Expected Discharge Date</label>
                  <input
                    type="date"
                    value={expectedDischargeDate}
                    onChange={(e) => setExpectedDischargeDate(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowAdmitModal(false)}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={admitSubmitting}
                  className="wp-button-primary text-xs flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700"
                >
                  {admitSubmitting ? 'Allocating...' : 'Confirm IPD Admission'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Clinical Rounds & Vitals Logging */}
      {selectedBedForVitals && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
                <HeartPulse className="w-4 h-4 text-indigo-600" />
                Clinical Rounds & Vitals: {selectedBedForVitals.patient_name}
              </h3>
              <button 
                type="button"
                onClick={() => setSelectedBedForVitals(null)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveVitals} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Blood Pressure (BP)</label>
                  <input
                    type="text"
                    value={vitalsBp}
                    onChange={(e) => setVitalsBp(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-mono font-bold"
                    placeholder="120/80"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Pulse Rate (bpm)</label>
                  <input
                    type="number"
                    value={vitalsHr}
                    onChange={(e) => setVitalsHr(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-mono"
                    placeholder="76"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">SpO2 Oxygen (%)</label>
                  <input
                    type="number"
                    value={vitalsSpo2}
                    onChange={(e) => setVitalsSpo2(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-mono"
                    placeholder="98"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Body Temperature (°F)</label>
                  <input
                    type="text"
                    value={vitalsTemp}
                    onChange={(e) => setVitalsTemp(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-mono"
                    placeholder="98.4"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Doctor's Clinical Notes / Nursing Orders</label>
                <textarea
                  value={roundsNotes}
                  onChange={(e) => setRoundsNotes(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full h-20"
                  placeholder="Record treatment progress, IV fluids, medication adjustments..."
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setSelectedBedForVitals(null)}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={vitalsSubmitting}
                  className="wp-button-primary text-xs flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700"
                >
                  {vitalsSubmitting ? 'Saving...' : 'Save Vitals & Notes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Inpatient Discharge Settlement */}
      {selectedBedForDischarge && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
                <LogOut className="w-4 h-4 text-rose-600" />
                Discharge Settlement: {selectedBedForDischarge.patient_name}
              </h3>
              <button 
                type="button"
                onClick={() => setSelectedBedForDischarge(null)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleConfirmDischarge} className="space-y-3 text-xs">
              <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-200 space-y-1">
                <p className="font-bold text-amber-900">Bed: {selectedBedForDischarge.bed_number}</p>
                <p className="text-[11px] text-amber-800">
                  Discharge hone par ye bed turant vacant hokar next patient admission ke liye available ho jayega.
                </p>
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Condition at Discharge *</label>
                <select
                  value={dischargeCondition}
                  onChange={(e) => setDischargeCondition(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                >
                  <option value="Recovered">Recovered / Clinically Fit</option>
                  <option value="Improved">Improved (Home Care Advised)</option>
                  <option value="LAMA">LAMA (Left Against Medical Advice)</option>
                  <option value="Referred">Referred to Higher Medical Center (Lucknow)</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Discharge Summary & Home Advice</label>
                <textarea
                  value={dischargeSummary}
                  onChange={(e) => setDischargeSummary(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full h-20"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setSelectedBedForDischarge(null)}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={dischargeSubmitting}
                  className="wp-button-primary text-xs flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700"
                >
                  {dischargeSubmitting ? 'Processing...' : 'Confirm Discharge & Free Bed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
