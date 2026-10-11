import React, { useState, useEffect } from 'react';
import { CreditCard, Plus, RefreshCw, Printer, CheckCircle2, Clock, AlertCircle, FileText, Calendar } from 'lucide-react';
import api from '../services/api';

export default function BillingPage() {
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [activeBill, setActiveBill] = useState(null);

  // Filter state
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | 'yesterday' | 'custom'
  const [customDate, setCustomDate] = useState(() => new Date().toISOString().split('T')[0]);

  // Create Bill Form
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [billType, setBillType] = useState('OPD Consultation');
  const [items, setItems] = useState([
    { name: 'Doctor Consultation Fee', price: 400, qty: 1 }
  ]);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [paidAmount, setPaidAmount] = useState(400);
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [submitting, setSubmitting] = useState(false);

  // Record payment form
  const [payAmount, setPayAmount] = useState(0);
  const [payMode, setPayMode] = useState('UPI');
  const [payRef, setPayRef] = useState('');

  const fetchBills = async (filterMode = dateFilter, cDate = customDate) => {
    setLoading(true);
    let url = '/bills';
    const params = [];
    if (filterMode === 'today') {
      params.push(`date=${new Date().toISOString().split('T')[0]}`);
    } else if (filterMode === 'yesterday') {
      const yDate = new Date(Date.now() - 86400000).toISOString().split('T')[0];
      params.push(`date=${yDate}`);
    } else if (filterMode === 'custom' && cDate) {
      params.push(`date=${cDate}`);
    }
    if (params.length > 0) {
      url += `?${params.join('&')}`;
    }

    try {
      const res = await api.get(url);
      if (res.data?.data) {
        setBills(res.data.data);
      }
    } catch (err) {
      console.warn('Failed to load bills:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDateFilterChange = (mode) => {
    setDateFilter(mode);
    fetchBills(mode, customDate);
  };

  const handleCustomDateChange = (val) => {
    setCustomDate(val);
    setDateFilter('custom');
    fetchBills('custom', val);
  };

  useEffect(() => {
    fetchBills();
  }, []);

  const totalInvoiced = bills.reduce((acc, b) => acc + (b.total_amount || 0), 0);
  const totalCollected = bills.reduce((acc, b) => acc + (b.paid_amount || 0), 0);
  const totalOutstanding = bills.reduce((acc, b) => acc + (b.balance_amount || 0), 0);

  const filteredBills = bills.filter(b => {
    if (statusFilter !== 'all' && b.payment_status !== statusFilter) return false;
    return true;
  });

  const addItemRow = () => {
    setItems([...items, { name: '', price: 0, qty: 1 }]);
  };

  const updateItem = (index, field, value) => {
    const updated = [...items];
    updated[index][field] = field === 'price' || field === 'qty' ? Number(value) : value;
    setItems(updated);
  };

  const removeItem = (index) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  const calculateTotal = () => {
    return items.reduce((acc, it) => acc + (Number(it.price || 0) * Number(it.qty || 1)), 0);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!patientName.trim()) return;

    const total = calculateTotal();
    setSubmitting(true);
    try {
      await api.post('/bills', {
        patient_name: patientName.trim(),
        patient_phone: patientPhone.trim(),
        bill_type: billType,
        items,
        total_amount: total,
        discount_amount: Number(discountAmount || 0),
        paid_amount: Number(paidAmount || 0),
        payment_mode: paymentMode
      });
      setShowCreateModal(false);
      // Reset form
      setPatientName('');
      setPatientPhone('');
      setItems([{ name: 'Doctor Consultation Fee', price: 400, qty: 1 }]);
      setDiscountAmount(0);
      setPaidAmount(400);
      fetchBills();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create bill');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenPayment = (bill) => {
    setActiveBill(bill);
    setPayAmount(bill.balance_amount || 0);
    setPayMode('UPI');
    setPayRef('');
    setShowPaymentModal(true);
  };

  const handlePaymentSubmit = async (e) => {
    e.preventDefault();
    if (!activeBill || payAmount <= 0) return;

    setSubmitting(true);
    try {
      await api.post(`/bills/${activeBill.id}/payments`, {
        amount: Number(payAmount),
        payment_mode: payMode,
        reference_no: payRef.trim()
      });
      setShowPaymentModal(false);
      fetchBills();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenReceipt = (bill) => {
    setActiveBill(bill);
    setShowReceiptModal(true);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#e5e7eb]">
        <div>
          <h2 className="text-xl font-bold text-[#111827] flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-blue-600" />
            Billing & Inpatient Accounts
          </h2>
          <p className="text-xs text-[#6b7280] mt-0.5">
            Patient invoices, OPD/IPD charge settlements, receipts, and cash/UPI reconciliations.
          </p>
        </div>

        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button onClick={fetchBills} className="btn-secondary text-xs flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button 
            onClick={() => setShowCreateModal(true)}
            className="px-3 py-1.5 rounded-md bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" /> Create Invoice
          </button>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="admin-card">
          <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Total Invoiced</p>
          <p className="text-2xl font-bold text-[#111827] mt-1">₹{totalInvoiced.toLocaleString()}</p>
          <p className="text-[11px] text-gray-500 font-medium mt-0.5">{bills.length} Invoices Generated</p>
        </div>

        <div className="admin-card border-l-4 border-l-green-600">
          <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Revenue Collected</p>
          <p className="text-2xl font-bold text-green-600 mt-1">₹{totalCollected.toLocaleString()}</p>
          <p className="text-[11px] text-green-700 font-medium mt-0.5">Authoritative Realized Cash/UPI</p>
        </div>

        <div className="admin-card border-l-4 border-l-amber-500">
          <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Outstanding Balance</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">₹{totalOutstanding.toLocaleString()}</p>
          <p className="text-[11px] text-amber-700 font-medium mt-0.5">Due Upon Discharge</p>
        </div>

        <div className="admin-card">
          <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Collection Rate</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">
            {totalInvoiced > 0 ? Math.round((totalCollected / totalInvoiced) * 100) : 100}%
          </p>
          <p className="text-[11px] text-blue-700 font-medium mt-0.5">Payment Realization</p>
        </div>
      </div>

      {/* Filter and Table */}
      <div className="admin-card overflow-hidden p-0">
        <div className="p-3 border-b border-gray-200 bg-gray-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center space-x-1.5">
              <label className="font-semibold text-gray-700">Status:</label>
              <select 
                value={statusFilter} 
                onChange={e => setStatusFilter(e.target.value)}
                className="border border-gray-300 rounded px-2 py-1 text-xs bg-white font-medium"
              >
                <option value="all">All Invoices</option>
                <option value="paid">Paid</option>
                <option value="partial">Partial Balance</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </div>

            <div className="flex items-center space-x-1.5 pl-2 border-l border-gray-200">
              <label className="font-semibold text-gray-700 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-blue-600" /> Date:
              </label>
              <button
                type="button"
                onClick={() => handleDateFilterChange('all')}
                className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                  dateFilter === 'all'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                }`}
              >
                All Time
              </button>
              <button
                type="button"
                onClick={() => handleDateFilterChange('today')}
                className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                  dateFilter === 'today'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => handleDateFilterChange('yesterday')}
                className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                  dateFilter === 'yesterday'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                }`}
              >
                Yesterday
              </button>
              <input
                type="date"
                value={customDate}
                onChange={e => handleCustomDateChange(e.target.value)}
                className="border border-gray-300 rounded px-2 py-1 text-xs bg-white font-medium"
              />
            </div>
          </div>
          <span className="text-xs text-gray-500 font-medium">
            Showing {filteredBills.length} Invoices (Permanent Database)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-100/75 text-gray-700 border-b border-gray-200 font-bold uppercase text-[11px]">
              <tr>
                <th className="py-2.5 px-3">Invoice No</th>
                <th className="py-2.5 px-3">Patient Name</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Total Amount</th>
                <th className="py-2.5 px-3">Paid</th>
                <th className="py-2.5 px-3">Balance</th>
                <th className="py-2.5 px-3">Payment Status</th>
                <th className="py-2.5 px-3">Mode</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 text-gray-800">
              {filteredBills.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-6 text-center text-gray-500 italic">
                    No billing records found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredBills.map((b) => {
                  const isPaid = b.payment_status === 'paid';
                  const isPartial = b.payment_status === 'partial';
                  return (
                    <tr key={b.id} className="hover:bg-gray-50/75 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-blue-700">{b.bill_no}</td>
                      <td className="py-2.5 px-3 font-semibold text-gray-900">
                        {b.patient_name}
                        {b.patient_phone && <div className="text-[10px] text-gray-400 font-normal">{b.patient_phone}</div>}
                      </td>
                      <td className="py-2.5 px-3 text-gray-600">{b.bill_type}</td>
                      <td className="py-2.5 px-3 font-bold text-gray-900">₹{b.total_amount}</td>
                      <td className="py-2.5 px-3 font-semibold text-green-700">₹{b.paid_amount}</td>
                      <td className="py-2.5 px-3 font-semibold text-amber-700">₹{b.balance_amount}</td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          isPaid ? 'bg-green-100 text-green-800' :
                          isPartial ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
                        }`}>
                          {b.payment_status.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-gray-600">{b.payment_mode || 'Cash'}</td>
                      <td className="py-2.5 px-3 text-gray-500 text-[11px]">
                        {new Date(b.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 px-3 text-right space-x-1.5">
                        {b.balance_amount > 0 && (
                          <button 
                            onClick={() => handleOpenPayment(b)}
                            className="px-2 py-1 rounded text-xs font-semibold bg-green-50 text-green-700 hover:bg-green-100 border border-green-200 transition-colors"
                          >
                            Pay Due
                          </button>
                        )}
                        <button 
                          onClick={() => handleOpenReceipt(b)}
                          className="px-2 py-1 rounded text-xs font-semibold bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300 inline-flex items-center gap-1 transition-colors"
                        >
                          <Printer className="w-3 h-3" /> Receipt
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

      {/* Create Invoice Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-xl p-5 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="font-bold text-base text-gray-900 flex items-center gap-1.5">
                <FileText className="w-5 h-5 text-blue-600" />
                Generate Patient Invoice
              </h3>
              <button onClick={() => setShowCreateModal(false)} className="text-gray-400 hover:text-gray-600 font-bold text-lg">&times;</button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-3 mt-4 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Patient Full Name *</label>
                  <input 
                    type="text" 
                    required 
                    placeholder="e.g. Sunil Kumar"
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
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Bill Category</label>
                <select 
                  value={billType} 
                  onChange={e => setBillType(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="OPD Consultation">OPD Consultation</option>
                  <option value="IPD Bed Stay & Inpatient Care">IPD Bed Stay & Inpatient Care</option>
                  <option value="ICU Critical Care Admission">ICU Critical Care Admission</option>
                  <option value="Pathology Diagnostics">Pathology Diagnostics</option>
                  <option value="Digital X-Ray / Radiology">Digital X-Ray / Radiology</option>
                  <option value="Emergency Care">Emergency Care</option>
                </select>
              </div>

              {/* Line Items */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-gray-700">Line Items & Charges</label>
                  <button type="button" onClick={addItemRow} className="text-blue-600 hover:underline font-semibold text-[11px] flex items-center gap-0.5">
                    <Plus className="w-3 h-3" /> Add Item
                  </button>
                </div>
                <div className="space-y-1.5 border border-gray-200 rounded p-2 bg-gray-50">
                  {items.map((it, idx) => (
                    <div key={idx} className="flex items-center space-x-2">
                      <input 
                        type="text" 
                        placeholder="Item name (e.g. Doctor Consultation Fee)"
                        value={it.name} 
                        onChange={e => updateItem(idx, 'name', e.target.value)}
                        className="flex-1 border border-gray-300 rounded px-2 py-1 text-xs bg-white"
                        required
                      />
                      <input 
                        type="number" 
                        placeholder="Rate ₹"
                        value={it.price} 
                        onChange={e => updateItem(idx, 'price', e.target.value)}
                        className="w-24 border border-gray-300 rounded px-2 py-1 text-xs bg-white text-right"
                        required
                      />
                      <input 
                        type="number" 
                        min="1"
                        placeholder="Qty"
                        value={it.qty} 
                        onChange={e => updateItem(idx, 'qty', e.target.value)}
                        className="w-16 border border-gray-300 rounded px-2 py-1 text-xs bg-white text-center"
                        required
                      />
                      {items.length > 1 && (
                        <button type="button" onClick={() => removeItem(idx)} className="text-red-500 hover:text-red-700 px-1 font-bold text-sm">
                          &times;
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <div className="text-right font-bold text-gray-900 mt-1">
                  Subtotal: ₹{calculateTotal()}
                </div>
              </div>

              {/* Payments & Discounts */}
              <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-gray-200">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Discount Amount ₹</label>
                  <input 
                    type="number" 
                    min="0"
                    value={discountAmount} 
                    onChange={e => setDiscountAmount(Number(e.target.value))}
                    className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs text-right"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Amount Paid Now ₹</label>
                  <input 
                    type="number" 
                    min="0"
                    value={paidAmount} 
                    onChange={e => setPaidAmount(Number(e.target.value))}
                    className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs text-right font-bold text-green-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Payment Mode</label>
                  <select 
                    value={paymentMode} 
                    onChange={e => setPaymentMode(e.target.value)}
                    className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                    <option value="Card">Debit / Credit Card</option>
                    <option value="TPA / Ayushman">TPA / Cashless Ayushman</option>
                  </select>
                </div>
              </div>

              <div className="p-2.5 rounded bg-blue-50 border border-blue-200 text-xs flex justify-between items-center">
                <span className="font-semibold text-gray-700">Net Balance Remaining:</span>
                <span className="font-bold text-sm text-blue-900">
                  ₹{Math.max(0, calculateTotal() - discountAmount - paidAmount)}
                </span>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-gray-200">
                <button type="button" onClick={() => setShowCreateModal(false)} className="px-3 py-1.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-100 font-medium">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-50">
                  {submitting ? 'Generating...' : 'Generate Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {showPaymentModal && activeBill && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="font-bold text-base text-gray-900">
                Record Payment: {activeBill.bill_no}
              </h3>
              <button onClick={() => setShowPaymentModal(false)} className="text-gray-400 hover:text-gray-600 font-bold text-lg">&times;</button>
            </div>

            <form onSubmit={handlePaymentSubmit} className="space-y-3 mt-4 text-xs">
              <div className="p-2.5 bg-gray-50 border border-gray-200 rounded text-xs space-y-1">
                <p>Patient: <strong className="text-gray-900">{activeBill.patient_name}</strong></p>
                <p>Total Invoice: <strong>₹{activeBill.total_amount}</strong> | Paid: <strong className="text-green-700">₹{activeBill.paid_amount}</strong></p>
                <p className="text-amber-800 font-bold">Outstanding Balance: ₹{activeBill.balance_amount}</p>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Payment Amount (₹) *</label>
                <input 
                  type="number" 
                  min="1"
                  max={activeBill.balance_amount}
                  value={payAmount} 
                  onChange={e => setPayAmount(Number(e.target.value))}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs text-right font-bold text-green-700"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Payment Mode *</label>
                <select 
                  value={payMode} 
                  onChange={e => setPayMode(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Debit / Credit Card</option>
                  <option value="Bank Transfer">Bank Transfer / NEFT</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Transaction Ref / Cheque No</label>
                <input 
                  type="text" 
                  placeholder="e.g. UPI/2026/89412"
                  value={payRef} 
                  onChange={e => setPayRef(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs font-mono"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-gray-200">
                <button type="button" onClick={() => setShowPaymentModal(false)} className="px-3 py-1.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-100 font-medium">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded bg-green-600 text-white font-semibold hover:bg-green-700 disabled:opacity-50">
                  {submitting ? 'Recording...' : 'Confirm Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {showReceiptModal && activeBill && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-2xl w-full max-w-md p-6 animate-in fade-in zoom-in-95">
            <div className="text-center pb-4 border-b border-gray-300">
              <h2 className="font-extrabold text-lg text-blue-700 tracking-wide">VARDAN HOSPITAL</h2>
              <p className="text-[11px] text-gray-600">RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich (UP)</p>
              <p className="text-[10px] text-gray-500">24x7 Emergency Helpline: +91 98123 45678</p>
              <div className="mt-2 inline-block px-2.5 py-0.5 rounded-full bg-gray-100 border text-[11px] font-bold text-gray-800">
                OFFICIAL PAYMENT RECEIPT
              </div>
            </div>

            <div className="py-3 text-xs space-y-1 border-b border-gray-200">
              <div className="flex justify-between"><span className="text-gray-500">Receipt No:</span><strong className="font-mono">{activeBill.bill_no}</strong></div>
              <div className="flex justify-between"><span className="text-gray-500">Date:</span><span>{new Date(activeBill.created_at).toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Patient:</span><strong className="text-gray-900">{activeBill.patient_name}</strong></div>
              <div className="flex justify-between"><span className="text-gray-500">Phone:</span><span>{activeBill.patient_phone || '-'}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Category:</span><span>{activeBill.bill_type}</span></div>
            </div>

            <div className="py-3 text-xs border-b border-gray-200">
              <div className="font-semibold text-gray-700 mb-1.5">Itemized Particulars:</div>
              <div className="space-y-1">
                {(activeBill.items || []).map((it, idx) => (
                  <div key={idx} className="flex justify-between text-gray-800">
                    <span>{it.name} (x{it.qty || 1})</span>
                    <span className="font-mono">₹{(it.price || 0) * (it.qty || 1)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="py-3 text-xs space-y-1 border-b border-gray-300 font-semibold">
              <div className="flex justify-between text-gray-600"><span>Gross Total:</span><span className="font-mono">₹{activeBill.total_amount}</span></div>
              {activeBill.discount_amount > 0 && (
                <div className="flex justify-between text-green-700"><span>Discount:</span><span className="font-mono">-₹{activeBill.discount_amount}</span></div>
              )}
              <div className="flex justify-between text-gray-900 text-sm font-bold pt-1"><span>Amount Paid:</span><span className="font-mono text-green-700">₹{activeBill.paid_amount}</span></div>
              <div className="flex justify-between text-gray-500"><span>Balance Due:</span><span className="font-mono text-amber-700">₹{activeBill.balance_amount}</span></div>
              <div className="flex justify-between text-gray-500"><span>Payment Mode:</span><span>{activeBill.payment_mode || 'Cash'}</span></div>
            </div>

            <div className="pt-4 flex items-center justify-between text-[11px] text-gray-400">
              <span>Authorized Signature: Cashier / Desk</span>
              <button 
                onClick={() => window.print()}
                className="px-3 py-1 rounded bg-blue-600 text-white font-bold text-xs hover:bg-blue-700 flex items-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>

            <div className="text-center pt-3">
              <button onClick={() => setShowReceiptModal(false)} className="text-xs text-gray-500 hover:underline">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
