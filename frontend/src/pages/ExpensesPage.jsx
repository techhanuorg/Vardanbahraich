import React, { useState, useEffect } from 'react';
import { Wallet, Plus, RefreshCw, Trash2, Tag, Calendar, UserCheck, Lock } from 'lucide-react';
import api from '../services/api';
import { getISTDateString } from '../utils/istDate';
import { useAuth } from '../context/AuthContext';

export default function ExpensesPage() {
  const { canAction } = useAuth();
  const canDeleteExpense = canAction('delete_expense');
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);

  // Form states
  const [category, setCategory] = useState('Medical Supplies');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [approvedBy, setApprovedBy] = useState('Dr. Naseeb Ali');
  const [submitting, setSubmitting] = useState(false);

  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | 'yesterday' | 'custom'
  const [customDate, setCustomDate] = useState(() => getISTDateString(0));

  const fetchExpenses = async (filterMode = dateFilter, cDate = customDate) => {
    setLoading(true);
    let url = '/expenses';
    const params = [];
    if (filterMode === 'today') {
      params.push(`date=${getISTDateString(0)}`);
    } else if (filterMode === 'yesterday') {
      params.push(`date=${getISTDateString(-1)}`);
    } else if (filterMode === 'custom' && cDate) {
      params.push(`date=${cDate}`);
    }
    if (params.length > 0) {
      url += `?${params.join('&')}`;
    }

    try {
      const res = await api.get(url);
      if (res.data?.data) {
        setExpenses(res.data.data);
      }
    } catch (err) {
      console.warn('Failed to load expenses:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDateFilterChange = (mode) => {
    setDateFilter(mode);
    fetchExpenses(mode, customDate);
  };

  const handleCustomDateChange = (val) => {
    setCustomDate(val);
    setDateFilter('custom');
    fetchExpenses('custom', val);
  };

  useEffect(() => {
    fetchExpenses();
  }, []);

  const totalExpenseAmount = expenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!amount || Number(amount) <= 0) return;

    setSubmitting(true);
    try {
      await api.post('/expenses', {
        category,
        amount: Number(amount),
        description: description.trim(),
        payment_mode: paymentMode,
        approved_by: approvedBy
      });
      setShowAddModal(false);
      setAmount('');
      setDescription('');
      fetchExpenses();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to record expense');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (exp) => {
    if (!window.confirm(`Delete expense record ${exp.expense_no} (₹${exp.amount})?`)) return;

    try {
      await api.delete(`/expenses/${exp.id}`);
      fetchExpenses();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete expense');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#e5e7eb]">
        <div>
          <h2 className="text-xl font-bold text-[#111827] flex items-center gap-2">
            <Wallet className="w-5 h-5 text-amber-600" />
            Hospital Operational Expenses
          </h2>
          <p className="text-xs text-[#6b7280] mt-0.5">
            Hospital maintenance, medical supplies, sanitization, and operational expenditure ledger.
          </p>
        </div>

        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button onClick={fetchExpenses} className="btn-secondary text-xs flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button 
            onClick={() => setShowAddModal(true)}
            className="px-3 py-1.5 rounded-md bg-amber-600 text-white font-semibold text-xs hover:bg-amber-700 flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-4 h-4" /> Add Expense
          </button>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="admin-card border-l-4 border-l-amber-600">
          <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Total Operational Outflow</p>
          <p className="text-2xl font-bold text-[#111827] mt-1">₹{totalExpenseAmount.toLocaleString()}</p>
          <p className="text-[11px] text-gray-500 font-medium mt-0.5">{expenses.length} Expense Vouchers</p>
        </div>

        <div className="admin-card">
          <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Medical Supplies & O2</p>
          <p className="text-2xl font-bold text-blue-700 mt-1">
            ₹{expenses.filter(e => e.category === 'Medical Supplies').reduce((s, e) => s + Number(e.amount), 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-gray-500 font-medium mt-0.5">Oxygen & Disposables</p>
        </div>

        <div className="admin-card">
          <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Lab Reagents & Kits</p>
          <p className="text-2xl font-bold text-indigo-700 mt-1">
            ₹{expenses.filter(e => e.category === 'Laboratory Reagents').reduce((s, e) => s + Number(e.amount), 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-gray-500 font-medium mt-0.5">Pathology Test Supplies</p>
        </div>

        <div className="admin-card">
          <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Generator & Utilities</p>
          <p className="text-2xl font-bold text-gray-800 mt-1">
            ₹{expenses.filter(e => e.category === 'Utilities').reduce((s, e) => s + Number(e.amount), 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-gray-500 font-medium mt-0.5">24x7 Continuous Power</p>
        </div>
      </div>

      {/* Expenses Table */}
      <div className="admin-card overflow-hidden p-0">
        <div className="p-3 border-b border-gray-200 bg-gray-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="font-semibold text-gray-700 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-amber-600" /> Filter Date:
            </label>
            <button
              type="button"
              onClick={() => handleDateFilterChange('all')}
              className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                dateFilter === 'all'
                  ? 'bg-amber-600 text-white border-amber-600'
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
                  ? 'bg-amber-600 text-white border-amber-600'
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
                  ? 'bg-amber-600 text-white border-amber-600'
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
          <span className="text-xs text-gray-500 font-medium">
            Showing {expenses.length} Vouchers (Permanent Ledger)
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-100 text-gray-700 font-bold uppercase text-[11px] border-b border-gray-200">
              <tr>
                <th className="py-2.5 px-3">Voucher No</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Amount</th>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3">Payment Mode</th>
                <th className="py-2.5 px-3">Approved By</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 text-gray-800">
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-gray-500 italic">No operational expenses logged.</td>
                </tr>
              ) : (
                expenses.map(e => (
                  <tr key={e.id} className="hover:bg-gray-50/75 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-amber-700">{e.expense_no}</td>
                    <td className="py-2.5 px-3 font-semibold text-gray-900">{e.category}</td>
                    <td className="py-2.5 px-3 font-bold text-red-700 font-mono">₹{e.amount}</td>
                    <td className="py-2.5 px-3 text-gray-700 max-w-[240px] truncate">{e.description}</td>
                    <td className="py-2.5 px-3 text-gray-600">{e.payment_mode}</td>
                    <td className="py-2.5 px-3 text-gray-600">{e.approved_by}</td>
                    <td className="py-2.5 px-3 text-gray-500 text-[11px]">
                      {new Date(e.expense_date || e.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {canDeleteExpense ? (
                        <button 
                          onClick={() => handleDelete(e)}
                          className="text-gray-400 hover:text-red-600 p-1 rounded transition-colors"
                          title="Delete voucher"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-gray-500" title="Only Hospital Admin can delete vouchers">
                          <Lock className="w-3 h-3" /> Locked
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Expense Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="font-bold text-base text-gray-900">Record Operational Expense</h3>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-600 font-bold text-lg">&times;</button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Expense Category *</label>
                <select 
                  value={category} 
                  onChange={e => setCategory(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white font-medium"
                >
                  <option value="Medical Supplies">Medical Supplies & Disposables</option>
                  <option value="Utilities">Utilities & Generator Diesel</option>
                  <option value="Sanitization">Sanitization & Sterilization</option>
                  <option value="Laboratory Reagents">Laboratory Reagents & Calibrators</option>
                  <option value="Maintenance">Equipment & Facility Maintenance</option>
                  <option value="Administrative">Administrative & Refreshments</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Amount (₹) *</label>
                <input 
                  type="number" 
                  min="1"
                  required
                  placeholder="e.g. 2500"
                  value={amount} 
                  onChange={e => setAmount(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs font-bold text-red-700"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Detailed Description *</label>
                <textarea 
                  rows={2} 
                  required
                  placeholder="e.g. 5x Oxygen cylinder replenishment for ICU & Emergency"
                  value={description} 
                  onChange={e => setDescription(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs"
                ></textarea>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Payment Mode</label>
                  <select 
                    value={paymentMode} 
                    onChange={e => setPaymentMode(e.target.value)}
                    className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer / NEFT</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Approved By</label>
                  <input 
                    type="text" 
                    value={approvedBy} 
                    onChange={e => setApprovedBy(e.target.value)}
                    className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-gray-200">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-3 py-1.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-100 font-medium">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-50">
                  {submitting ? 'Recording...' : 'Save Expense Voucher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
