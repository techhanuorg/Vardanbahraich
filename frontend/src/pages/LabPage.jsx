import React, { useState, useEffect } from 'react';
import { TestTube2, Plus, RefreshCw, X, CheckCircle2, Clock, Search, FileText } from 'lucide-react';
import api from '../services/api';

export default function LabPage() {
  const [tests, setTests] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);

  // Forms
  const [orderForm, setOrderForm] = useState({
    patient_name: '',
    patient_phone: '',
    test_id: '',
    doctor_name: 'Dr. Amit Sharma'
  });
  const [resultSummary, setResultSummary] = useState('');
  const [resultStatus, setResultStatus] = useState('Completed');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  const fetchLabData = async () => {
    setLoading(true);
    try {
      const [testRes, orderRes] = await Promise.all([
        api.get('/lab/tests'),
        api.get('/lab/orders')
      ]);
      if (testRes.data?.data) setTests(testRes.data.data);
      if (orderRes.data?.data) setOrders(orderRes.data.data);
    } catch (err) {
      console.warn('Failed to fetch lab data:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLabData();
  }, []);

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    if (!orderForm.patient_name || !orderForm.test_id) return;

    const matchedTest = tests.find(t => t.id === orderForm.test_id);
    setSubmitting(true);
    try {
      const res = await api.post('/lab/orders', {
        ...orderForm,
        test_name: matchedTest?.name || 'Pathology Test'
      });
      setMessage({ type: 'success', text: res.data?.message || 'Lab test order registered' });
      setShowOrderModal(false);
      setOrderForm({
        patient_name: '',
        patient_phone: '',
        test_id: '',
        doctor_name: 'Dr. Amit Sharma'
      });
      fetchLabData();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Order registration failed' });
    } finally {
      setSubmitting(false);
      setTimeout(() => setMessage(null), 5000);
    }
  };

  const handleUpdateResult = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;

    setSubmitting(true);
    try {
      const res = await api.put(`/lab/orders/${selectedOrder.id}`, {
        status: resultStatus,
        result_summary: resultSummary
      });
      setMessage({ type: 'success', text: res.data?.message || 'Test report updated' });
      setShowResultModal(false);
      fetchLabData();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Report update failed' });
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
          <h2 className="text-xl font-bold text-gray-900">Pathology Laboratory & Diagnostics</h2>
          <p className="text-xs text-gray-500">In-house biochemistry, hematology, serology test directory & electronic lab reports.</p>
        </div>

        <div className="flex items-center space-x-2">
          <button onClick={fetchLabData} className="btn-secondary text-xs flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            onClick={() => {
              if (tests.length > 0) setOrderForm(f => ({ ...f, test_id: tests[0].id }));
              setShowOrderModal(true);
            }}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-1.5 px-3 rounded-lg text-xs flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> + Order Lab Test
          </button>
        </div>
      </div>

      {/* Notification Banner */}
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

      {/* Tests Directory Bar */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-2xs">
        <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-2.5">Available In-House Test Catalogue</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {tests.map(t => (
            <div key={t.id} className="p-2.5 rounded-lg border border-gray-100 bg-gray-50/60 flex flex-col justify-between">
              <div>
                <p className="font-bold text-gray-900 text-xs truncate">{t.name}</p>
                <p className="text-[11px] text-gray-500">{t.category} • {t.sample_type}</p>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs">
                <span className="font-bold text-blue-600 font-mono">₹{t.price}</span>
                <span className="text-[10px] text-gray-400">⏱ {t.turnaround_hours}h TAT</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Lab Orders Queue Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-2xs">
        <div className="p-3.5 border-b border-gray-200 bg-gray-50/70 flex items-center justify-between">
          <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Diagnostic Orders & Reports Queue</h3>
          <span className="text-xs text-gray-500 font-medium">Showing {orders.length} orders</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-500 border-b border-gray-200 font-semibold">
              <tr>
                <th className="py-2.5 px-4">Order #</th>
                <th className="py-2.5 px-4">Patient Name</th>
                <th className="py-2.5 px-4">Test Name</th>
                <th className="py-2.5 px-4">Ordering Doctor</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Result / Findings</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-gray-400">
                    No lab orders currently queued.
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
                      {o.test_name}
                    </td>
                    <td className="py-3 px-4 text-gray-700">
                      {o.doctor_name || 'Dr. Amit Sharma'}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        o.status === 'Completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : (o.status === 'Processing' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800')
                      }`}>
                        {o.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 max-w-xs text-gray-700 font-medium truncate">
                      {o.result_summary || 'Awaiting lab technician entry'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => {
                          setSelectedOrder(o);
                          setResultStatus(o.status || 'Completed');
                          setResultSummary(o.result_summary || '');
                          setShowResultModal(true);
                        }}
                        className="px-2.5 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold text-[10px] border border-blue-200"
                      >
                        Enter Report
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Lab Test Modal */}
      {showOrderModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-5 border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">Order New Pathology Test</h3>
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
                <label className="block font-semibold text-gray-700 mb-1">Mobile / WhatsApp Number</label>
                <input
                  type="tel"
                  placeholder="e.g. 9876501001"
                  value={orderForm.patient_phone}
                  onChange={(e) => setOrderForm({ ...orderForm, patient_phone: e.target.value })}
                  className="admin-input w-full py-2 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Select Test *</label>
                <select
                  required
                  value={orderForm.test_id}
                  onChange={(e) => setOrderForm({ ...orderForm, test_id: e.target.value })}
                  className="admin-input w-full py-2 text-xs"
                >
                  {tests.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name} (₹{t.price} - {t.sample_type})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Ordering Physician</label>
                <select
                  value={orderForm.doctor_name}
                  onChange={(e) => setOrderForm({ ...orderForm, doctor_name: e.target.value })}
                  className="admin-input w-full py-2 text-xs"
                >
                  <option value="Dr. Amit Sharma">Dr. Amit Sharma (General Physician)</option>
                  <option value="Dr. Neha Verma">Dr. Neha Verma (Neurologist)</option>
                  <option value="Dr. Raj Kumar">Dr. Raj Kumar (Emergency MO)</option>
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
                  {submitting ? 'Registering...' : 'Confirm Test Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Enter Test Result Modal */}
      {showResultModal && selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-5 border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div>
                <h3 className="text-base font-bold text-gray-900">Lab Report: {selectedOrder.order_no}</h3>
                <p className="text-xs text-gray-500">{selectedOrder.patient_name} • {selectedOrder.test_name}</p>
              </div>
              <button onClick={() => setShowResultModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateResult} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Status</label>
                <select
                  value={resultStatus}
                  onChange={(e) => setResultStatus(e.target.value)}
                  className="admin-input w-full py-2 text-xs"
                >
                  <option value="Processing">Processing (In Analyzer)</option>
                  <option value="Completed">Completed (Report Ready)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Test Results / Clinical Summary *</label>
                <textarea
                  rows="4"
                  required
                  placeholder="e.g. Hb: 12.5 g/dL, TLC: 8,400 /cumm, Platelets: 2.4 Lakhs, ESR: 12 mm/hr"
                  value={resultSummary}
                  onChange={(e) => setResultSummary(e.target.value)}
                  className="admin-input w-full py-2 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end space-x-2">
                <button type="button" onClick={() => setShowResultModal(false)} className="btn-secondary text-xs">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2 px-4 rounded-lg text-xs disabled:opacity-50 shadow-2xs"
                >
                  {submitting ? 'Saving...' : 'Save & Publish Lab Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
