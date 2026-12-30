import React, { useState, useEffect } from 'react';
import { 
  Stethoscope, Clock, Users, CheckCircle2, AlertCircle, Plus, 
  RefreshCw, Phone, UserPlus, Send, FileText, ChevronRight,
  Search, Calendar, IndianRupee, Sparkles, Printer, Camera, Volume2, ShoppingCart, Trash2, Play, Upload
} from 'lucide-react';
import api from '../services/api';
import { getISTDateString } from '../utils/istDate';
import { printPrescriptionPdf } from '../utils/pdfPrint';
import { useAuth } from '../context/AuthContext';

const EMPTY_MED = { name: '', dosage: '1 tab', frequency: '1-0-1', durationDays: 5, instructions: 'Khane ke baad' };

export default function OpdPage() {
  const { user, role, canAction } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [patients, setPatients] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedDoctorId, setSelectedDoctorId] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // MODAL 1: New OPD Registration State
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [regMode, setRegMode] = useState('manual'); // 'manual' | 'registered'
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualAge, setManualAge] = useState('');
  const [manualGender, setManualGender] = useState('Male');
  const [regPatientId, setRegPatientId] = useState('');
  const [regDoctorId, setRegDoctorId] = useState('');
  const [regFee, setRegFee] = useState(300);
  const [regPaymentMode, setRegPaymentMode] = useState('Cash');
  const [regChiefComplaint, setRegChiefComplaint] = useState('');
  const [regSendWhatsApp, setRegSendWhatsApp] = useState(true);
  const [regRelation, setRegRelation] = useState('Self');
  const [regSlotTime, setRegSlotTime] = useState('');
  const [opdSlots, setOpdSlots] = useState([]);
  const [opdFamilyMembers, setOpdFamilyMembers] = useState([]);
  const [liveQueue, setLiveQueue] = useState({ currentToken: 0, waitingCount: 0, completedCount: 0, waitingList: [], currentAppointment: null });
  const [queueBusyId, setQueueBusyId] = useState('');
  const [sendingTokenId, setSendingTokenId] = useState('');
  const [reportModalApt, setReportModalApt] = useState(null);
  const [reportFile, setReportFile] = useState(null);
  const [reportNote, setReportNote] = useState('');
  const [uploadingReport, setUploadingReport] = useState(false);
  const [regSubmitting, setRegSubmitting] = useState(false);

  // MODAL 2: OPD Prescription & Advice State
  const [activeConsultation, setActiveConsultation] = useState(null);
  const [rxDiagnosis, setRxDiagnosis] = useState('');
  const [rxMedicines, setRxMedicines] = useState('');
  const [rxAdvice, setRxAdvice] = useState('');
  const [rxFollowupDays, setRxFollowupDays] = useState(7);
  const [rxMedRows, setRxMedRows] = useState([
    { name: 'Tab Paracetamol 650mg', dosage: '1 tab', frequency: '1-0-1', durationDays: 5, instructions: 'Khane ke baad' },
    { name: 'Cap Pantocid 40mg', dosage: '1 cap', frequency: '1-0-0', durationDays: 5, instructions: 'Khali pet' }
  ]);
  const [rxLabTests, setRxLabTests] = useState('');
  const [rxSendWhatsApp, setRxSendWhatsApp] = useState(true);
  const [rxIncludeVoice, setRxIncludeVoice] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [rxPatientOverride, setRxPatientOverride] = useState({ name: '', phone: '' });
  const [rxSubmitting, setRxSubmitting] = useState(false);

  const todayStr = getISTDateString(0);

  const fetchData = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const [aptRes, docRes, patRes, rxRes, qRes] = await Promise.all([
        api.get(`/appointments?date=${todayStr}`),
        api.get('/doctors'),
        api.get('/patients'),
        api.get('/prescriptions').catch(() => ({ data: { data: [] } })),
        api.get('/queue/live', { params: { doctor_id: selectedDoctorId !== 'all' ? selectedDoctorId : '', date: todayStr } }).catch(() => ({ data: { data: null } }))
      ]);

      if (aptRes.data?.data && Array.isArray(aptRes.data.data)) {
        setAppointments(aptRes.data.data);
      } else {
        setAppointments([]);
      }
      if (qRes.data?.data) setLiveQueue(qRes.data.data);

      const docList = Array.isArray(docRes.data?.data) ? docRes.data.data : [];
      setDoctors(docList);

      const patList = Array.isArray(patRes.data?.data) 
        ? patRes.data.data 
        : (Array.isArray(patRes.data?.data?.patients) ? patRes.data.data.patients : []);
      setPatients(patList);
      setPrescriptions(Array.isArray(rxRes.data?.data) ? rxRes.data.data : []);
    } catch (err) {
      console.warn('Failed to load OPD data:', err.message);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(true);
    // Real-time OPD Queue Auto-refresh every 6 seconds
    const interval = setInterval(() => {
      fetchData(false);
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  const handleOpenRegisterModal = () => {
    setRegMode('manual');
    setManualName('');
    setManualPhone('');
    setManualAge('');
    setManualGender('Male');
    setRegPatientId(patients.length > 0 ? patients[0].id : '');
    setRegDoctorId('');
    setRegFee(400);
    setRegPaymentMode('Cash');
    setRegChiefComplaint('');
    setRegSendWhatsApp(true);
    setRegRelation('Self');
    setRegSlotTime('');
    setOpdSlots([]);
    setOpdFamilyMembers([]);
    setShowRegisterModal(true);
  };

  useEffect(() => {
    if (!showRegisterModal || !regDoctorId) {
      setOpdSlots([]);
      return;
    }
    api
      .get('/appointments/slots', { params: { doctor_id: regDoctorId, date: todayStr, include_booked: '1' } })
      .then((res) => {
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        setOpdSlots(list);
        const firstOpen = list.find((s) => s.available);
        if (firstOpen) setRegSlotTime(firstOpen.time);
      })
      .catch(() => setOpdSlots([]));
  }, [showRegisterModal, regDoctorId]);

  useEffect(() => {
    const digits = String(manualPhone || '').replace(/[^\d]/g, '');
    if (!showRegisterModal || digits.length < 10) {
      setOpdFamilyMembers([]);
      return;
    }
    api
      .get('/patients/family', { params: { phone: digits } })
      .then((res) => setOpdFamilyMembers(Array.isArray(res.data?.data) ? res.data.data : []))
      .catch(() => setOpdFamilyMembers([]));
  }, [showRegisterModal, manualPhone]);

  const handleQueueAction = async (aptId, action) => {
    setQueueBusyId(aptId);
    try {
      const res = await api.post(`/appointments/${aptId}/${action}`);
      if (res.data?.message) alert(res.data.message);
      fetchData(false);
    } catch (err) {
      alert(err.response?.data?.message || `Failed to update queue`);
    } finally {
      setQueueBusyId('');
    }
  };

  const handleSendTokenWhatsApp = async (apt) => {
    setSendingTokenId(apt.id);
    try {
      const res = await api.post(`/appointments/${apt.id}/send-token`, { phone: apt.patient_phone || '' });
      alert(res.data?.message || 'Token slip sent on WhatsApp');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to send Token slip');
    } finally {
      setSendingTokenId('');
    }
  };

  const handleUploadReportSubmit = async (e) => {
    e.preventDefault();
    if (!reportModalApt || !reportFile) return;
    setUploadingReport(true);
    try {
      const fd = new FormData();
      fd.append('file', reportFile);
      fd.append('patient_id', reportModalApt.patient_id || '');
      fd.append('appointment_id', reportModalApt.id || '');
      fd.append('patient_name', reportModalApt.patient_member_name || reportModalApt.patient_name || 'Patient');
      fd.append('phone', reportModalApt.patient_phone || '');
      fd.append('note', reportNote.trim());
      const res = await api.post('/reports/upload-send', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      alert(res.data?.message || 'Report sent on WhatsApp');
      setReportModalApt(null);
      setReportFile(null);
      setReportNote('');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to upload & send report');
    } finally {
      setUploadingReport(false);
    }
  };

  const handleDoctorChange = (docId) => {
    setRegDoctorId(docId);
    if (!docId) {
      setRegFee(400);
      return;
    }
    const doc = doctors.find(d => d.id === docId);
    if (doc) setRegFee(doc.consultation_fee || 400);
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!regDoctorId) {
      alert('Kripya Consulting Doctor select karein.');
      return;
    }
    setRegSubmitting(true);

    try {
      let finalPatientId = regPatientId;
      let finalPatientName = manualName.trim();
      let finalPhone = manualPhone.trim();

      if (regMode === 'manual') {
        if (!finalPatientName) {
          alert('Kripya Patient ka Naam likhein');
          setRegSubmitting(false);
          return;
        }
        // Register patient in database
        try {
          const createdP = await api.post('/patients', {
            name: finalPatientName,
            phone: finalPhone || '',
            age: manualAge ? parseInt(manualAge, 10) : 30,
            gender: manualGender,
            source: 'opd_reception'
          });
          if (createdP.data?.data?.patient?.id) {
            finalPatientId = createdP.data.data.patient.id;
          }
        } catch (pe) {
          finalPatientId = 'pat_' + Date.now();
        }
      } else {
        const found = patients.find(p => p.id === regPatientId);
        if (found) {
          finalPatientName = found.name;
          finalPhone = found.phone || '';
        }
      }

      // Book OPD Appointment slot (generates atomic Token Number)
      const nowTime = new Date().toTimeString().substring(0, 5);
      await api.post('/appointments', {
        patientId: finalPatientId,
        patientName: finalPatientName,
        patientMemberName: finalPatientName,
        patientRelation: regRelation || 'Self',
        patientPhone: finalPhone,
        doctorId: regDoctorId,
        appointmentDate: todayStr,
        appointmentTime: regSlotTime || (nowTime + ':00'),
        bookingSource: 'reception_opd',
        skipTokenImage: !regSendWhatsApp,
        notes: `OPD Walk-in Registration [Fee: ₹${regFee} (${regPaymentMode})] - Complaint: ${regChiefComplaint || 'Routine Consultation'}`
      });

      // Automatically generate OPD invoice/receipt
      try {
        await api.post('/bills', {
          patient_name: finalPatientName,
          patient_phone: finalPhone,
          bill_type: 'OPD Consultation',
          items: [{ name: 'Doctor OPD Consultation Fee', price: Number(regFee), qty: 1 }],
          total_amount: Number(regFee),
          paid_amount: Number(regFee),
          payment_mode: regPaymentMode
        });
      } catch (bErr) {}

      setShowRegisterModal(false);
      fetchData(false);
    } catch (err) {
      alert('Error registering OPD patient: ' + (err.response?.data?.message || err.message));
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleUpdateStatus = async (aptId, newStatus) => {
    try {
      await api.put(`/appointments/${aptId}/status`, { status: newStatus });
      fetchData(false);
    } catch (err) {
      alert('Failed to update status: ' + err.message);
    }
  };

  const handleOpenRxModal = (apt = null) => {
    setActiveConsultation(
      apt || {
        id: null,
        patient_id: null,
        patient_name: '',
        patient_phone: '',
        doctor_id: user?.doctor_id || doctors[0]?.id || '',
        doctor_name: doctors.find((d) => d.id === user?.doctor_id)?.name || doctors[0]?.name || 'Consultant Doctor',
        token_number: 'OCR/Direct'
      }
    );
    setRxPatientOverride({ name: apt?.patient_name || '', phone: apt?.patient_phone || '' });
    setRxDiagnosis('');
    setRxMedRows([
      { name: 'Tab Paracetamol 650mg', dosage: '1 tab', frequency: '1-0-1', durationDays: 5, instructions: 'Khane ke baad' },
      { name: 'Cap Pantocid 40mg', dosage: '1 cap', frequency: '1-0-0', durationDays: 5, instructions: 'Khali pet' }
    ]);
    setRxLabTests('');
    setRxAdvice('Pani zyada piyein, aaram karein, poora course samapt karein.');
    setRxFollowupDays(5);
    setRxSendWhatsApp(true);
    setRxIncludeVoice(false);
  };

  const handleOcrFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrLoading(true);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await api.post('/prescriptions/ocr', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const ocr = res.data?.data?.ocr;
      if (ocr) {
        if (ocr.patientName && !rxPatientOverride.name) {
          setRxPatientOverride((prev) => ({ ...prev, name: ocr.patientName }));
        }
        if (ocr.diagnosis) setRxDiagnosis(ocr.diagnosis);
        if (Array.isArray(ocr.medicines) && ocr.medicines.length > 0) {
          setRxMedRows(ocr.medicines.map((m) => ({ ...EMPTY_MED, ...m })));
        }
        if (ocr.labTests) setRxLabTests(ocr.labTests);
        if (ocr.advice) setRxAdvice(ocr.advice);
        if (ocr.followupDays) setRxFollowupDays(ocr.followupDays);
        alert(`OCR Extracted ${ocr.medicines?.length || 0} medicines cleanly (${ocr.ocrProvider})! Review & save below.`);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'OCR extraction failed');
    } finally {
      setOcrLoading(false);
      e.target.value = '';
    }
  };

  const handleSaveRx = async (e) => {
    e.preventDefault();
    if (!activeConsultation) return;
    setRxSubmitting(true);

    try {
      const validMeds = rxMedRows.filter((m) => m.name && m.name.trim());
      const docName =
        activeConsultation.doctor_name ||
        doctors.find((d) => d.id === activeConsultation.doctor_id)?.name ||
        'Consultant Doctor';

      const res = await api.post('/prescriptions', {
        patientId: activeConsultation.patient_id || null,
        patientName: rxPatientOverride.name || activeConsultation.patient_name || 'Patient',
        patientPhone: rxPatientOverride.phone || activeConsultation.patient_phone || '',
        doctorId: activeConsultation.doctor_id || user?.doctor_id || null,
        doctorName: docName,
        appointmentId: activeConsultation.id || null,
        diagnosis: rxDiagnosis,
        medicines: validMeds,
        labTests: rxLabTests,
        advice: rxAdvice,
        followupDays: Number(rxFollowupDays) || 5,
        sendWhatsApp: rxSendWhatsApp,
        includeVoiceNote: rxIncludeVoice
      });

      if (activeConsultation.id) {
        await api.put(`/appointments/${activeConsultation.id}/status`, { status: 'completed' }).catch(() => {});
      }

      if (res.data?.data && !res.data?.queuedOffline) {
        printPrescriptionPdf(res.data.data);
      } else if (res.data?.queuedOffline) {
        alert(res.data.message);
      }

      setActiveConsultation(null);
      fetchData(false);
    } catch (err) {
      alert('Error saving prescription: ' + (err.response?.data?.message || err.message));
    } finally {
      setRxSubmitting(false);
    }
  };

  const handleSendRxWhatsApp = async (rx, withVoice) => {
    try {
      const res = await api.post(`/prescriptions/${rx.id}/send-whatsapp`, { includeVoiceNote: withVoice });
      alert(res.data?.message || 'Digital Prescription sent!');
      fetchData(false);
    } catch (err) {
      alert(err.response?.data?.message || 'WhatsApp delivery failed');
    }
  };

  const handleSendRxToPharmacy = async (rx) => {
    try {
      const res = await api.post(`/pharmacy/sales/from-rx/${rx.id}`, { paymentMode: 'Cash' });
      alert(res.data?.message || 'Dispensed from Pharmacy!');
    } catch (err) {
      alert(err.response?.data?.message || 'No matching stock items in Pharmacy');
    }
  };

  // Filtered Queue
  const filteredQueue = appointments.filter(a => {
    if (selectedDoctorId !== 'all' && a.doctor_id !== selectedDoctorId) return false;
    if (selectedStatus !== 'all' && a.status !== selectedStatus) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const name = (a.patient_name || '').toLowerCase();
      const code = (a.token_number || a.appointment_code || '').toLowerCase();
      if (!name.includes(q) && !code.includes(q)) return false;
    }
    return true;
  });

  const waitingCount = appointments.filter(a => a.status === 'confirmed' || a.status === 'pending').length;
  const inConsultationCount = appointments.filter(a => a.status === 'in_consultation').length;
  const completedCount = appointments.filter(a => a.status === 'completed').length;

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-[#0f4c81]" />
            <span>OPD Desk</span>
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Daily consultation tokens, digital prescriptions, and follow-up schedules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canAction('write_rx') && (
            <button
              type="button"
              onClick={() => handleOpenRxModal(null)}
              className="btn-secondary text-xs"
            >
              <Camera className="w-3.5 h-3.5 text-[#0f766e]" />
              <span>Write / Scan Rx</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenRegisterModal}
            className="btn-primary text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New OPD Entry</span>
          </button>
          <button
            type="button"
            onClick={() => fetchData(true)}
            className="btn-secondary text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Unified OPD Stat Strip */}
      <div className="stat-strip grid grid-cols-2 md:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Today&apos;s OPD</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{appointments.length}</p>
          <p className="text-xs text-slate-600 mt-1">
            {appointments.filter((a) => a.booking_source === 'whatsapp').length} WhatsApp • {appointments.filter((a) => a.booking_source !== 'whatsapp').length} Walk-in
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Waiting</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">{waitingCount}</p>
          <p className="text-xs text-slate-600 mt-1">In OPD Queue</p>
        </div>

        <div className="p-4">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Consulting</p>
          <p className="text-2xl font-bold text-[#0f4c81] mt-1">{inConsultationCount}</p>
          <p className="text-xs text-slate-600 mt-1">With Consultant</p>
        </div>

        <div className="p-4">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Completed</p>
          <p className="text-2xl font-bold text-[#0f766e] mt-1">{completedCount}</p>
          <p className="text-xs text-slate-600 mt-1">Rx Issued</p>
        </div>
      </div>

      {/* Inline Queue Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center space-x-1.5">
            <label className="font-semibold text-gray-700">Doctor:</label>
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="border border-gray-300 rounded px-2 py-1 bg-white font-medium text-xs"
            >
              <option value="all">All Doctors</option>
              {doctors.map(d => (
                <option key={d.id} value={d.id}>{d.name} ({d.specialization || 'General'})</option>
              ))}
            </select>
          </div>

          <div className="flex items-center space-x-1.5 pl-2 border-l border-gray-200">
            <label className="font-semibold text-gray-700">Status:</label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="border border-gray-300 rounded px-2 py-1 bg-white font-medium text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="confirmed">Waiting (Confirmed)</option>
              <option value="in_consultation">In Consultation</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search patient name or token..."
            className="pl-8 pr-3 py-1 text-xs border border-gray-300 rounded-md w-48 sm:w-60 bg-white"
          />
        </div>
      </div>

      {/* Live Queue Control Bar */}
      <div className="bg-slate-50 border border-slate-200 rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">Current Token #:</span>
            <span className="font-mono font-bold text-sm px-2 py-0.5 rounded bg-blue-100 text-[#0f4c81]">
              #{liveQueue.currentToken || 0}
            </span>
          </div>
          <span className="text-slate-600">Waiting: <strong className="text-amber-700">{liveQueue.waitingCount ?? waitingCount}</strong></span>
          <span className="text-slate-600">Completed: <strong className="text-[#0f766e]">{liveQueue.completedCount ?? completedCount}</strong></span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {liveQueue.waitingList?.[0] && (
            <button
              type="button"
              disabled={queueBusyId === liveQueue.waitingList[0].id}
              onClick={() => handleQueueAction(liveQueue.waitingList[0].id, 'next')}
              className="btn-primary py-1 px-2.5 text-xs"
            >
              <Play className="w-3 h-3" /> Next Patient (#{liveQueue.waitingList[0].token_seq || liveQueue.waitingList[0].token_number})
            </button>
          )}
          {liveQueue.currentAppointment && (
            <button
              type="button"
              disabled={queueBusyId === liveQueue.currentAppointment.id}
              onClick={() => handleQueueAction(liveQueue.currentAppointment.id, 'complete')}
              className="btn-secondary py-1 px-2.5 text-xs text-[#0f766e]"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Completed (#{liveQueue.currentToken})
            </button>
          )}
        </div>
      </div>

      {/* Live OPD Queue Table */}
      <div className="admin-card p-0 overflow-hidden border border-gray-200 bg-white shadow-2xs">
        <div className="p-3 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
          <h3 className="font-bold text-xs text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-blue-600" />
            Live OPD Queue Log ({todayStr})
          </h3>
          <span className="text-xs text-gray-500 font-medium">
            Showing {filteredQueue.length} of {appointments.length} Patients
          </span>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-xs text-gray-500 flex flex-col items-center justify-center space-y-2">
              <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
              <span>Loading OPD live queue...</span>
            </div>
          ) : filteredQueue.length === 0 ? (
            <div className="text-center py-10 text-xs text-gray-400 space-y-2">
              <Stethoscope className="w-8 h-8 text-gray-300 mx-auto" />
              <p className="font-semibold text-gray-700 text-sm">No OPD Patients in Queue for {todayStr}</p>
              <p className="text-gray-500 text-[11px]">
                Patients booked via WhatsApp Bot or walk-in reception registrations will appear here automatically.
              </p>
              <button
                type="button"
                onClick={handleOpenRegisterModal}
                className="mt-2 text-xs font-semibold text-blue-600 bg-blue-50 px-3 py-1.5 rounded-md border border-blue-200 hover:bg-blue-100 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Register First OPD Patient
              </button>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-700 font-bold uppercase text-[11px] border-b border-gray-200">
                <tr>
                  <th className="py-2.5 px-3">Token No</th>
                  <th className="py-2.5 px-3">Patient Name</th>
                  <th className="py-2.5 px-3">Consulting Doctor</th>
                  <th className="py-2.5 px-3">Scheduled Time</th>
                  <th className="py-2.5 px-3">Source</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Doctor / Reception Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 text-gray-800">
                {filteredQueue.map((apt) => {
                  const isWaiting = apt.status === 'confirmed' || apt.status === 'pending';
                  const isInConsultation = apt.status === 'in_consultation';
                  const isCompleted = apt.status === 'completed';

                  return (
                    <tr key={apt.id} className="hover:bg-gray-50/75 transition-colors">
                      <td className="py-2.5 px-3">
                        <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs inline-block">
                          TOKEN #{String(apt.token_number ?? '1').replace(/^[^\d]*/, '') || '1'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-gray-900">
                          {apt.patient_member_name || apt.patient_name || 'Patient'}
                          {apt.patient_relation && apt.patient_relation !== 'Self' && (
                            <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-[#0f4c81]">
                              {apt.patient_relation}
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-gray-500 font-mono">
                          {apt.patient_phone || apt.notes?.match(/\d{10}/)?.[0] || 'Walk-in'}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-semibold text-gray-900">{apt.doctor_name || 'Dr. Naseeb Ali'}</p>
                        <p className="text-[10px] text-gray-500">{apt.department_name || 'General Medicine'}</p>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-medium text-gray-700">
                        {apt.appointment_time ? apt.appointment_time.substring(0, 5) : '10:00'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          apt.booking_source === 'whatsapp'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-gray-100 text-gray-700 border-gray-200'
                        }`}>
                          {apt.booking_source === 'whatsapp' ? '📱 WhatsApp' : '🏥 Reception'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          isInConsultation
                            ? 'bg-purple-100 text-purple-800 border-purple-200 animate-pulse'
                            : isWaiting
                            ? 'bg-amber-100 text-amber-800 border-amber-200'
                            : isCompleted
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : 'bg-gray-100 text-gray-700 border-gray-200'
                        }`}>
                          {apt.status ? apt.status.toUpperCase().replace('_', ' ') : 'CONFIRMED'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                        {isWaiting && (
                          <button
                            type="button"
                            disabled={queueBusyId === apt.id}
                            onClick={() => handleQueueAction(apt.id, 'next')}
                            className="bg-purple-600 hover:bg-purple-700 text-white font-semibold text-[11px] py-1 px-2.5 rounded shadow-2xs inline-flex items-center gap-1"
                            title="Call patient into consultation cabin"
                          >
                            <Play className="w-3 h-3" /> Next Patient
                          </button>
                        )}

                        {isInConsultation && (
                          <button
                            type="button"
                            onClick={() => handleOpenRxModal(apt)}
                            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] py-1 px-2.5 rounded shadow-2xs inline-flex items-center gap-1"
                            title="Prescribe medicines and complete visit"
                          >
                            <FileText className="w-3 h-3" /> Rx Prescription
                          </button>
                        )}

                        {!isCompleted && apt.status !== 'cancelled' && (
                          <button
                            type="button"
                            disabled={queueBusyId === apt.id}
                            onClick={() => handleQueueAction(apt.id, 'complete')}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] py-1 px-2 rounded shadow-2xs inline-flex items-center gap-1"
                            title="Mark OPD visit as completed"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Completed
                          </button>
                        )}

                        {apt.patient_phone && (
                          <>
                            <button
                              type="button"
                              disabled={sendingTokenId === apt.id}
                              onClick={() => handleSendTokenWhatsApp(apt)}
                              className="btn-secondary text-[11px] py-1 px-2 text-[#0f4c81]"
                              title="Send PNG Token Slip on WhatsApp"
                            >
                              <Send className="w-3 h-3" /> Send Token
                            </button>
                            <button
                              type="button"
                              onClick={() => setReportModalApt(apt)}
                              className="btn-secondary text-[11px] py-1 px-2 text-[#0f766e]"
                              title="Upload & Send Report / Prescription PDF/Image"
                            >
                              <Upload className="w-3 h-3" /> Report
                            </button>
                          </>
                        )}

                        {isWaiting && (
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(apt.id, 'cancelled')}
                            className="btn-secondary text-[11px] py-1 px-2 text-rose-600 hover:bg-rose-50"
                            title="Cancel appointment"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Recent Digital Prescriptions (Rx) + Branded PDF + Pharmacy Handoff */}
      <div className="admin-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-2">
          <div>
            <h3 className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-blue-700" />
              Digital Prescriptions (Rx) Archive {role === 'DOCTOR' ? '(My Patients Only)' : ''}
            </h3>
            <p className="text-xs text-gray-600">Structured Rx builder with 1-click PDF print, WhatsApp + Hindi Voice Note delivery &amp; Pharmacy billing.</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="admin-table text-xs">
            <thead>
              <tr>
                <th>Rx Code</th>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Diagnosis</th>
                <th>Medicines</th>
                <th>Follow-up</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {prescriptions.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-5 text-gray-600">No Digital Prescriptions saved yet. Click "Rx Prescription" on any patient above or scan a prescription photo!</td></tr>
              ) : prescriptions.map((rx) => (
                <tr key={rx.id}>
                  <td className="font-mono font-bold text-blue-800">{rx.rx_code}</td>
                  <td>
                    <div className="font-semibold">{rx.patient_name}</div>
                    <div className="text-[11px] text-gray-600">{rx.patient_phone || '-'}</div>
                  </td>
                  <td>{rx.doctor_name}</td>
                  <td>{rx.diagnosis || '-'}</td>
                  <td className="max-w-xs text-[11px]">
                    {(rx.medicines || []).map((m, i) => `${m.name} (${m.frequency})`).join(', ') || '-'}
                  </td>
                  <td>{rx.followup_date || `${rx.followup_days || 0}d`}</td>
                  <td className="space-x-1.5 whitespace-nowrap">
                    <button type="button" onClick={() => printPrescriptionPdf(rx)} className="btn-secondary py-1 px-2 text-xs">
                      <Printer className="w-3 h-3" /> PDF
                    </button>
                    {rx.patient_phone && (
                      <button type="button" onClick={() => handleSendRxWhatsApp(rx, true)} className="btn-primary py-1 px-2 text-xs">
                        <Volume2 className="w-3 h-3" /> WA+Audio
                      </button>
                    )}
                    {canAction('create_pharmacy_bill') && (
                      <button type="button" onClick={() => handleSendRxToPharmacy(rx)} className="btn-secondary py-1 px-2 text-xs text-emerald-800">
                        <ShoppingCart className="w-3 h-3" /> Pharmacy
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: New OPD Registration */}
      {showRegisterModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-lg w-full p-5 space-y-4 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between border-b pb-2.5">
              <div>
                <h3 className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
                  <Stethoscope className="w-4 h-4 text-blue-600" />
                  New OPD Patient Registration
                </h3>
                <p className="text-[11px] text-gray-500">Generate token number & allocate to doctor clinic queue.</p>
              </div>
              <button 
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                &times;
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="flex border border-gray-200 rounded-lg p-0.5 bg-gray-100 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setRegMode('manual')}
                className={`flex-1 py-1.5 px-3 rounded-md transition-colors flex items-center justify-center gap-1.5 ${
                  regMode === 'manual'
                    ? 'bg-white text-blue-600 shadow-2xs font-bold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" /> Walk-in Patient Entry
              </button>
              <button
                type="button"
                onClick={() => setRegMode('registered')}
                className={`flex-1 py-1.5 px-3 rounded-md transition-colors flex items-center justify-center gap-1.5 ${
                  regMode === 'registered'
                    ? 'bg-white text-blue-600 shadow-2xs font-bold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Select Registered Patient
              </button>
            </div>

            <form onSubmit={handleRegisterSubmit} className="space-y-3 text-xs">
              {regMode === 'manual' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-blue-50/50 p-2.5 rounded-lg border border-blue-100">
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Patient Full Name *</label>
                    <input
                      type="text"
                      value={manualName}
                      onChange={(e) => setManualName(e.target.value)}
                      placeholder="e.g. Ramesh Singh"
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                      required
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Mobile (WhatsApp)</label>
                    <input
                      type="tel"
                      value={manualPhone}
                      onChange={(e) => setManualPhone(e.target.value)}
                      placeholder="e.g. 9876543210"
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Booking For (Relation)</label>
                    <select
                      value={regRelation}
                      onChange={(e) => setRegRelation(e.target.value)}
                      className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                    >
                      {['Self', 'Papa', 'Mummy', 'Wife', 'Beta', 'Beti', 'Other'].map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                  {opdFamilyMembers.length > 0 && (
                    <div className="sm:col-span-2 flex flex-wrap gap-1.5 items-center pt-1">
                      <span className="text-[11px] font-semibold text-[#0f4c81]">Saved Family:</span>
                      {opdFamilyMembers.map((fm) => (
                        <button
                          key={fm.id}
                          type="button"
                          onClick={() => {
                            setManualName(fm.member_name);
                            setRegRelation(fm.relation || 'Self');
                            if (fm.age) setManualAge(String(fm.age));
                            if (fm.gender) setManualGender(fm.gender);
                          }}
                          className="px-2 py-0.5 rounded bg-white border border-blue-300 text-[11px] font-semibold text-slate-800 hover:bg-blue-100"
                        >
                          {fm.member_name} ({fm.relation || 'Self'})
                        </button>
                      ))}
                    </div>
                  )}
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Age (Years)</label>
                    <input
                      type="number"
                      value={manualAge}
                      onChange={(e) => setManualAge(e.target.value)}
                      placeholder="e.g. 35"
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
                    value={regPatientId}
                    onChange={(e) => setRegPatientId(e.target.value)}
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

              {/* Consulting Doctor Selection */}
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Consulting Doctor *</label>
                <select
                  required
                  value={regDoctorId}
                  onChange={(e) => handleDoctorChange(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                >
                  <option value="">-- Select Doctor --</option>
                  {doctors.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.specialization || d.department || 'General'}) • Fee: ₹{d.consultation_fee || 400}
                    </option>
                  ))}
                </select>
              </div>

              {opdSlots.length > 0 && (
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Time Slot (Booked slots disabled)</label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1 max-h-28 overflow-y-auto p-1 border border-slate-200 rounded bg-slate-50">
                    {opdSlots.map((s) => (
                      <button
                        key={s.time}
                        type="button"
                        disabled={!s.available}
                        onClick={() => s.available && setRegSlotTime(s.time)}
                        className={`py-1 px-1.5 rounded text-[11px] font-semibold border ${
                          !s.available
                            ? 'bg-slate-200 text-slate-500 border-slate-300 cursor-not-allowed line-through'
                            : regSlotTime === s.time
                            ? 'bg-[#0f4c81] text-white border-[#0f4c81]'
                            : 'bg-white text-slate-800 border-slate-300'
                        }`}
                      >
                        {s.formattedTime} {!s.available ? '(Booked)' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Consultation Fee & Payment Mode */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">OPD Consultation Fee (₹)</label>
                  <input
                    type="number"
                    value={regFee}
                    onChange={(e) => setRegFee(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-bold font-mono text-gray-900"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Payment Mode</label>
                  <select
                    value={regPaymentMode}
                    onChange={(e) => setRegPaymentMode(e.target.value)}
                    className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                  >
                    <option value="Cash">Cash (Counter)</option>
                    <option value="UPI">UPI / QR Code</option>
                    <option value="Card">Debit / Credit Card</option>
                  </select>
                </div>
              </div>

              {/* Chief Complaint */}
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Chief Complaint / Symptoms</label>
                <input
                  type="text"
                  value={regChiefComplaint}
                  onChange={(e) => setRegChiefComplaint(e.target.value)}
                  placeholder="e.g. Fever, cough, body pain since 2 days"
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full"
                />
              </div>

              {/* WhatsApp Toggle */}
              <div className="flex items-center space-x-2 p-2 bg-emerald-50/50 rounded-lg border border-emerald-100">
                <input
                  type="checkbox"
                  id="opdSendWa"
                  checked={regSendWhatsApp}
                  onChange={(e) => setRegSendWhatsApp(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                />
                <label htmlFor="opdSendWa" className="text-xs font-semibold text-emerald-900 cursor-pointer">
                  Patient ke WhatsApp par instant Token No aur receipt slip bhejein
                </label>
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
                  disabled={regSubmitting}
                  className="btn-primary text-xs flex items-center gap-1.5"
                >
                  {regSubmitting ? 'Registering...' : 'Generate Token & Add to Queue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload & Send Report Modal */}
      {reportModalApt && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-md w-full p-5 space-y-4 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <Upload className="w-4 h-4 text-[#0f766e]" /> Upload &amp; Send Report / Prescription
              </h3>
              <button type="button" onClick={() => setReportModalApt(null)} className="text-slate-500 font-bold text-lg">&times;</button>
            </div>
            <form onSubmit={handleUploadReportSubmit} className="space-y-3 text-xs">
              <p className="text-slate-700">
                Patient: <strong>{reportModalApt.patient_member_name || reportModalApt.patient_name}</strong> ({reportModalApt.patient_phone})
              </p>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Choose PDF / JPG / PNG *</label>
                <input
                  type="file"
                  required
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setReportFile(e.target.files?.[0] || null)}
                  className="admin-input"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Optional Note</label>
                <input
                  type="text"
                  value={reportNote}
                  onChange={(e) => setReportNote(e.target.value)}
                  placeholder="e.g. OPD Prescription / Blood Test Report"
                  className="admin-input"
                />
              </div>
              <div className="modal-footer-sticky flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setReportModalApt(null)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={uploadingReport} className="btn-primary">
                  <Send className="w-3.5 h-3.5" /> {uploadingReport ? 'Sending...' : 'Confirm & Send'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Structured Digital Prescription (Rx) + Photo OCR */}
      {activeConsultation && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-2xl w-full p-5 space-y-3 shadow-2xl border border-gray-200 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-2.5">
              <div>
                <h3 className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-blue-600" />
                  Digital Prescription (Rx) &amp; Photo OCR Builder
                </h3>
                <p className="text-[11px] text-gray-500">
                  Token: {activeConsultation.token_number || 'Direct'} • AI photo scan auto-extracts medicines &amp; schedules follow-ups
                </p>
              </div>
              <button 
                type="button"
                onClick={() => setActiveConsultation(null)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveRx} className="space-y-3 text-xs">
              {/* OCR Photo Scan Banner */}
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-900 font-semibold">
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Prescription Photo OCR: Upload paper prescription photo to auto-fill medicines &amp; duration</span>
                </div>
                <label className="btn-primary py-1 px-3 text-xs cursor-pointer">
                  <span>{ocrLoading ? 'Scanning OCR...' : 'Upload Rx Photo'}</span>
                  <input type="file" accept="image/*" onChange={handleOcrFileUpload} className="hidden" disabled={ocrLoading} />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Patient Full Name *</label>
                  <input
                    type="text"
                    required
                    value={rxPatientOverride.name}
                    onChange={(e) => setRxPatientOverride({ ...rxPatientOverride, name: e.target.value })}
                    placeholder="Patient Name"
                    className="admin-input text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Patient WhatsApp Phone</label>
                  <input
                    type="text"
                    value={rxPatientOverride.phone}
                    onChange={(e) => setRxPatientOverride({ ...rxPatientOverride, phone: e.target.value })}
                    placeholder="10-digit WhatsApp number"
                    className="admin-input text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Clinical Diagnosis *</label>
                <input
                  type="text"
                  value={rxDiagnosis}
                  onChange={(e) => setRxDiagnosis(e.target.value)}
                  placeholder="e.g. Acute Viral Bronchitis, Type 2 Diabetes, Gastritis"
                  className="admin-input text-xs font-medium"
                  required
                />
              </div>

              {/* Structured Medicines Grid */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-gray-700">℞ Prescribed Medicines</label>
                  <button
                    type="button"
                    onClick={() => setRxMedRows((prev) => [...prev, { ...EMPTY_MED }])}
                    className="text-blue-700 font-bold hover:underline cursor-pointer"
                  >
                    + Add Medicine Row
                  </button>
                </div>
                {rxMedRows.map((med, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center bg-gray-50 p-1.5 rounded border border-gray-200">
                    <input
                      className="col-span-4 admin-input py-1 text-xs"
                      placeholder="Medicine name"
                      value={med.name}
                      onChange={(e) => setRxMedRows((prev) => prev.map((m, i) => (i === idx ? { ...m, name: e.target.value } : m)))}
                    />
                    <input
                      className="col-span-2 admin-input py-1 text-xs"
                      placeholder="1 tab"
                      value={med.dosage}
                      onChange={(e) => setRxMedRows((prev) => prev.map((m, i) => (i === idx ? { ...m, dosage: e.target.value } : m)))}
                    />
                    <input
                      className="col-span-2 admin-input py-1 text-xs"
                      placeholder="1-0-1"
                      value={med.frequency}
                      onChange={(e) => setRxMedRows((prev) => prev.map((m, i) => (i === idx ? { ...m, frequency: e.target.value } : m)))}
                    />
                    <input
                      type="number"
                      min="1"
                      className="col-span-1 admin-input py-1 text-xs text-center"
                      title="Duration Days"
                      value={med.durationDays}
                      onChange={(e) => setRxMedRows((prev) => prev.map((m, i) => (i === idx ? { ...m, durationDays: e.target.value } : m)))}
                    />
                    <input
                      className="col-span-2 admin-input py-1 text-xs"
                      placeholder="After food"
                      value={med.instructions}
                      onChange={(e) => setRxMedRows((prev) => prev.map((m, i) => (i === idx ? { ...m, instructions: e.target.value } : m)))}
                    />
                    <button
                      type="button"
                      onClick={() => setRxMedRows((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 text-rose-700 font-bold text-center cursor-pointer"
                      title="Remove line"
                    >
                      <Trash2 className="w-3.5 h-3.5 mx-auto" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Recommended Lab Tests / X-Ray</label>
                  <input
                    type="text"
                    value={rxLabTests}
                    onChange={(e) => setRxLabTests(e.target.value)}
                    placeholder="e.g. CBC, Widal, Chest X-Ray PA"
                    className="admin-input text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-1">Next Follow-up Review</label>
                  <select
                    value={rxFollowupDays}
                    onChange={(e) => setRxFollowupDays(e.target.value)}
                    className="admin-input text-xs font-medium"
                  >
                    <option value={3}>After 3 Days</option>
                    <option value={5}>After 5 Days</option>
                    <option value={7}>After 7 Days (1 Week)</option>
                    <option value={10}>After 10 Days</option>
                    <option value={15}>After 15 Days</option>
                    <option value={30}>After 30 Days (1 Month)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Dietary &amp; Clinical Advice</label>
                <input
                  type="text"
                  value={rxAdvice}
                  onChange={(e) => setRxAdvice(e.target.value)}
                  placeholder="e.g. Drink warm water, avoid oily food, complete 5 days course"
                  className="admin-input text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-3 p-2.5 bg-blue-50 rounded-lg border border-blue-200 text-blue-900">
                <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                  <input type="checkbox" checked={rxSendWhatsApp} onChange={(e) => setRxSendWhatsApp(e.target.checked)} />
                  <Send className="w-3.5 h-3.5" />
                  <span>Send formatted Rx on WhatsApp</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-emerald-800">
                  <input type="checkbox" checked={rxIncludeVoice} onChange={(e) => setRxIncludeVoice(e.target.checked)} />
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Attach Hindi Audio Summary (TTS)</span>
                </label>
              </div>

              <div className="modal-footer-sticky flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setActiveConsultation(null)}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rxSubmitting}
                  className="btn-primary text-xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{rxSubmitting ? 'Saving...' : 'Save Rx & Print PDF'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
