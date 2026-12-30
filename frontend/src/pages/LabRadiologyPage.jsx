import React, { useState, useEffect } from 'react';
import { FlaskConical, Activity, Plus, RefreshCw, FileText, CheckCircle2, Clock, Upload, Send } from 'lucide-react';
import api from '../services/api';

export default function LabRadiologyPage() {
  const [activeTab, setActiveTab] = useState('lab_orders'); // 'lab_orders' | 'tests_catalog' | 'radiology'
  const [tests, setTests] = useState([]);
  const [labOrders, setLabOrders] = useState([]);
  const [radOrders, setRadOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  // New Lab Order Modal
  const [showLabOrderModal, setShowLabOrderModal] = useState(false);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [selectedTestId, setSelectedTestId] = useState('');
  const [doctorName, setDoctorName] = useState('Dr. Naseeb Ali');

  // Update Result Modal
  const [showResultModal, setShowResultModal] = useState(false);
  const [activeLabOrder, setActiveLabOrder] = useState(null);
  const [orderStatus, setOrderStatus] = useState('Completed');
  const [resultSummary, setResultSummary] = useState('');

  // New Radiology Order Modal
  const [showRadModal, setShowRadModal] = useState(false);
  const [radPatientName, setRadPatientName] = useState('');
  const [radPatientPhone, setRadPatientPhone] = useState('');
  const [scanType, setScanType] = useState('Digital Chest X-Ray PA View');
  const [radDoctor, setRadDoctor] = useState('Dr. M. S. Siddiqui');
  const [radFindings, setRadFindings] = useState('Clear lung fields, normal bony cage');

  const [submitting, setSubmitting] = useState(false);

  // Direct PDF / Image Report Upload & WhatsApp Delivery
  const [deliveries, setDeliveries] = useState([]);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadForm, setUploadForm] = useState({ patientName: '', phone: '', note: '', file: null });
  const [uploadingReport, setUploadingReport] = useState(false);
  const [resendingId, setResendingId] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [testsRes, labRes, radRes, delRes] = await Promise.all([
        api.get('/lab/tests'),
        api.get('/lab/orders'),
        api.get('/radiology/orders'),
        api.get('/reports/deliveries').catch(() => ({ data: { data: [] } }))
      ]);
      if (testsRes.data?.data) {
        setTests(testsRes.data.data);
        if (testsRes.data.data.length > 0 && !selectedTestId) {
          setSelectedTestId(testsRes.data.data[0].id);
        }
      }
      if (labRes.data?.data) setLabOrders(labRes.data.data);
      if (radRes.data?.data) setRadOrders(radRes.data.data);
      if (delRes.data?.data) setDeliveries(delRes.data.data);
    } catch (err) {
      console.warn('Failed to load lab data:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenUploadModal = (prefill = {}) => {
    setUploadForm({
      patientName: prefill.patient_name || '',
      phone: prefill.patient_phone || '',
      note: prefill.note || '',
      file: null
    });
    setShowUploadModal(true);
  };

  const handleUploadSendReport = async (e) => {
    e.preventDefault();
    if (!uploadForm.file) {
      alert('Please choose a PDF, JPG, or PNG file.');
      return;
    }
    if (!uploadForm.phone.trim()) {
      alert('Patient WhatsApp phone number is required.');
      return;
    }
    setUploadingReport(true);
    try {
      const fd = new FormData();
      fd.append('file', uploadForm.file);
      fd.append('patient_name', uploadForm.patientName.trim());
      fd.append('phone', uploadForm.phone.trim());
      fd.append('note', uploadForm.note.trim());
      const res = await api.post('/reports/upload-send', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      alert(res.data?.message || 'Report processed');
      setShowUploadModal(false);
      fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to upload & send report');
    } finally {
      setUploadingReport(false);
    }
  };

  const handleResendReport = async (deliveryId) => {
    setResendingId(deliveryId);
    try {
      const res = await api.post(`/reports/deliveries/${deliveryId}/resend`);
      alert(res.data?.message || 'Report resend updated');
      fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to resend report');
    } finally {
      setResendingId('');
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateLabOrder = async (e) => {
    e.preventDefault();
    if (!patientName.trim()) return;

    const testObj = tests.find(t => t.id === selectedTestId);
    setSubmitting(true);
    try {
      await api.post('/lab/orders', {
        patient_name: patientName.trim(),
        patient_phone: patientPhone.trim(),
        test_id: selectedTestId,
        test_name: testObj?.name || 'Pathology Test',
        doctor_name: doctorName
      });
      setShowLabOrderModal(false);
      setPatientName('');
      setPatientPhone('');
      fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to order lab test');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenResultModal = (order) => {
    setActiveLabOrder(order);
    setOrderStatus(order.status === 'Completed' ? 'Completed' : 'Report Ready');
    setResultSummary(order.result_summary || '');
    setShowResultModal(true);
  };

  const handleUpdateResultSubmit = async (e) => {
    e.preventDefault();
    if (!activeLabOrder) return;

    setSubmitting(true);
    try {
      await api.put(`/lab/orders/${activeLabOrder.id}`, {
        status: orderStatus,
        result_summary: resultSummary.trim()
      });
      setShowResultModal(false);
      fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update lab order');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateRadSubmit = async (e) => {
    e.preventDefault();
    if (!radPatientName.trim()) return;

    setSubmitting(true);
    try {
      await api.post('/radiology/orders', {
        patient_name: radPatientName.trim(),
        patient_phone: radPatientPhone.trim(),
        scan_type: scanType,
        doctor_name: radDoctor,
        findings: radFindings.trim()
      });
      setShowRadModal(false);
      setRadPatientName('');
      setRadPatientPhone('');
      fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to order radiology scan');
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
            <FlaskConical className="w-5 h-5 text-[#0f4c81]" />
            <span>Lab &amp; Radiology</span>
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Pathology tests, diagnostic panels, and digital X-Ray orders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={fetchData} className="btn-secondary text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button onClick={() => handleOpenUploadModal()} className="btn-secondary text-xs text-[#0f766e]">
            <Upload className="w-3.5 h-3.5" /> Upload &amp; Send Report
          </button>
          {activeTab === 'radiology' ? (
            <button onClick={() => setShowRadModal(true)} className="btn-primary text-xs">
              <Plus className="w-4 h-4" /> Order X-Ray
            </button>
          ) : (
            <button onClick={() => setShowLabOrderModal(true)} className="btn-primary text-xs">
              <Plus className="w-4 h-4" /> Order Lab Test
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 text-xs font-semibold">
        <button 
          onClick={() => setActiveTab('lab_orders')}
          className={`pb-2.5 px-4 border-b-2 transition-colors ${
            activeTab === 'lab_orders' ? 'border-[#0f4c81] text-[#0f4c81]' : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Pathology Lab Orders ({labOrders.length})
        </button>
        <button 
          onClick={() => setActiveTab('tests_catalog')}
          className={`pb-2.5 px-4 border-b-2 transition-colors ${
            activeTab === 'tests_catalog' ? 'border-[#0f4c81] text-[#0f4c81]' : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Tests Catalog ({tests.length})
        </button>
        <button 
          onClick={() => setActiveTab('radiology')}
          className={`pb-2.5 px-4 border-b-2 transition-colors ${
            activeTab === 'radiology' ? 'border-[#0f4c81] text-[#0f4c81]' : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          X-Ray / Radiology ({radOrders.length})
        </button>
        <button 
          onClick={() => setActiveTab('deliveries')}
          className={`pb-2.5 px-4 border-b-2 transition-colors ${
            activeTab === 'deliveries' ? 'border-[#0f4c81] text-[#0f4c81]' : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Sent Reports ({deliveries.length})
        </button>
      </div>

      {/* Tab 1: Pathology Lab Orders */}
      {activeTab === 'lab_orders' && (
        <div className="admin-card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-100 text-gray-700 font-bold uppercase text-[11px] border-b border-gray-200">
                <tr>
                  <th className="py-2.5 px-3">Order No</th>
                  <th className="py-2.5 px-3">Patient Name</th>
                  <th className="py-2.5 px-3">Test Name</th>
                  <th className="py-2.5 px-3">Doctor</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Result Findings</th>
                  <th className="py-2.5 px-3">Ordered Date</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 text-gray-800">
                {labOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-gray-500 italic">No lab orders logged.</td>
                  </tr>
                ) : (
                  labOrders.map(lo => {
                    const isDone = lo.status === 'Completed' || lo.status === 'Report Ready';
                    return (
                      <tr key={lo.id} className="hover:bg-gray-50/75 transition-colors">
                        <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">{lo.order_no}</td>
                        <td className="py-2.5 px-3 font-semibold text-gray-900">
                          {lo.patient_name}
                          {lo.patient_phone && <div className="text-[10px] text-gray-400 font-normal">{lo.patient_phone}</div>}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-gray-900">{lo.test_name}</td>
                        <td className="py-2.5 px-3 text-gray-600">{lo.doctor_name || 'Dr. Naseeb Ali'}</td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            isDone ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {lo.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-gray-700 max-w-[220px] truncate" title={lo.result_summary}>
                          {lo.result_summary || 'Awaiting lab analysis'}
                        </td>
                        <td className="py-2.5 px-3 text-gray-500 text-[11px]">
                          {new Date(lo.ordered_at).toLocaleDateString()}
                        </td>
                        <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                          <button 
                            onClick={() => handleOpenResultModal(lo)}
                            className="px-2 py-1 rounded text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300"
                          >
                            Update Findings
                          </button>
                          <button
                            onClick={() => handleOpenUploadModal({ patient_name: lo.patient_name, patient_phone: lo.patient_phone, note: lo.test_name })}
                            className="px-2 py-1 rounded text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-[#0f766e] border border-emerald-200"
                          >
                            Upload &amp; Send Report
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
      )}

      {/* Tab 2: Diagnostic Tests Catalog */}
      {activeTab === 'tests_catalog' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {tests.map(t => (
            <div key={t.id} className="admin-card hover:border-indigo-300 transition-colors">
              <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                <span className="font-mono font-bold text-xs text-indigo-700">{t.code}</span>
                <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 text-[10px] font-semibold">{t.category}</span>
              </div>
              <h4 className="font-bold text-xs text-gray-900 mt-2 min-h-[32px]">{t.name}</h4>
              <div className="mt-2 text-xs space-y-1 text-gray-600 border-t border-gray-100 pt-2">
                <div className="flex justify-between"><span>Sample:</span><strong>{t.sample_type}</strong></div>
                <div className="flex justify-between"><span>Turnaround:</span><span>{t.turnaround_hours} Hours</span></div>
                <div className="flex justify-between text-indigo-900 font-bold text-sm pt-1">
                  <span>Price:</span><span>₹{t.price}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: Digital X-Ray / Radiology Orders */}
      {activeTab === 'radiology' && (
        <div className="admin-card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-100 text-gray-700 font-bold uppercase text-[11px] border-b border-gray-200">
                <tr>
                  <th className="py-2.5 px-3">Order No</th>
                  <th className="py-2.5 px-3">Patient Name</th>
                  <th className="py-2.5 px-3">Scan Type</th>
                  <th className="py-2.5 px-3">Referring Doctor</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Radiology Findings</th>
                  <th className="py-2.5 px-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 text-gray-800">
                {radOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-gray-500 italic">No digital X-Ray orders logged.</td>
                  </tr>
                ) : (
                  radOrders.map(ro => (
                    <tr key={ro.id} className="hover:bg-gray-50/75 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">{ro.order_no}</td>
                      <td className="py-2.5 px-3 font-semibold text-gray-900">
                        {ro.patient_name}
                        {ro.patient_phone && <div className="text-[10px] text-gray-400 font-normal">{ro.patient_phone}</div>}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-gray-900">{ro.scan_type}</td>
                      <td className="py-2.5 px-3 text-gray-600">{ro.doctor_name || 'Dr. M. S. Siddiqui'}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-800 font-bold text-[10px]">
                          {ro.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-gray-700">{ro.findings || 'Normal study'}</td>
                      <td className="py-2.5 px-3 text-gray-500 text-[11px]">
                        {new Date(ro.ordered_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Place Lab Order Modal */}
      {showLabOrderModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="font-bold text-base text-gray-900">Order Pathology Test</h3>
              <button onClick={() => setShowLabOrderModal(false)} className="text-gray-400 hover:text-gray-600 font-bold text-lg">&times;</button>
            </div>

            <form onSubmit={handleCreateLabOrder} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Patient Full Name *</label>
                <input 
                  type="text" 
                  required 
                  placeholder="e.g. Ramesh Yadav"
                  value={patientName} 
                  onChange={e => setPatientName(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Contact Phone</label>
                <input 
                  type="text" 
                  placeholder="e.g. +91 98123 45678"
                  value={patientPhone} 
                  onChange={e => setPatientPhone(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Select Diagnostic Test *</label>
                <select 
                  value={selectedTestId} 
                  onChange={e => setSelectedTestId(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white font-medium"
                >
                  {tests.map(t => (
                    <option key={t.id} value={t.id}>{t.name} (₹{t.price})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Prescribing Doctor</label>
                <input 
                  type="text" 
                  value={doctorName} 
                  onChange={e => setDoctorName(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-gray-200">
                <button type="button" onClick={() => setShowLabOrderModal(false)} className="px-3 py-1.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-100 font-medium">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50">
                  {submitting ? 'Placing...' : 'Place Lab Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Findings Modal */}
      {showResultModal && activeLabOrder && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="font-bold text-base text-gray-900">
                Update Findings: {activeLabOrder.order_no}
              </h3>
              <button onClick={() => setShowResultModal(false)} className="text-gray-400 hover:text-gray-600 font-bold text-lg">&times;</button>
            </div>

            <form onSubmit={handleUpdateResultSubmit} className="space-y-3 mt-4 text-xs">
              <div className="p-2 bg-gray-50 border border-gray-200 rounded text-xs">
                <p>Patient: <strong className="text-gray-900">{activeLabOrder.patient_name}</strong></p>
                <p>Test: <strong>{activeLabOrder.test_name}</strong></p>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Order Status</label>
                <select 
                  value={orderStatus} 
                  onChange={e => setOrderStatus(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white font-semibold"
                >
                  <option value="Sample Collected">Sample Collected</option>
                  <option value="Processing">Processing</option>
                  <option value="Report Ready">Report Ready</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Laboratory Findings & Result Summary *</label>
                <textarea 
                  rows={3} 
                  required
                  placeholder="e.g. Hb: 13.5 g/dL, Platelets: 2.1 Lac, TLC: 8200"
                  value={resultSummary} 
                  onChange={e => setResultSummary(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs"
                ></textarea>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-gray-200">
                <button type="button" onClick={() => setShowResultModal(false)} className="px-3 py-1.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-100 font-medium">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50">
                  {submitting ? 'Saving...' : 'Save Findings'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Order Radiology Modal */}
      {showRadModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="font-bold text-base text-gray-900">Order Digital Radiology Scan</h3>
              <button onClick={() => setShowRadModal(false)} className="text-gray-400 hover:text-gray-600 font-bold text-lg">&times;</button>
            </div>

            <form onSubmit={handleCreateRadSubmit} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Patient Full Name *</label>
                <input 
                  type="text" 
                  required 
                  placeholder="e.g. Anand Mishra"
                  value={radPatientName} 
                  onChange={e => setRadPatientName(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Contact Phone</label>
                <input 
                  type="text" 
                  placeholder="e.g. +91 98123 45678"
                  value={radPatientPhone} 
                  onChange={e => setRadPatientPhone(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">X-Ray Scan View *</label>
                <select 
                  value={scanType} 
                  onChange={e => setScanType(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="Digital Chest X-Ray PA View">Digital Chest X-Ray PA View</option>
                  <option value="Knee Joint X-Ray AP/LAT">Knee Joint X-Ray AP/LAT</option>
                  <option value="Abdomen Erect / Supine X-Ray">Abdomen Erect / Supine X-Ray</option>
                  <option value="Spine Cervical / Lumbar AP/LAT">Spine Cervical / Lumbar AP/LAT</option>
                  <option value="Pelvis with Both Hips X-Ray">Pelvis with Both Hips X-Ray</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Radiology Findings / Impressions</label>
                <textarea 
                  rows={2} 
                  value={radFindings} 
                  onChange={e => setRadFindings(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs"
                ></textarea>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-gray-200">
                <button type="button" onClick={() => setShowRadModal(false)} className="px-3 py-1.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-100 font-medium">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50">
                  {submitting ? 'Submitting...' : 'Save Scan Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Tab 4: Report Delivery Logs */}
      {activeTab === 'deliveries' && (
        <div className="admin-card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="admin-table text-xs">
              <thead>
                <tr>
                  <th>File Name</th>
                  <th>Phone</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Sent At</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      No reports uploaded &amp; sent yet. Click &quot;Upload &amp; Send Report&quot; to share PDF/Image reports on WhatsApp.
                    </td>
                  </tr>
                ) : (
                  deliveries.map((d) => (
                    <tr key={d.id}>
                      <td className="font-semibold text-slate-900">{d.file_name}</td>
                      <td className="font-mono text-slate-700">{d.phone}</td>
                      <td className="text-slate-600">{d.mime_type}</td>
                      <td>
                        <span className={`badge ${
                          d.sent_status === 'sent' ? 'badge-success' : d.sent_status === 'queued' ? 'badge-warning' : 'badge-danger'
                        }`}>
                          {(d.sent_status || 'queued').toUpperCase()}
                        </span>
                      </td>
                      <td className="text-slate-600">{d.sent_at || d.created_at || '-'}</td>
                      <td>
                        <button
                          type="button"
                          disabled={resendingId === d.id}
                          onClick={() => handleResendReport(d.id)}
                          className="btn-secondary py-1 px-2 text-xs"
                        >
                          <Send className="w-3 h-3" /> {resendingId === d.id ? 'Sending...' : 'Resend'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Upload & Send Report Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <Upload className="w-4 h-4 text-[#0f766e]" /> Upload &amp; Send Lab / Rx Report
              </h3>
              <button type="button" onClick={() => setShowUploadModal(false)} className="text-slate-500 font-bold text-lg">&times;</button>
            </div>
            <form onSubmit={handleUploadSendReport} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Patient Name</label>
                <input
                  type="text"
                  value={uploadForm.patientName}
                  onChange={(e) => setUploadForm({ ...uploadForm, patientName: e.target.value })}
                  placeholder="e.g. Ramesh Yadav"
                  className="admin-input"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">WhatsApp Phone Number *</label>
                <input
                  type="text"
                  required
                  value={uploadForm.phone}
                  onChange={(e) => setUploadForm({ ...uploadForm, phone: e.target.value })}
                  placeholder="e.g. 9876543210"
                  className="admin-input font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Report File (PDF, JPG, PNG - max 15 MB) *</label>
                <input
                  type="file"
                  required
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setUploadForm({ ...uploadForm, file: e.target.files?.[0] || null })}
                  className="admin-input"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Optional Note for Patient</label>
                <input
                  type="text"
                  value={uploadForm.note}
                  onChange={(e) => setUploadForm({ ...uploadForm, note: e.target.value })}
                  placeholder="e.g. CBC Blood Report"
                  className="admin-input"
                />
              </div>
              <div className="modal-footer-sticky flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowUploadModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={uploadingReport} className="btn-primary">
                  <Send className="w-3.5 h-3.5" /> {uploadingReport ? 'Sending...' : 'Confirm & Send on WhatsApp'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
