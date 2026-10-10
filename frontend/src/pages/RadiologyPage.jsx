import React, { useState, useEffect } from 'react';
import { Activity, Plus, RefreshCw, X, Eye, FileText, CheckCircle2 } from 'lucide-react';
import api from '../services/api';

export default function RadiologyPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showFindingsModal, setShowFindingsModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);

  // Forms
  const [orderForm, setOrderForm] = useState({
    patient_name: '',
    patient_phone: '',
    scan_type: 'Digital Chest X-Ray (PA View)',
    doctor_name: 'Dr. Amit Sharma'
  });
  const [findingsText, setFindingsText] = useState('');
  const [statusVal, setStatusVal] = useState('Completed');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  const fetchRadiologyOrders = async () => {
    setLoading(true);
    try {
      const res = await api.get('/radiology/orders');
      if (res.data?.data) {
        setOrders(res.data.data);
      }
    } catch (err) {
      console.warn('Failed to fetch radiology orders:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRadiologyOrders();
  }, []);

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    if (!orderForm.patient_name.trim()) return;

    setSubmitting(true);
    try {
      const res = await api.post('/radiology/orders', orderForm);
      setMessage({ type: 'success', text: res.data?.message || 'Radiology scan order scheduled' });
      setShowOrderModal(false);
      setOrderForm({
        patient_name: '',
        patient_phone: '',
        scan_type: 'Digital Chest X-Ray (PA View)',
        doctor_name: 'Dr. Amit Sharma'
      });
      fetchRadiologyOrders();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Order scheduling failed' });
    } finally {
      setSubmitting(false);
      setTimeout(() => setMessage(null), 5000);
    }
  };

  const handleUpdateFindings = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;

    setSubmitting(true);
    try {
      const res = await api.put(`/radiology/orders/${selectedOrder.id}`, {
        status: statusVal,
        findings: findingsText
      });
      setMessage({ type: 'success', text: res.data?.message || 'Radiology findings updated' });
      setShowFindingsModal(false);
      fetchRadiologyOrders();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Update failed' });
    } finally {
      setSubmitting(false);
      setTimeout(() => setMessage(null), 5000);
    }
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#e5e7eb] gap-2">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Digital X-Ray & Imaging Unit</h2>
          <p className="text-xs text-gray-500">24x7 Digital Radiography, 12-Lead ECG scans & radiological diagnosis reports.</p>
        </div>

        <div className="flex items-center space-x-2">
          <button onClick={fetchRadiologyOrders} className="btn-secondary text-xs flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            onClick={() => setShowOrderModal(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-1.5 px-3 rounded-lg text-xs flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> + Schedule Scan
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

      {/* Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500 uppercase">Total Scans Performed</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{orders.length}</p>
          <p className="text-[11px] text-gray-500">Digital X-Ray & ECG</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500 uppercase">Digital Radiographer On Duty</p>
          <p className="text-base font-bold text-gray-900 mt-1.5">Mahesh Kumar</p>
          <p className="text-[11px] text-emerald-600 font-medium">Digital Suite Active</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500 uppercase">Emergency Availability</p>
          <p className="text-base font-bold text-gray-900 mt-1.5">24x7 Portable & Unit Ready</p>
          <p className="text-[11px] text-blue-600 font-medium">Immediate Trauma Reporting</p>
        </div>
      </div>

      {/* Scan Orders Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-2xs">
        <div className="p-3.5 border-b border-gray-200 bg-gray-50/70 flex items-center justify-between">
          <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Imaging Log & Radiological Findings</h3>
          <span className="text-xs text-gray-500 font-medium">Showing {orders.length} scans</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-500 border-b border-gray-200 font-semibold">
              <tr>
                <th className="py-2.5 px-4">Scan Code</th>
                <th className="py-2.5 px-4">Patient Name</th>
                <th className="py-2.5 px-4">Scan Procedure</th>
                <th className="py-2.5 px-4">Referring Doctor</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Radiologist / MO Findings</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-gray-400">
                    No radiology orders recorded.
                  </td>
                </tr>
              ) : (
                orders.map(o => (
                  <tr key={o.id} className="hover:bg-gray-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-blue-700">
                      {o.order_no}
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900">
                      {o.patient_name}
                      {o.patient_phone && <span className="block text-[11px] font-normal text-gray-500">📞 {o.patient_phone}</span>}
                    </td>
                    <td className="py-3 px-4 text-gray-900 font-semibold">
                      {o.scan_type}
                    </td>
                    <td className="py-3 px-4 text-gray-700">
                      {o.doctor_name || 'Dr. Amit Sharma'}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        o.status === 'Completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {o.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 max-w-sm text-gray-700 font-medium truncate">
                      {o.findings || 'Awaiting radiologist examination'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => {
                          setSelectedOrder(o);
                          setStatusVal(o.status || 'Completed');
                          setFindingsText(o.findings || '');
                          setShowFindingsModal(true);
                        }}
                        className="px-2.5 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold text-[10px] border border-blue-200"
                      >
                        Enter Findings
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Schedule Scan Modal */}
      {showOrderModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-5 border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">Schedule Imaging Scan</h3>
              <button onClick={() => setShowOrderModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Patient Name *</label>
                <input
                  type="text"
                  required
                  placeholder="Enter Patient Full Name"
                  value={orderForm.patient_name}
                  onChange={(e) => setOrderForm({ ...orderForm, patient_name: e.target.value })}
                  className="admin-input w-full py-2 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Mobile Number</label>
                <input
                  type="tel"
                  placeholder="e.g. 9876501001"
                  value={orderForm.patient_phone}
                  onChange={(e) => setOrderForm({ ...orderForm, patient_phone: e.target.value })}
                  className="admin-input w-full py-2 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Procedure / Scan Type *</label>
                <select
                  value={orderForm.scan_type}
                  onChange={(e) => setOrderForm({ ...orderForm, scan_type: e.target.value })}
                  className="admin-input w-full py-2 text-xs font-semibold"
                >
                  <option value="Digital Chest X-Ray (PA View)">Digital Chest X-Ray (PA View)</option>
                  <option value="Left Forearm X-Ray (AP & Lat View)">Left Forearm X-Ray (AP & Lat View)</option>
                  <option value="Right Forearm / Arm X-Ray">Right Forearm / Arm X-Ray</option>
                  <option value="Knee Joint Digital X-Ray">Knee Joint Digital X-Ray</option>
                  <option value="Abdomen Plain Erect X-Ray">Abdomen Plain Erect X-Ray</option>
                  <option value="12-Lead Digital ECG">12-Lead Digital ECG</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Referring Doctor</label>
                <select
                  value={orderForm.doctor_name}
                  onChange={(e) => setOrderForm({ ...orderForm, doctor_name: e.target.value })}
                  className="admin-input w-full py-2 text-xs"
                >
                  <option value="Dr. Amit Sharma">Dr. Amit Sharma (General Medicine)</option>
                  <option value="Dr. Raj Kumar">Dr. Raj Kumar (Emergency MO)</option>
                  <option value="Dr. Neha Verma">Dr. Neha Verma (Neurology)</option>
                  <option value="Dr. Priya Gupta">Dr. Priya Gupta (Pediatrics)</option>
                </select>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end space-x-2">
                <button type="button" onClick={() => setShowOrderModal(false)} className="btn-secondary text-xs">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg text-xs disabled:opacity-50 shadow-2xs"
                >
                  {submitting ? 'Scheduling...' : 'Schedule Scan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Enter Findings Modal */}
      {showFindingsModal && selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-5 border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div>
                <h3 className="text-base font-bold text-gray-900">Radiology Report: {selectedOrder.order_no}</h3>
                <p className="text-xs text-gray-500">{selectedOrder.patient_name} • {selectedOrder.scan_type}</p>
              </div>
              <button onClick={() => setShowFindingsModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateFindings} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Status</label>
                <select
                  value={statusVal}
                  onChange={(e) => setStatusVal(e.target.value)}
                  className="admin-input w-full py-2 text-xs"
                >
                  <option value="Scheduled">Scheduled</option>
                  <option value="Completed">Completed (Findings Recorded)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Radiological Findings & Impression *</label>
                <textarea
                  rows="4"
                  required
                  placeholder="e.g. Bilateral lower zone bronchopneumonic consolidation infiltrates noted. Heart size normal."
                  value={findingsText}
                  onChange={(e) => setFindingsText(e.target.value)}
                  className="admin-input w-full py-2 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end space-x-2">
                <button type="button" onClick={() => setShowFindingsModal(false)} className="btn-secondary text-xs">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2 px-4 rounded-lg text-xs disabled:opacity-50 shadow-2xs"
                >
                  {submitting ? 'Saving...' : 'Save & Publish Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
