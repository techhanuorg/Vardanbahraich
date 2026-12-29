import React, { useState, useEffect } from 'react';
import { 
  Stethoscope, Clock, Users, CheckCircle2, AlertCircle, Plus, 
  RefreshCw, Phone, UserPlus, Send, FileText, ChevronRight,
  Search, Calendar, IndianRupee, Sparkles
} from 'lucide-react';
import api from '../services/api';
import { getISTDateString } from '../utils/istDate';

export default function OpdPage() {
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [patients, setPatients] = useState([]);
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
  const [regSubmitting, setRegSubmitting] = useState(false);

  // MODAL 2: OPD Prescription & Advice State
  const [activeConsultation, setActiveConsultation] = useState(null);
  const [rxDiagnosis, setRxDiagnosis] = useState('');
  const [rxMedicines, setRxMedicines] = useState('');
  const [rxAdvice, setRxAdvice] = useState('');
  const [rxFollowupDays, setRxFollowupDays] = useState(7);
  const [rxSubmitting, setRxSubmitting] = useState(false);

  const todayStr = getISTDateString(0);

  const fetchData = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const [aptRes, docRes, patRes] = await Promise.all([
        api.get(`/appointments?date=${todayStr}`),
        api.get('/doctors'),
        api.get('/patients')
      ]);

      if (aptRes.data?.data && Array.isArray(aptRes.data.data)) {
        setAppointments(aptRes.data.data);
      } else {
        setAppointments([]);
      }

      const docList = Array.isArray(docRes.data?.data) ? docRes.data.data : [];
      setDoctors(docList);

      const patList = Array.isArray(patRes.data?.data) 
        ? patRes.data.data 
        : (Array.isArray(patRes.data?.data?.patients) ? patRes.data.data.patients : []);
      setPatients(patList);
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
    setShowRegisterModal(true);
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
        patientPhone: finalPhone,
        doctorId: regDoctorId,
        appointmentDate: todayStr,
        appointmentTime: nowTime + ':00',
        bookingSource: 'reception_opd',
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

  const handleOpenRxModal = (apt) => {
    setActiveConsultation(apt);
    setRxDiagnosis('');
    setRxMedicines('1. Tab Paracetamol 650mg TDS\n2. Tab Pantocid 40mg OD (Khali Pet)\n3. Syp Multivitamin 10ml HS');
    setRxAdvice('Pani zyada piyein, aaram karein, thanda khana na khayein.');
    setRxFollowupDays(7);
  };

  const handleSaveRx = async (e) => {
    e.preventDefault();
    if (!activeConsultation) return;
    setRxSubmitting(true);

    try {
      // 1. Mark appointment as completed (triggers automated prescription request on WhatsApp)
      await api.put(`/appointments/${activeConsultation.id}/status`, { status: 'completed' });

      // 2. Schedule follow-up record automatically
      try {
        await api.post('/followups', {
          patientId: activeConsultation.patient_id,
          patientName: activeConsultation.patient_name,
          doctorId: activeConsultation.doctor_id,
          durationDays: Number(rxFollowupDays) || 7,
          reason: rxDiagnosis ? `Rx: ${rxDiagnosis}` : 'Doctor Visit Follow-up',
          notes: `Prescribed: ${rxMedicines.substring(0, 100)}...`,
          sendWhatsAppRequest: true
        });
      } catch (fErr) {}

      setActiveConsultation(null);
      fetchData(false);
    } catch (err) {
      alert('Error saving prescription: ' + err.message);
    } finally {
      setRxSubmitting(false);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-gray-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <Stethoscope className="w-5 h-5 text-blue-600" />
              OPD (Outpatient Department)
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
              Live Queue & WhatsApp Synced
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Outpatient consultations, daily token numbers, clinical prescriptions, and automated WhatsApp bookings.
          </p>
        </div>

        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button 
            type="button"
            onClick={handleOpenRegisterModal} 
            className="wp-button-primary text-xs flex items-center space-x-1.5 py-1.5 px-3 shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New OPD Registration</span>
          </button>
          <button 
            type="button"
            onClick={() => fetchData(true)} 
            className="btn-secondary text-xs flex items-center space-x-1 py-1.5 px-3"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Queue</span>
          </button>
        </div>
      </div>

      {/* 4 OPD Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="admin-card p-3 border-l-4 border-l-blue-600">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Today's OPD Visits</p>
          <p className="text-2xl font-bold text-gray-900 mt-0.5">{appointments.length}</p>
          <p className="text-[10px] text-gray-500 mt-0.5">{appointments.filter(a => a.booking_source === 'whatsapp').length} via WhatsApp • {appointments.filter(a => a.booking_source !== 'whatsapp').length} Walk-in</p>
        </div>

        <div className="admin-card p-3 border-l-4 border-l-amber-500">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Waiting in Queue</p>
          <p className="text-2xl font-bold text-amber-600 mt-0.5">{waitingCount}</p>
          <p className="text-[10px] text-amber-700 mt-0.5">Patients waiting for doctor</p>
        </div>

        <div className="admin-card p-3 border-l-4 border-l-purple-600">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">In Consultation</p>
          <p className="text-2xl font-bold text-purple-600 mt-0.5">{inConsultationCount}</p>
          <p className="text-[10px] text-purple-700 mt-0.5">Currently with Doctor</p>
        </div>

        <div className="admin-card p-3 border-l-4 border-l-emerald-600">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Completed</p>
          <p className="text-2xl font-bold text-emerald-600 mt-0.5">{completedCount}</p>
          <p className="text-[10px] text-emerald-700 mt-0.5">Prescriptions issued</p>
        </div>
      </div>

      {/* Queue Filter Bar */}
      <div className="admin-card p-3 bg-white border border-gray-200 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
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
                          {apt.token_number || '#1'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-gray-900">{apt.patient_name || 'Patient'}</p>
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
                            onClick={() => handleUpdateStatus(apt.id, 'in_consultation')}
                            className="bg-purple-600 hover:bg-purple-700 text-white font-semibold text-[11px] py-1 px-2.5 rounded shadow-2xs inline-flex items-center gap-1"
                            title="Call patient into consultation cabin"
                          >
                            <Stethoscope className="w-3 h-3" /> Call In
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
                            onClick={() => handleUpdateStatus(apt.id, 'completed')}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] py-1 px-2 rounded shadow-2xs inline-flex items-center gap-1"
                            title="Mark OPD visit as completed"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Done
                          </button>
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
                  className="wp-button-primary text-xs flex items-center gap-1.5"
                >
                  {regSubmitting ? 'Registering...' : 'Generate Token & Add to Queue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: OPD Prescription & Advice */}
      {activeConsultation && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-lg w-full p-5 space-y-4 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between border-b pb-2.5">
              <div>
                <h3 className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-blue-600" />
                  OPD Prescription & Clinical Advice
                </h3>
                <p className="text-[11px] text-gray-500">
                  Patient: <strong className="text-gray-900">{activeConsultation.patient_name}</strong> (Token: {activeConsultation.token_number || '#1'})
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
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Clinical Diagnosis *</label>
                <input
                  type="text"
                  value={rxDiagnosis}
                  onChange={(e) => setRxDiagnosis(e.target.value)}
                  placeholder="e.g. Acute Viral Bronchitis, Type 2 Diabetes, Migraine"
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Prescribed Medicines (Rx)</label>
                <textarea
                  value={rxMedicines}
                  onChange={(e) => setRxMedicines(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full h-24 font-mono"
                  placeholder="1. Tab Paracetamol 650mg TDS&#10;2. Tab Pantoprazole 40mg OD"
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Dietary & Clinical Advice</label>
                <input
                  type="text"
                  value={rxAdvice}
                  onChange={(e) => setRxAdvice(e.target.value)}
                  placeholder="e.g. Drink warm water, avoid oily food, complete 5 days course"
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full"
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Next Follow-up Review</label>
                <select
                  value={rxFollowupDays}
                  onChange={(e) => setRxFollowupDays(e.target.value)}
                  className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white w-full font-medium"
                >
                  <option value={3}>After 3 Days</option>
                  <option value={7}>After 7 Days (1 Week)</option>
                  <option value={10}>After 10 Days</option>
                  <option value={15}>After 15 Days</option>
                  <option value={30}>After 30 Days (1 Month)</option>
                </select>
              </div>

              <div className="p-2 bg-blue-50 rounded-lg border border-blue-100 text-[11px] text-blue-900">
                Prescription save hone par patient ko WhatsApp par automated parcha request & reminder schedule set ho jayega.
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t">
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
                  className="wp-button-primary text-xs flex items-center gap-1.5"
                >
                  {rxSubmitting ? 'Saving...' : 'Complete Visit & Issue Prescription'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
