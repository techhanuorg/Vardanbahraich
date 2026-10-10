import React, { useState, useEffect } from 'react';
import { Receipt, DollarSign, Plus, RefreshCw, X, CheckCircle2, CreditCard, Printer, Eye } from 'lucide-react';
import api from '../services/api';

export default function BillingPage() {
  const [bills, setBills] = useState([]);
  const [summary, setSummary] = useState({ totalBilled: 0, totalPaid: 0, totalBalance: 0, totalCount: 0 });
  const [loading, setLoading] = useState(true);
  
  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [selectedBill, setSelectedBill] = useState(null);

  // Form States
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('UPI (PhonePe / GPay)');
  const [createForm, setCreateForm] = useState({
    patient_name: '',
    patient_phone: '',
    bill_type: 'OPD Consultation',
    payment_mode: 'Cash',
    paid_amount: '0',
    items: [
      { description: 'Dr. Amit Sharma OPD Consultation Fee', qty: 1, price: 400 }
    ]
  });

  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  const fetchBills = async () => {
    setLoading(true);
    try {
      const res = await api.get('/billing');
      if (res.data?.data) {
        setBills(res.data.data.bills || []);
        setSummary(res.data.data.summary || {});
      }
    } catch (err) {
      console.warn('Failed to fetch bills:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBills();
  }, []);

  const handleAddItem = () => {
    setCreateForm({
      ...createForm,
      items: [...createForm.items, { description: '', qty: 1, price: 0 }]
    });
  };

  const handleRemoveItem = (index) => {
    const updated = createForm.items.filter((_, i) => i !== index);
    setCreateForm({ ...createForm, items: updated });
  };

  const handleItemChange = (index, field, value) => {
    const updated = [...createForm.items];
    updated[index][field] = field === 'description' ? value : Number(value);
    setCreateForm({ ...createForm, items: updated });
  };

  const handleCreateBill = async (e) => {
    e.preventDefault();
    if (!createForm.patient_name.trim()) return;

    setSubmitting(true);
    try {
      const res = await api.post('/billing', createForm);
      setMessage({ type: 'success', text: res.data?.message || 'Invoice generated successfully' });
      setShowCreateModal(false);
      setCreateForm({
        patient_name: '',
        patient_phone: '',
        bill_type: 'OPD Consultation',
        payment_mode: 'Cash',
        paid_amount: '0',
        items: [{ description: 'Dr. Amit Sharma OPD Consultation Fee', qty: 1, price: 400 }]
      });
      fetchBills();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Invoice creation failed' });
    } finally {
      setSubmitting(false);
      setTimeout(() => setMessage(null), 5000);
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!selectedBill || !payAmount) return;

    setSubmitting(true);
    try {
      const res = await api.post(`/billing/${selectedBill.id}/pay`, {
        amount: Number(payAmount),
        payment_mode: payMode
      });
      setMessage({ type: 'success', text: res.data?.message || 'Payment recorded' });
      setShowPayModal(false);
      fetchBills();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Payment recording failed' });
    } finally {
      setSubmitting(false);
      setTimeout(() => setMessage(null), 5000);
    }
  };

  const calculatedTotal = createForm.items.reduce((sum, item) => sum + (Number(item.qty || 1) * Number(item.price || 0)), 0);

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#e5e7eb] gap-2">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Invoices & Billing Management</h2>
          <p className="text-xs text-gray-500">Patient invoices, OPD/IPD fees, Ayushman Bharat claims & payment tracking.</p>
        </div>

        <div className="flex items-center space-x-2">
          <button onClick={fetchBills} className="btn-secondary text-xs flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-1.5 px-3 rounded-lg text-xs flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> + Create New Invoice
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

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500 uppercase">Total Billed</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">₹{(summary.totalBilled || 0).toLocaleString('en-IN')}</p>
          <p className="text-[11px] text-gray-500">{summary.totalCount || bills.length} invoices generated</p>
        </div>

        <div className="bg-white rounded-xl border border-emerald-200 bg-emerald-50/20 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-emerald-700 uppercase">Total Collected</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">₹{(summary.totalPaid || 0).toLocaleString('en-IN')}</p>
          <p className="text-[11px] text-emerald-600 font-medium">Cash, UPI & Card payments</p>
        </div>

        <div className="bg-white rounded-xl border border-rose-200 bg-rose-50/20 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-rose-600 uppercase">Pending Balance</p>
          <p className="text-2xl font-bold text-rose-700 mt-1">₹{(summary.totalBalance || 0).toLocaleString('en-IN')}</p>
          <p className="text-[11px] text-rose-600 font-medium">Outstanding IPD balances</p>
        </div>

        <div className="bg-white rounded-xl border border-blue-200 bg-blue-50/20 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-blue-700 uppercase">Insurance / Ayushman</p>
          <p className="text-base font-bold text-gray-900 mt-1.5">Cashless TPA Desk</p>
          <p className="text-[11px] text-blue-600 font-medium">Ayushman Bharat Active</p>
        </div>
      </div>

      {/* Bills Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-2xs">
        <div className="p-3.5 border-b border-gray-200 bg-gray-50/70 flex items-center justify-between">
          <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Hospital Invoice Ledger</h3>
          <span className="text-xs text-gray-500 font-medium">Showing {bills.length} invoices</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-500 border-b border-gray-200 font-semibold">
              <tr>
                <th className="py-2.5 px-4">Invoice #</th>
                <th className="py-2.5 px-4">Patient Name</th>
                <th className="py-2.5 px-4">Bill Type</th>
                <th className="py-2.5 px-4">Total Amount</th>
                <th className="py-2.5 px-4">Paid</th>
                <th className="py-2.5 px-4">Balance</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Mode</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {bills.length === 0 ? (
                <tr>
                  <td colSpan="9" className="py-8 text-center text-gray-400">
                    No billing records found.
                  </td>
                </tr>
              ) : (
                bills.map((b) => (
                  <tr key={b.id} className="hover:bg-gray-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-blue-700">
                      {b.bill_no}
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900">
                      {b.patient_name}
                      {b.patient_phone && <span className="block text-[11px] font-normal text-gray-500">📞 {b.patient_phone}</span>}
                    </td>
                    <td className="py-3 px-4 text-gray-700 font-medium">
                      {b.bill_type}
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900 font-mono">
                      ₹{Number(b.total_amount).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 font-bold text-emerald-700 font-mono">
                      ₹{Number(b.paid_amount || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 font-bold text-rose-600 font-mono">
                      ₹{Number(b.balance_amount || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        b.payment_status === 'paid'
                          ? 'bg-emerald-100 text-emerald-800'
                          : (b.payment_status === 'partial' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800')
                      }`}>
                        {b.payment_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-gray-600">
                      {b.payment_mode || 'Cash'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end space-x-1.5">
                        <button
                          onClick={() => {
                            setSelectedBill(b);
                            setShowInvoiceModal(true);
                          }}
                          className="px-2 py-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-[10px] flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" /> View
                        </button>
                        {b.balance_amount > 0 && (
                          <button
                            onClick={() => {
                              setSelectedBill(b);
                              setPayAmount(String(b.balance_amount));
                              setShowPayModal(true);
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[10px] shadow-2xs"
                          >
                            Pay
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment Modal */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-5 border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">Record Payment</h3>
              <button onClick={() => setShowPayModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="mt-4 space-y-3 text-xs">
              <div className="p-3 bg-gray-50 rounded-lg text-gray-700 space-y-1">
                <p><strong>Invoice:</strong> {selectedBill?.bill_no}</p>
                <p><strong>Patient:</strong> {selectedBill?.patient_name}</p>
                <p className="text-rose-600 font-bold"><strong>Remaining Balance:</strong> ₹{selectedBill?.balance_amount}</p>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Payment Amount (₹) *</label>
                <input
                  type="number"
                  required
                  max={selectedBill?.balance_amount}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="admin-input w-full py-2 text-xs font-bold text-emerald-700 font-mono text-base"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Payment Mode</label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value)}
                  className="admin-input w-full py-2 text-xs"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI (PhonePe / GPay)">UPI (PhonePe / GPay / Paytm)</option>
                  <option value="Debit / Credit Card">Debit / Credit Card</option>
                  <option value="Ayushman Bharat / TPA">Ayushman Bharat / TPA Claim</option>
                </select>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end space-x-2">
                <button type="button" onClick={() => setShowPayModal(false)} className="btn-secondary text-xs">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2 px-4 rounded-lg text-xs disabled:opacity-50 shadow-2xs"
                >
                  {submitting ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create New Bill Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-5 border border-gray-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">Generate New Patient Invoice</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateBill} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Patient Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="Enter Patient Full Name"
                    value={createForm.patient_name}
                    onChange={(e) => setCreateForm({ ...createForm, patient_name: e.target.value })}
                    className="admin-input w-full py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    placeholder="Enter 10-digit Mobile Number"
                    value={createForm.patient_phone}
                    onChange={(e) => setCreateForm({ ...createForm, patient_phone: e.target.value })}
                    className="admin-input w-full py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Bill Category</label>
                <select
                  value={createForm.bill_type}
                  onChange={(e) => setCreateForm({ ...createForm, bill_type: e.target.value })}
                  className="admin-input w-full py-2 text-xs"
                >
                  <option value="OPD Consultation">OPD Consultation & Procedure</option>
                  <option value="IPD Admission">IPD Hospital Admission & Bed</option>
                  <option value="Emergency Care">Emergency Care & Resuscitation</option>
                  <option value="Diagnostic Tests">Pathology Lab & Digital X-Ray</option>
                </select>
              </div>

              {/* Line Items */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-gray-700">Invoice Items & Charges</label>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="text-blue-600 hover:text-blue-700 font-bold text-xs"
                  >
                    + Add Item
                  </button>
                </div>

                <div className="space-y-2">
                  {createForm.items.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2 bg-gray-50 p-2 rounded-lg border border-gray-200">
                      <input
                        type="text"
                        required
                        placeholder="Item description (e.g. CBC Test)"
                        value={item.description}
                        onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                        className="admin-input flex-1 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        min="1"
                        placeholder="Qty"
                        value={item.qty}
                        onChange={(e) => handleItemChange(idx, 'qty', e.target.value)}
                        className="admin-input w-16 py-1.5 text-xs text-center"
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder="Rate ₹"
                        value={item.price}
                        onChange={(e) => handleItemChange(idx, 'price', e.target.value)}
                        className="admin-input w-24 py-1.5 text-xs text-right font-mono"
                      />
                      {createForm.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="text-rose-500 hover:text-rose-700 p-1"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-2 text-right font-bold text-gray-900 text-sm">
                  Total Amount: <span className="text-blue-600 font-mono">₹{calculatedTotal}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-gray-100">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Advance / Paid Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    max={calculatedTotal}
                    value={createForm.paid_amount}
                    onChange={(e) => setCreateForm({ ...createForm, paid_amount: e.target.value })}
                    className="admin-input w-full py-2 text-xs font-mono font-bold text-emerald-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Payment Mode</label>
                  <select
                    value={createForm.payment_mode}
                    onChange={(e) => setCreateForm({ ...createForm, payment_mode: e.target.value })}
                    className="admin-input w-full py-2 text-xs"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI (PhonePe / GPay)">UPI (PhonePe / GPay)</option>
                    <option value="Card">Debit / Credit Card</option>
                    <option value="Ayushman Bharat">Ayushman Bharat</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end space-x-2">
                <button type="button" onClick={() => setShowCreateModal(false)} className="btn-secondary text-xs">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg text-xs disabled:opacity-50 shadow-2xs"
                >
                  {submitting ? 'Generating...' : 'Generate Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Print / View Modal */}
      {showInvoiceModal && selectedBill && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 border border-gray-200">
            <div className="text-center pb-4 border-b border-gray-200">
              <h2 className="text-base font-bold text-blue-700">VARDAN HOSPITAL</h2>
              <p className="text-[11px] text-gray-500">RTO Office Road, Nazir Pura, Bahraich, UP (Pin: 271801)</p>
              <p className="text-[10px] text-gray-400">Emergency Line: +91 98123 45678</p>
              <div className="mt-2 text-xs font-bold bg-gray-100 py-1 rounded">
                PATIENT RECEIPT & BILL: {selectedBill.bill_no}
              </div>
            </div>

            <div className="my-3 space-y-1 text-xs text-gray-700">
              <div className="flex justify-between">
                <span>Patient Name:</span>
                <span className="font-bold">{selectedBill.patient_name}</span>
              </div>
              <div className="flex justify-between">
                <span>Phone:</span>
                <span>{selectedBill.patient_phone || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span>Bill Type:</span>
                <span className="capitalize">{selectedBill.bill_type}</span>
              </div>
              <div className="flex justify-between">
                <span>Date:</span>
                <span>{new Date(selectedBill.created_at).toLocaleDateString('en-IN')}</span>
              </div>
            </div>

            <div className="border-t border-b border-gray-200 py-2 my-2 space-y-1.5 text-xs">
              <p className="font-semibold text-gray-500 uppercase text-[10px]">Itemized Charges</p>
              {(selectedBill.items || []).map((it, idx) => (
                <div key={idx} className="flex justify-between text-gray-800">
                  <span>{it.description} (x{it.qty || 1})</span>
                  <span className="font-mono">₹{Number(it.qty || 1) * Number(it.price || 0)}</span>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-xs pt-2">
              <div className="flex justify-between font-bold text-gray-900">
                <span>Total Amount:</span>
                <span className="font-mono text-sm">₹{selectedBill.total_amount}</span>
              </div>
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Paid Amount:</span>
                <span className="font-mono">₹{selectedBill.paid_amount || 0}</span>
              </div>
              <div className="flex justify-between text-rose-600 font-bold">
                <span>Balance Due:</span>
                <span className="font-mono">₹{selectedBill.balance_amount || 0}</span>
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-gray-100 flex items-center justify-between">
              <button
                onClick={() => window.print()}
                className="btn-secondary text-xs flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Print Receipt
              </button>
              <button
                onClick={() => setShowInvoiceModal(false)}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-1.5 px-4 rounded-lg text-xs shadow-2xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
