import React, { useState, useEffect } from 'react';
import { 
  BedDouble, Plus, RefreshCw, UserCheck, AlertCircle, CheckCircle2, 
  Activity, ArrowRightLeft, LogOut, HeartPulse, UserPlus, Users, 
  Search, ShieldCheck, Phone, IndianRupee, Trash2, Sliders, Settings, Edit3,
  FileText, Printer, Volume2, Send
} from 'lucide-react';
import api from '../services/api';
import { printDischargeSummaryPdf } from '../utils/pdfPrint';

export default function IpdPage() {
  const [wards, setWards] = useState([]);
  const [beds, setBeds] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedWardFilter, setSelectedWardFilter] = useState('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('all');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('all');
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
  const [dischargeFinalDiagnosis, setDischargeFinalDiagnosis] = useState('');
  const [dischargeSummary, setDischargeSummary] = useState('Patient recovered successfully and is fit for discharge.');
  const [dischargeMedicinesText, setDischargeMedicinesText] = useState('Tab Paracetamol 650mg TDS x 5 days\nTab Pantoprazole 40mg OD x 5 days');
  const [dischargeAdvice, setDischargeAdvice] = useState('Take rest, drink adequate fluids, attend scheduled follow-up visit.');
  const [dischargeFollowupDate, setDischargeFollowupDate] = useState('');
  const [dischargeSendWhatsApp, setDischargeSendWhatsApp] = useState(true);
  const [dischargeIncludeVoice, setDischargeIncludeVoice] = useState(false);
  const [dischargeSubmitting, setDischargeSubmitting] = useState(false);
  const [ipdDischarges, setIpdDischarges] = useState([]);
  const [recentDischargeCreated, setRecentDischargeCreated] = useState(null);

  // MODAL 4: Ward & Bed Capacity Management State
  const [showWardModal, setShowWardModal] = useState(false);
  const [wardTab, setWardTab] = useState('list'); // 'list' | 'add_ward' | 'add_bed'
  const [newWardName, setNewWardName] = useState('');
  const [newWardType, setNewWardType] = useState('General');
  const [newWardFloor, setNewWardFloor] = useState(1);
  const [newWardRate, setNewWardRate] = useState(800);
  const [newWardInitialBeds, setNewWardInitialBeds] = useState(2);
  const [wardActionSubmitting, setWardActionSubmitting] = useState(false);

  // Add Bed to Ward State
  const [targetWardId, setTargetWardId] = useState('');
  const [newBedNumber, setNewBedNumber] = useState('');
  const [newBedType, setNewBedType] = useState('General');
  const [bedActionSubmitting, setBedActionSubmitting] = useState(false);

  // Inline Ward Edit State
  const [editingWardId, setEditingWardId] = useState(null);
  const [editWardName, setEditWardName] = useState('');
  const [editWardType, setEditWardType] = useState('General');
  const [editWardRate, setEditWardRate] = useState(800);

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

  const totalBedsCount = beds.length || 20;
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
    const expDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + 3 * 86400000));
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
      const doctorName = docObj ? docObj.name : 'Dr. Naseeb Ali';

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
    setDischargeFinalDiagnosis(bed.notes || '');
    setDischargeSummary(`Patient ${bed.patient_name} responded well to inpatient clinical treatment and is discharged in stable condition.`);
    setDischargeMedicinesText('Tab Paracetamol 650mg 1-0-1 x 5 days\nCap Pantoprazole 40mg OD x 5 days');
    setDischargeAdvice('Take rest, maintain hydration, revisit immediately in case of fever or breathing difficulty.');
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
    setDischargeFollowupDate(nextWeek);
    setDischargeSendWhatsApp(Boolean(bed.patient_phone));
    setDischargeIncludeVoice(false);
  };

  const fetchDischarges = async () => {
    try {
      const res = await api.get('/ipd/discharges');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setIpdDischarges(res.data.data);
      }
    } catch (e) {}
  };

  useEffect(() => {
    fetchDischarges();
  }, []);

  const handleConfirmDischarge = async (e) => {
    e.preventDefault();
    if (!selectedBedForDischarge) return;

    setDischargeSubmitting(true);
    try {
      // 1. Discharge bed + save structured IPD Discharge Summary + auto follow-up + optional WhatsApp/TTS
      const res = await api.post(`/beds/${selectedBedForDischarge.id}/discharge`, {
        final_diagnosis: dischargeFinalDiagnosis,
        hospital_course: dischargeSummary,
        condition_at_discharge: dischargeCondition,
        discharge_medicines: dischargeMedicinesText,
        advice: dischargeAdvice,
        followup_date: dischargeFollowupDate,
        doctor_name: doctors.find((d) => d.id === selectedBedForDischarge.doctor_id)?.name || 'Attending Physician',
        send_whatsapp: dischargeSendWhatsApp,
        include_voice_note: dischargeIncludeVoice
      });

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

      if (res.data?.data) {
        setRecentDischargeCreated(res.data.data);
      }
      setSelectedBedForDischarge(null);
      fetchData(false);
      fetchDischarges();
    } catch (err) {
      alert('Failed to discharge patient: ' + err.message);
    } finally {
      setDischargeSubmitting(false);
    }
  };

  // Ward & Bed Capacity Handlers
  const handleCreateWard = async (e) => {
    e.preventDefault();
    if (!newWardName.trim()) {
      alert('Kripya Ward ka Naam likhein.');
      return;
    }
    setWardActionSubmitting(true);
    try {
      await api.post('/wards', {
        name: newWardName.trim(),
        type: newWardType,
        floor_number: Number(newWardFloor) || 1,
        daily_rate: Number(newWardRate) || 1000,
        initial_beds: Number(newWardInitialBeds) || 0
      });
      setNewWardName('');
      setNewWardInitialBeds(0);
      setWardTab('list');
      await fetchData(false);
    } catch (err) {
      alert('Ward create error: ' + (err.response?.data?.message || err.message));
    } finally {
      setWardActionSubmitting(false);
    }
  };

  const handleStartEditWard = (ward) => {
    setEditingWardId(ward.id);
    setEditWardName(ward.name);
    setEditWardType(ward.type || 'General');
    setEditWardRate(ward.charge_per_day || ward.daily_rate || 1000);
  };

  const handleSaveEditWard = async (wardId) => {
    setWardActionSubmitting(true);
    try {
      await api.put(`/wards/${wardId}`, {
        name: editWardName.trim(),
        type: editWardType,
        daily_rate: Number(editWardRate) || 1000,
        charge_per_day: Number(editWardRate) || 1000
      });
      setEditingWardId(null);
      await fetchData(false);
    } catch (err) {
      alert('Ward update error: ' + (err.response?.data?.message || err.message));
    } finally {
      setWardActionSubmitting(false);
    }
  };

  const handleDeleteWard = async (ward) => {
    const occupiedInWard = beds.filter(b => b.ward_id === ward.id && b.status === 'occupied').length;
    if (occupiedInWard > 0) {
      alert(`Ward "${ward.name}" delete nahi ho sakta: Isme ${occupiedInWard} patient(s) admitted hain. Pehle discharge karein.`);
      return;
    }
    if (!window.confirm(`Kya aap Ward "${ward.name}" aur iske sabhi vacant beds ko delete karna chahte hain?`)) return;

    setWardActionSubmitting(true);
    try {
      await api.delete(`/wards/${ward.id}`);
      await fetchData(false);
    } catch (err) {
      alert('Ward delete error: ' + (err.response?.data?.message || err.message));
    } finally {
      setWardActionSubmitting(false);
    }
  };

  const handleCreateBed = async (e) => {
    e.preventDefault();
    if (!targetWardId || !newBedNumber.trim()) {
      alert('Kripya Ward aur Bed Number bharein.');
      return;
    }
    setBedActionSubmitting(true);
    try {
      await api.post('/beds', {
        ward_id: targetWardId,
        bed_number: newBedNumber.trim().toUpperCase(),
        bed_type: newBedType
      });
      setNewBedNumber('');
      setWardTab('list');
      await fetchData(false);
    } catch (err) {
      alert('Bed add error: ' + (err.response?.data?.message || err.message));
    } finally {
      setBedActionSubmitting(false);
    }
  };

  const handleDeleteBed = async (bed) => {
    if (bed.status === 'occupied') {
      alert(`Bed ${bed.bed_number} occupied hai! Admitted patient ko discharge kiye bina delete nahi kiya ja sakta.`);
      return;
    }
    if (!window.confirm(`Kya aap Bed ${bed.bed_number} ko delete karna chahte hain?`)) return;

    try {
      await api.delete(`/beds/${bed.id}`);
      await fetchData(false);
    } catch (err) {
      alert('Bed delete error: ' + (err.response?.data?.message || err.message));
    }
  };

  const getBedTypeBadge = (bedType, wardType) => {
    const raw = (bedType || wardType || 'General').toLowerCase();
    if (raw.includes('private') || raw.includes('deluxe') || raw.includes('semi')) {
      return {
        label: 'Private',
        bg: 'bg-purple-100 text-purple-800 border-purple-200',
        dot: 'bg-purple-500'
      };
    }
    if (raw.includes('icu') || raw.includes('critical')) {
      return {
        label: 'ICU',
        bg: 'bg-rose-100 text-rose-800 border-rose-200',
        dot: 'bg-rose-500'
      };
    }
    if (raw.includes('emergency')) {
      return {
        label: 'Emergency',
        bg: 'bg-amber-100 text-amber-800 border-amber-200',
        dot: 'bg-amber-500'
      };
    }
    return {
      label: 'General',
      bg: 'bg-blue-100 text-blue-800 border-blue-200',
      dot: 'bg-blue-500'
    };
  };

  // Filtered beds
  const filteredBeds = beds.filter(b => {
    if (selectedWardFilter !== 'all' && b.ward_id !== selectedWardFilter) return false;
    if (selectedStatusFilter !== 'all' && b.status !== selectedStatusFilter) return false;
    if (selectedTypeFilter !== 'all') {
      const bType = (b.bed_type || '').toLowerCase();
      const ward = wards.find(w => w.id === b.ward_id);
      const wType = (ward?.type || '').toLowerCase();
      if (!bType.includes(selectedTypeFilter.toLowerCase()) && !wType.includes(selectedTypeFilter.toLowerCase())) {
        return false;
      }
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const num = (b.bed_number || '').toLowerCase();
      const pName = (b.patient_name || '').toLowerCase();
      const bType = (b.bed_type || '').toLowerCase();
      if (!num.includes(q) && !pName.includes(q) && !bType.includes(q)) return false;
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
              {totalBedsCount}-Bed Ward Capacity
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Inpatient admissions, ward bed allocations, daily clinical rounds, vitals tracking, and discharge settlements.
          </p>
        </div>

        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button 
            type="button"
            onClick={() => {
              setWardTab('list');
              if (wards.length > 0 && !targetWardId) setTargetWardId(wards[0].id);
              setShowWardModal(true);
            }} 
            className="btn-secondary text-xs flex items-center space-x-1.5 py-1.5 px-3 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 shadow-2xs font-semibold"
          >
            <Sliders className="w-3.5 h-3.5 text-indigo-600" />
            <span>Manage Wards & Beds</span>
          </button>
          <button 
            type="button"
            onClick={() => handleOpenAdmitModal()} 
            className="wp-button-primary text-xs flex items-center space-x-1.5 py-1.5 px-3 shadow-xs bg-indigo-600 hover:bg-indigo-700 font-semibold"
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
          <p className="text-2xl font-bold text-gray-900 mt-0.5">{wards.length || 5}</p>
          <p className="text-[10px] text-blue-700 mt-0.5">General, Private, ICU & Emergency</p>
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
              <option value="all">All Wards ({totalBedsCount} Beds)</option>
              {wards.map(w => (
                <option key={w.id} value={w.id}>{w.name} ({beds.filter(b => b.ward_id === w.id).length} beds)</option>
              ))}
            </select>
          </div>

          <div className="flex items-center space-x-1.5 pl-2 border-l border-gray-200">
            <label className="font-semibold text-gray-700">Type:</label>
            <select
              value={selectedTypeFilter}
              onChange={(e) => setSelectedTypeFilter(e.target.value)}
              className="border border-gray-300 rounded px-2 py-1 bg-white font-medium text-xs"
            >
              <option value="all">All Types</option>
              <option value="General">🔵 General</option>
              <option value="Private">🟣 Private / Deluxe</option>
              <option value="ICU">🔴 ICU</option>
              <option value="Emergency">🟠 Emergency</option>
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
            placeholder="Search bed no, patient or type..."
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
            const typeBadge = getBedTypeBadge(bed.bed_type, ward?.type);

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
                  <div className="flex items-center gap-1">
                    <span className="font-mono text-xs font-bold text-gray-900">{bed.bed_number}</span>
                    <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${typeBadge.bg}`}>
                      {typeBadge.label}
                    </span>
                  </div>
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
                  <div className="mt-3 pt-2 border-t border-emerald-200/60 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenAdmitModal(bed)}
                      className="flex-1 text-center text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-1 rounded shadow-2xs flex items-center justify-center gap-1"
                    >
                      <Plus className="w-2.5 h-2.5" /> Admit Here
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBed(bed)}
                      title={`Delete Bed ${bed.bed_number}`}
                      className="p-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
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
              <p className="text-gray-500 text-[11px]">All {totalBedsCount} hospital beds are currently vacant and available.</p>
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

      {/* Recent IPD Discharge Summaries Archive */}
      <div className="admin-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-2">
          <div>
            <h3 className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-indigo-700" />
              IPD Discharge Summaries &amp; 1-Click PDF Certificates
            </h3>
            <p className="text-xs text-gray-600">Automatic bed release + diagnosis, hospital course, medicines &amp; follow-up record.</p>
          </div>
          {recentDischargeCreated && (
            <button
              type="button"
              onClick={() => printDischargeSummaryPdf(recentDischargeCreated)}
              className="btn-primary text-xs py-1.5 px-3"
            >
              <Printer className="w-3.5 h-3.5" /> Print Latest Summary ({recentDischargeCreated.discharge_no})
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="admin-table text-xs">
            <thead>
              <tr>
                <th>Discharge No</th>
                <th>Patient</th>
                <th>Ward / Bed</th>
                <th>Final Diagnosis</th>
                <th>Condition</th>
                <th>Follow-up</th>
                <th>PDF</th>
              </tr>
            </thead>
            <tbody>
              {ipdDischarges.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-5 text-gray-600">
                    No IPD discharges generated yet. Discharge an occupied bed above to create a branded PDF Discharge Summary.
                  </td>
                </tr>
              ) : ipdDischarges.map((d) => (
                <tr key={d.id}>
                  <td className="font-mono font-bold text-indigo-700">{d.discharge_no}</td>
                  <td>
                    <div className="font-semibold">{d.patient_name}</div>
                    <div className="text-[11px] text-gray-600">{d.patient_phone}</div>
                  </td>
                  <td>{d.ward_name || 'IPD'} • {d.bed_number}</td>
                  <td className="max-w-xs truncate">{d.final_diagnosis || '-'}</td>
                  <td><span className="badge badge-success">{d.condition_at_discharge}</span></td>
                  <td>{d.followup_date || '-'}</td>
                  <td>
                    <button
                      type="button"
                      onClick={() => printDischargeSummaryPdf(d)}
                      className="btn-secondary py-1 px-2.5 text-xs"
                    >
                      <Printer className="w-3.5 h-3.5" /> Print PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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

      {/* MODAL 3: Live IPD Discharge Summary Generator & Bed Release */}
      {selectedBedForDischarge && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-lg w-full p-5 space-y-3 shadow-2xl border border-gray-200 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
                <LogOut className="w-4 h-4 text-rose-600" />
                Live Discharge Summary: {selectedBedForDischarge.patient_name}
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
                <p className="font-bold text-amber-900">Ward / Bed: {selectedBedForDischarge.ward_name} • {selectedBedForDischarge.bed_number}</p>
                <p className="text-[11px] text-amber-800">
                  1-click discharge creates Branded PDF Summary, releases bed automatically &amp; schedules follow-up.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Condition at Discharge *</label>
                  <select
                    value={dischargeCondition}
                    onChange={(e) => setDischargeCondition(e.target.value)}
                    className="admin-input text-xs font-medium"
                  >
                    <option value="Recovered">Recovered / Clinically Fit</option>
                    <option value="Improved">Improved (Home Care Advised)</option>
                    <option value="LAMA">LAMA (Left Against Medical Advice)</option>
                    <option value="Referred">Referred to Higher Center</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Follow-up Review Date</label>
                  <input
                    type="date"
                    value={dischargeFollowupDate}
                    onChange={(e) => setDischargeFollowupDate(e.target.value)}
                    className="admin-input text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Final Diagnosis *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Enteric Fever with Mild Dehydration (Resolved)"
                  value={dischargeFinalDiagnosis}
                  onChange={(e) => setDischargeFinalDiagnosis(e.target.value)}
                  className="admin-input text-xs"
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Hospital Course &amp; Treatment Given</label>
                <textarea
                  value={dischargeSummary}
                  onChange={(e) => setDischargeSummary(e.target.value)}
                  className="admin-input text-xs h-16"
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Discharge Medications (one per line)</label>
                <textarea
                  value={dischargeMedicinesText}
                  onChange={(e) => setDischargeMedicinesText(e.target.value)}
                  className="admin-input text-xs h-16 font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Home Care Advice &amp; Warning Signs</label>
                <input
                  type="text"
                  value={dischargeAdvice}
                  onChange={(e) => setDischargeAdvice(e.target.value)}
                  className="admin-input text-xs"
                />
              </div>

              {selectedBedForDischarge.patient_phone && (
                <div className="flex flex-wrap gap-3 p-2 bg-blue-50 rounded border border-blue-200">
                  <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-blue-900">
                    <input
                      type="checkbox"
                      checked={dischargeSendWhatsApp}
                      onChange={(e) => setDischargeSendWhatsApp(e.target.checked)}
                    />
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Summary on WhatsApp</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-emerald-800">
                    <input
                      type="checkbox"
                      checked={dischargeIncludeVoice}
                      onChange={(e) => setDischargeIncludeVoice(e.target.checked)}
                    />
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>+ Hindi Voice Note</span>
                  </label>
                </div>
              )}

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
                  className="btn-danger text-xs"
                >
                  {dischargeSubmitting ? 'Generating PDF & Discharging...' : 'Confirm Discharge, Release Bed & Save Summary'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Manage Wards & Beds Capacity */}
      {showWardModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-2xl w-full p-5 space-y-4 shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b pb-2">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-indigo-600" />
                <h3 className="font-bold text-gray-900 text-sm">
                  Hospital Ward & Bed Management (Capacity: {totalBedsCount} Beds)
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => {
                  setShowWardModal(false);
                  setEditingWardId(null);
                }}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                &times;
              </button>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-gray-200 space-x-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setWardTab('list');
                  setEditingWardId(null);
                }}
                className={`py-1.5 px-3 font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
                  wardTab === 'list' 
                    ? 'border-indigo-600 text-indigo-600' 
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <span>Wards Overview ({wards.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setWardTab('add_ward')}
                className={`py-1.5 px-3 font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
                  wardTab === 'add_ward' 
                    ? 'border-indigo-600 text-indigo-600' 
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <Plus className="w-3 h-3" />
                <span>Add New Ward</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setWardTab('add_bed');
                  if (wards.length > 0 && !targetWardId) setTargetWardId(wards[0].id);
                }}
                className={`py-1.5 px-3 font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
                  wardTab === 'add_bed' 
                    ? 'border-indigo-600 text-indigo-600' 
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <Plus className="w-3 h-3" />
                <span>Add Bed to Ward</span>
              </button>
            </div>

            {/* TAB 1: WARDS OVERVIEW & INLINE EDIT */}
            {wardTab === 'list' && (
              <div className="space-y-3">
                <div className="p-2 bg-indigo-50/70 border border-indigo-200 rounded text-xs text-indigo-800 flex items-center justify-between">
                  <span>Aap yahan kisi bhi ward ko <strong>Private</strong> ya <strong>General</strong> set kar sakte hain, aur naya ward ya bed add/delete kar sakte hain.</span>
                  <span className="font-bold font-mono">Total: {totalBedsCount} Beds</span>
                </div>

                <div className="space-y-2">
                  {wards.map(ward => {
                    const wardBeds = beds.filter(b => b.ward_id === ward.id);
                    const occupiedInWard = wardBeds.filter(b => b.status === 'occupied').length;
                    const isEditing = editingWardId === ward.id;
                    const typeBadge = getBedTypeBadge(ward.type);

                    return (
                      <div key={ward.id} className="p-3 border rounded-lg bg-gray-50/60 hover:bg-white transition-all">
                        {isEditing ? (
                          <div className="space-y-2 text-xs">
                            <p className="font-bold text-gray-900 flex items-center gap-1">
                              <Edit3 className="w-3.5 h-3.5 text-indigo-600" /> Edit Ward Configuration
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <div>
                                <label className="font-semibold text-gray-600 block mb-0.5">Ward Name</label>
                                <input
                                  type="text"
                                  value={editWardName}
                                  onChange={(e) => setEditWardName(e.target.value)}
                                  className="w-full border rounded px-2 py-1 bg-white text-xs"
                                />
                              </div>
                              <div>
                                <label className="font-semibold text-gray-600 block mb-0.5">Ward Type (Category)</label>
                                <select
                                  value={editWardType}
                                  onChange={(e) => setEditWardType(e.target.value)}
                                  className="w-full border rounded px-2 py-1 bg-white text-xs font-semibold"
                                >
                                  <option value="General">🔵 General Ward</option>
                                  <option value="Private">🟣 Private / Deluxe Ward</option>
                                  <option value="ICU">🔴 ICU (Critical Care)</option>
                                  <option value="Emergency">🟠 Emergency Ward</option>
                                </select>
                              </div>
                              <div>
                                <label className="font-semibold text-gray-600 block mb-0.5">Charge Per Day (₹)</label>
                                <input
                                  type="number"
                                  value={editWardRate}
                                  onChange={(e) => setEditWardRate(e.target.value)}
                                  className="w-full border rounded px-2 py-1 bg-white text-xs"
                                />
                              </div>
                            </div>
                            <div className="flex justify-end gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => setEditingWardId(null)}
                                className="btn-secondary text-[11px] py-1 px-2.5"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveEditWard(ward.id)}
                                disabled={wardActionSubmitting}
                                className="wp-button-primary text-[11px] py-1 px-3 bg-indigo-600 hover:bg-indigo-700"
                              >
                                {wardActionSubmitting ? 'Saving...' : 'Save Changes'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-gray-900 text-sm">{ward.name}</span>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${typeBadge.bg}`}>
                                  {typeBadge.label}
                                </span>
                              </div>
                              <div className="flex items-center gap-3 text-gray-500 text-[11px]">
                                <span>Floor {ward.floor_number || 1}</span>
                                <span>•</span>
                                <span className="font-semibold text-gray-700">₹{ward.charge_per_day || ward.daily_rate || 0}/day</span>
                                <span>•</span>
                                <span className="font-medium text-indigo-700">{wardBeds.length} Beds ({occupiedInWard} Occupied)</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 self-end sm:self-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setTargetWardId(ward.id);
                                  setNewBedType(ward.type || 'General');
                                  setWardTab('add_bed');
                                }}
                                className="text-[11px] bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold px-2 py-1 rounded border border-indigo-200 flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" /> Add Bed
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStartEditWard(ward)}
                                className="text-[11px] bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold px-2 py-1 rounded border border-gray-300 flex items-center gap-1"
                              >
                                <Edit3 className="w-3 h-3" /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteWard(ward)}
                                disabled={occupiedInWard > 0 || wardActionSubmitting}
                                title={occupiedInWard > 0 ? 'Pehle admitted patients discharge karein' : 'Delete Ward'}
                                className={`text-[11px] px-2 py-1 rounded border flex items-center gap-1 transition-colors ${
                                  occupiedInWard > 0 
                                    ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                                    : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                                }`}
                              >
                                <Trash2 className="w-3 h-3" /> Delete
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: ADD NEW WARD */}
            {wardTab === 'add_ward' && (
              <form onSubmit={handleCreateWard} className="space-y-3 text-xs">
                <div className="p-2.5 bg-blue-50 border border-blue-200 rounded text-blue-900">
                  <p className="font-semibold">Naya Ward banayein aur usme Private/General category set karein.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Ward Name *</label>
                    <input
                      type="text"
                      value={newWardName}
                      onChange={(e) => setNewWardName(e.target.value)}
                      placeholder="e.g. Private Deluxe Room 202"
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full"
                      required
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Ward Type (Category) *</label>
                    <select
                      value={newWardType}
                      onChange={(e) => setNewWardType(e.target.value)}
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-semibold"
                    >
                      <option value="General">🔵 General Ward</option>
                      <option value="Private">🟣 Private / Deluxe Ward</option>
                      <option value="ICU">🔴 ICU (Critical Care Unit)</option>
                      <option value="Emergency">🟠 Emergency Care Ward</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Floor Number</label>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={newWardFloor}
                      onChange={(e) => setNewWardFloor(e.target.value)}
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Daily Bed Charge (₹)</label>
                    <input
                      type="number"
                      value={newWardRate}
                      onChange={(e) => setNewWardRate(e.target.value)}
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="font-semibold text-gray-700 block mb-1">Auto-create Initial Beds (Count)</label>
                    <input
                      type="number"
                      min="0"
                      max="20"
                      value={newWardInitialBeds}
                      onChange={(e) => setNewWardInitialBeds(e.target.value)}
                      placeholder="e.g. 2 beds"
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full"
                    />
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      Enter karein kitne beds turant generate karne hain (e.g. 2 beds). Baad me bhi ek ek bed add kar sakte hain.
                    </p>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t">
                  <button
                    type="button"
                    onClick={() => setWardTab('list')}
                    className="btn-secondary text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={wardActionSubmitting}
                    className="wp-button-primary text-xs bg-indigo-600 hover:bg-indigo-700"
                  >
                    {wardActionSubmitting ? 'Creating...' : 'Create Ward'}
                  </button>
                </div>
              </form>
            )}

            {/* TAB 3: ADD BED TO WARD */}
            {wardTab === 'add_bed' && (
              <form onSubmit={handleCreateBed} className="space-y-3 text-xs">
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded text-emerald-900">
                  <p className="font-semibold">Selected Ward me naya bed add karein.</p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Select Target Ward *</label>
                    <select
                      value={targetWardId}
                      onChange={(e) => {
                        setTargetWardId(e.target.value);
                        const selW = wards.find(w => w.id === e.target.value);
                        if (selW) setNewBedType(selW.type || 'General');
                      }}
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-semibold"
                      required
                    >
                      {wards.map(w => (
                        <option key={w.id} value={w.id}>{w.name} ({w.type} Ward)</option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-gray-700 block mb-1">Bed Number (Code) *</label>
                      <input
                        type="text"
                        value={newBedNumber}
                        onChange={(e) => setNewBedNumber(e.target.value)}
                        placeholder="e.g. PVT-05 ya GWM-07"
                        className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-mono uppercase"
                        required
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-gray-700 block mb-1">Bed Type *</label>
                      <select
                        value={newBedType}
                        onChange={(e) => setNewBedType(e.target.value)}
                        className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-semibold"
                      >
                        <option value="General">🔵 General Bed</option>
                        <option value="Private">🟣 Private / Deluxe Bed</option>
                        <option value="ICU">🔴 ICU Bed</option>
                        <option value="Emergency">🟠 Emergency Bed</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t">
                  <button
                    type="button"
                    onClick={() => setWardTab('list')}
                    className="btn-secondary text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bedActionSubmitting}
                    className="wp-button-primary text-xs bg-emerald-600 hover:bg-emerald-700"
                  >
                    {bedActionSubmitting ? 'Adding...' : 'Add Bed to Ward'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
