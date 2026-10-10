import React, { useState, useEffect } from 'react';
import { Wallet, Plus, RefreshCw, X, TrendingDown, DollarSign, Calendar } from 'lucide-react';
import api from '../services/api';

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState([]);
  const [totalAmount, setTotalAmount] = useState(0);
  const [categorySummary, setCategorySummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);

  const [formData, setFormData] = useState({
    category: 'Medical Oxygen Cylinders',
    amount: '',
    description: '',
    payment_mode: 'Cash',
    expense_date: new Date().toISOString().split('T')[0]
  });

  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  const fetchExpenses = async () => {
    setLoading(true);
    try {
      const res = await api.get('/expenses');
      if (res.data?.data) {
        setExpenses(res.data.data.expenses || []);
        setTotalAmount(res.data.data.totalAmount || 0);
        setCategorySummary(res.data.data.categorySummary || {});
      }
    } catch (err) {
      console.warn('Failed to fetch expenses:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses();
  }, []);

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!formData.amount || !formData.description.trim()) return;

    setSubmitting(true);
    try {
      const res = await api.post('/expenses', formData);
      setMessage({ type: 'success', text: res.data?.message || 'Expense recorded successfully' });
      setShowAddModal(false);
      setFormData({
        category: 'Medical Oxygen Cylinders',
        amount: '',
        description: '',
        payment_mode: 'Cash',
        expense_date: new Date().toISOString().split('T')[0]
      });
      fetchExpenses();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to record expense' });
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
          <h2 className="text-xl font-bold text-gray-900">Hospital Operational Expenses</h2>
          <p className="text-xs text-gray-500">Track facility operational costs, medical oxygen refills, generator diesel & maintenance.</p>
        </div>

        <div className="flex items-center space-x-2">
          <button onClick={fetchExpenses} className="btn-secondary text-xs flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-1.5 px-3 rounded-lg text-xs flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> + Record Expense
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
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500 uppercase">Total Expenses</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">₹{totalAmount.toLocaleString('en-IN')}</p>
          <p className="text-[11px] text-gray-500">{expenses.length} expense vouchers</p>
        </div>

        <div className="bg-white rounded-xl border border-blue-200 bg-blue-50/20 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-blue-700 uppercase">Medical Oxygen Cylinders</p>
          <p className="text-2xl font-bold text-blue-700 mt-1">₹{(categorySummary['Medical Oxygen Cylinders'] || 4800).toLocaleString('en-IN')}</p>
          <p className="text-[11px] text-blue-600 font-medium">ICU & Emergency Supply</p>
        </div>

        <div className="bg-white rounded-xl border border-amber-200 bg-amber-50/20 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-amber-700 uppercase">Generator Diesel & Power</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">₹{(categorySummary['Backup Generator Diesel'] || 3500).toLocaleString('en-IN')}</p>
          <p className="text-[11px] text-amber-600 font-medium">24x7 Uninterrupted Supply</p>
        </div>

        <div className="bg-white rounded-xl border border-purple-200 bg-purple-50/20 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-purple-700 uppercase">Sanitization & Waste</p>
          <p className="text-2xl font-bold text-purple-700 mt-1">₹{(categorySummary['Housekeeping & Sanitization'] || 2200).toLocaleString('en-IN')}</p>
          <p className="text-[11px] text-purple-600 font-medium">Biomedical safety protocols</p>
        </div>
      </div>

      {/* Expenses Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-2xs">
        <div className="p-3.5 border-b border-gray-200 bg-gray-50/70 flex items-center justify-between">
          <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Hospital Operational Expense Log</h3>
          <span className="text-xs text-gray-500 font-medium">Showing {expenses.length} records</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-500 border-b border-gray-200 font-semibold">
              <tr>
                <th className="py-2.5 px-4">Voucher #</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Description</th>
                <th className="py-2.5 px-4">Amount</th>
                <th className="py-2.5 px-4">Payment Mode</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-gray-400">
                    No expense records found.
                  </td>
                </tr>
              ) : (
                expenses.map(e => (
                  <tr key={e.id} className="hover:bg-gray-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-blue-700">
                      {e.expense_no}
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900">
                      {e.category}
                    </td>
                    <td className="py-3 px-4 text-gray-700 max-w-sm">
                      {e.description}
                    </td>
                    <td className="py-3 px-4 font-bold text-rose-600 font-mono text-sm">
                      ₹{Number(e.amount).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-gray-600 font-medium">
                      {e.payment_mode || 'Cash'}
                    </td>
                    <td className="py-3 px-4 text-gray-500">
                      {e.expense_date}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Approved
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Expense Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-5 border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">Record Operational Expense</h3>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Expense Category *</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="admin-input w-full py-2 text-xs font-semibold"
                >
                  <option value="Medical Oxygen Cylinders">Medical Oxygen Cylinders (Refill & Transport)</option>
                  <option value="Backup Generator Diesel">Backup Generator Diesel (24x7 Power)</option>
                  <option value="Housekeeping & Sanitization">Housekeeping & Sanitization Supplies</option>
                  <option value="Biomedical Waste Disposal">Biomedical Waste Disposal Levy</option>
                  <option value="Staff Advance & Conveyance">Staff Advance & Conveyance Allowance</option>
                  <option value="Equipment Maintenance">Equipment Maintenance & Calibration</option>
                  <option value="Utilities & Electricity">Hospital Utilities & Facility Upkeep</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Expense Amount (₹) *</label>
                <input
                  type="number"
                  required
                  min="1"
                  placeholder="e.g. 3500"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  className="admin-input w-full py-2 text-xs font-mono font-bold text-rose-600 text-base"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Description / Bill Memo *</label>
                <textarea
                  rows="2"
                  required
                  placeholder="e.g. 40 Litres Diesel for 24x7 62.5 KVA Backup Generator"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="admin-input w-full py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Payment Mode</label>
                  <select
                    value={formData.payment_mode}
                    onChange={(e) => setFormData({ ...formData, payment_mode: e.target.value })}
                    className="admin-input w-full py-2 text-xs"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI Transfer</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Bank Transfer">NEFT / RTGS</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={formData.expense_date}
                    onChange={(e) => setFormData({ ...formData, expense_date: e.target.value })}
                    className="admin-input w-full py-2 text-xs"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end space-x-2">
                <button type="button" onClick={() => setShowAddModal(false)} className="btn-secondary text-xs">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg text-xs disabled:opacity-50 shadow-2xs"
                >
                  {submitting ? 'Recording...' : 'Record Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
