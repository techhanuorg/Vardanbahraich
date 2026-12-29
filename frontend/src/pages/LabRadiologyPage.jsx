import React, { useState, useEffect } from 'react';
import { FlaskConical, Activity, Plus, RefreshCw, FileText, CheckCircle2, Clock } from 'lucide-react';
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

  const fetchData = async () => {
    setLoading(true);
    try {
      const [testsRes, labRes, radRes] = await Promise.all([
        api.get('/lab/tests'),
        api.get('/lab/orders'),
        api.get('/radiology/orders')
      ]);
      if (testsRes.data?.data) {
        setTests(testsRes.data.data);
        if (testsRes.data.data.length > 0 && !selectedTestId) {
          setSelectedTestId(testsRes.data.data[0].id);
        }
      }
      if (labRes.data?.data) setLabOrders(labRes.data.data);
      if (radRes.data?.data) setRadOrders(radRes.data.data);
    } catch (err) {
      console.warn('Failed to load lab data:', err.message);
    } finally {
      setLoading(false);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#e5e7eb]">
        <div>
          <h2 className="text-xl font-bold text-[#111827] flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-indigo-600" />
            Pathology Lab & Digital Radiology
          </h2>
          <p className="text-xs text-[#6b7280] mt-0.5">
            24x7 in-house pathology blood tests, diagnostic panels, and digital X-Ray imaging.
          </p>
        </div>

        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button onClick={fetchData} className="btn-secondary text-xs flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          {activeTab === 'radiology' ? (
            <button 
              onClick={() => setShowRadModal(true)}
              className="px-3 py-1.5 rounded-md bg-indigo-600 text-white font-semibold text-xs hover:bg-indigo-700 flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-4 h-4" /> Order X-Ray Scan
            </button>
          ) : (
            <button 
              onClick={() => setShowLabOrderModal(true)}
              className="px-3 py-1.5 rounded-md bg-indigo-600 text-white font-semibold text-xs hover:bg-indigo-700 flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-4 h-4" /> Place Lab Test Order
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 text-xs font-semibold">
        <button 
          onClick={() => setActiveTab('lab_orders')}
          className={`pb-2.5 px-4 border-b-2 transition-colors ${
            activeTab === 'lab_orders' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Pathology Lab Orders ({labOrders.length})
        </button>
        <button 
          onClick={() => setActiveTab('tests_catalog')}
          className={`pb-2.5 px-4 border-b-2 transition-colors ${
            activeTab === 'tests_catalog' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Diagnostic Tests Catalog ({tests.length})
        </button>
        <button 
          onClick={() => setActiveTab('radiology')}
          className={`pb-2.5 px-4 border-b-2 transition-colors ${
            activeTab === 'radiology' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Digital X-Ray / Radiology ({radOrders.length})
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
                        <td className="py-2.5 px-3 text-right">
                          <button 
                            onClick={() => handleOpenResultModal(lo)}
                            className="px-2 py-1 rounded text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300"
                          >
                            Update Findings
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
    </div>
  );
}
