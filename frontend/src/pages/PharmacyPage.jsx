import React, { useState, useEffect } from 'react';
import {
  Pill, Plus, RefreshCw, AlertTriangle, PackageCheck, ShoppingCart,
  Printer, Search, Trash2, CheckCircle2, FileText, X
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { printPharmacyInvoicePdf } from '../utils/pdfPrint';

export default function PharmacyPage() {
  const { canAction } = useAuth();
  const [activeTab, setActiveTab] = useState('pos'); // 'pos' | 'inventory' | 'sales' | 'rx'
  const [items, setItems] = useState([]);
  const [alerts, setAlerts] = useState({ lowStock: [], expiringSoon: [], expired: [] });
  const [sales, setSales] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [stockFilter, setStockFilter] = useState('all');

  // Inventory Modal
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [itemForm, setItemForm] = useState({
    name: '',
    generic_name: '',
    category: 'Tablet',
    batch_no: '',
    expiry_date: '2028-12-31',
    stock_qty: 50,
    reorder_level: 10,
    mrp: 0,
    sale_price: 0,
    gst_percent: 5,
    manufacturer: ''
  });

  // POS Cart State
  const [cart, setCart] = useState([]);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [billingBusy, setBillingBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const fetchAll = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [invRes, alertRes, salesRes, rxRes] = await Promise.all([
        api.get('/pharmacy/items'),
        api.get('/pharmacy/alerts'),
        api.get('/pharmacy/sales').catch(() => ({ data: { data: [] } })),
        api.get('/prescriptions').catch(() => ({ data: { data: [] } }))
      ]);
      setItems(invRes.data?.data || []);
      setAlerts(alertRes.data?.data || { lowStock: [], expiringSoon: [], expired: [] });
      setSales(salesRes.data?.data || []);
      setPrescriptions(rxRes.data?.data || []);
    } catch (e) {
      console.warn('Pharmacy fetch warning:', e.message);
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll(true);
  }, []);

  const openAddItem = (existing = null) => {
    setEditingItem(existing);
    if (existing) {
      setItemForm({
        name: existing.name || '',
        generic_name: existing.generic_name || '',
        category: existing.category || 'Tablet',
        batch_no: existing.batch_no || '',
        expiry_date: existing.expiry_date || '2028-12-31',
        stock_qty: existing.stock_qty ?? 0,
        reorder_level: existing.reorder_level ?? 10,
        mrp: existing.mrp ?? 0,
        sale_price: existing.sale_price ?? 0,
        gst_percent: existing.gst_percent ?? 5,
        manufacturer: existing.manufacturer || ''
      });
    } else {
      setItemForm({
        name: '',
        generic_name: '',
        category: 'Tablet',
        batch_no: 'B-' + Math.floor(100 + Math.random() * 900),
        expiry_date: '2028-12-31',
        stock_qty: 50,
        reorder_level: 10,
        mrp: 0,
        sale_price: 0,
        gst_percent: 5,
        manufacturer: ''
      });
    }
    setShowItemModal(true);
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    try {
      if (editingItem?.id) {
        await api.put(`/pharmacy/items/${editingItem.id}`, itemForm);
      } else {
        await api.post('/pharmacy/items', itemForm);
      }
      setShowItemModal(false);
      setNotice('Inventory medicine updated!');
      setTimeout(() => setNotice(''), 3000);
      fetchAll(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save medicine');
    }
  };

  const handleDeleteItem = async (item) => {
    if (!window.confirm(`Delete "${item.name}" from pharmacy stock?`)) return;
    try {
      await api.delete(`/pharmacy/items/${item.id}`);
      fetchAll(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete');
    }
  };

  const addToCart = (item) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.itemId === item.id);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [
        ...prev,
        {
          itemId: item.id,
          name: item.name,
          batch_no: item.batch_no,
          unitPrice: Number(item.sale_price || item.mrp || 0),
          gstPercent: Number(item.gst_percent || 0),
          quantity: 1,
          maxStock: Number(item.stock_qty || 0)
        }
      ];
    });
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setBillingBusy(true);
    try {
      const res = await api.post('/pharmacy/sales', {
        patientName: patientName.trim() || 'Walk-in Patient',
        patientPhone: patientPhone.trim(),
        items: cart.map((c) => ({ itemId: c.itemId, name: c.name, quantity: c.quantity, unitPrice: c.unitPrice, gstPercent: c.gstPercent })),
        discountAmount: Number(discountAmount || 0),
        paymentMode
      });
      setCart([]);
      setPatientName('');
      setPatientPhone('');
      setDiscountAmount(0);
      if (res.data?.queuedOffline) {
        setNotice(res.data.message);
      } else if (res.data?.data) {
        setNotice(`Pharmacy invoice ${res.data.data.sale_no} billed!`);
        printPharmacyInvoicePdf(res.data.data);
      }
      fetchAll(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to generate pharmacy bill');
    } finally {
      setBillingBusy(false);
    }
  };

  const handleDispenseFromRx = async (rx) => {
    try {
      const res = await api.post(`/pharmacy/sales/from-rx/${rx.id}`, {
        paymentMode: 'Cash',
        discountAmount: 0
      });
      const sale = res.data?.data?.sale;
      const unmatched = res.data?.data?.unmatchedMedicines || [];
      if (sale) {
        printPharmacyInvoicePdf(sale);
      }
      setNotice(
        unmatched.length > 0
          ? `Billed in-stock items (${sale?.sale_no}). Not in stock: ${unmatched.join(', ')}`
          : `All Rx medicines dispensed (${sale?.sale_no})!`
      );
      fetchAll(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Could not dispense Rx from pharmacy stock');
    }
  };

  const filteredItems = items.filter((item) => {
    if (stockFilter === 'low_stock' && !item.isLowStock) return false;
    if (stockFilter === 'expiring' && !item.isExpiringSoon && !item.isExpired) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        (item.generic_name || '').toLowerCase().includes(q) ||
        (item.batch_no || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const cartSubtotal = cart.reduce((acc, c) => acc + c.unitPrice * c.quantity, 0);
  const cartGst = cart.reduce((acc, c) => acc + (c.unitPrice * c.quantity * c.gstPercent) / 100, 0);
  const cartNet = Math.max(0, cartSubtotal + cartGst - Number(discountAmount || 0));

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200 gap-2">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <Pill className="w-5 h-5 text-emerald-700" />
            In-House Pharmacy &amp; Medical Store
          </h2>
          <p className="text-xs text-gray-700 mt-0.5">
            Batch/expiry tracking, low-stock alerts, POS billing, and 1-click dispensing from OPD Digital Prescriptions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canAction('manage_pharmacy_stock') && (
            <button type="button" onClick={() => openAddItem(null)} className="btn-primary text-xs">
              <Plus className="w-3.5 h-3.5" /> Add Medicine Stock
            </button>
          )}
          <button type="button" onClick={() => fetchAll(true)} className="btn-secondary text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {notice && (
        <div className="admin-card bg-emerald-50 border-emerald-300 text-emerald-900 text-xs font-semibold flex items-center justify-between py-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Alerts Summary Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="admin-card p-3 border-l-4 border-l-blue-700">
          <p className="text-xs font-semibold text-gray-700 uppercase">Total Medicines</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{items.length}</p>
        </div>
        <div className="admin-card p-3 border-l-4 border-l-amber-600">
          <p className="text-xs font-semibold text-gray-700 uppercase">Low Stock (&le;10)</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">{alerts.lowStock?.length || 0}</p>
        </div>
        <div className="admin-card p-3 border-l-4 border-l-orange-600">
          <p className="text-xs font-semibold text-gray-700 uppercase">Expiring (&le;30d)</p>
          <p className="text-2xl font-bold text-orange-700 mt-1">{alerts.expiringSoon?.length || 0}</p>
        </div>
        <div className="admin-card p-3 border-l-4 border-l-rose-700">
          <p className="text-xs font-semibold text-gray-700 uppercase">Expired Batches</p>
          <p className="text-2xl font-bold text-rose-700 mt-1">{alerts.expired?.length || 0}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2 text-xs">
        {[
          { id: 'pos', label: 'POS Counter Billing', icon: ShoppingCart },
          { id: 'rx', label: `Dispense from OPD Rx (${prescriptions.length})`, icon: FileText },
          { id: 'inventory', label: `Medicine Stock (${items.length})`, icon: PackageCheck },
          { id: 'sales', label: `Pharmacy Sales History (${sales.length})`, icon: Printer }
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded-md font-semibold flex items-center gap-1.5 border cursor-pointer ${
                activeTab === t.id
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* POS Billing View */}
      {activeTab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 admin-card space-y-3">
            <div className="flex flex-wrap gap-2 items-center justify-between">
              <div className="relative flex-1 min-w-[200px]">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search medicine by name, salt or batch..."
                  className="admin-input pl-8 text-xs"
                />
                <Search className="w-3.5 h-3.5 text-gray-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
              </div>
              <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} className="admin-input w-auto text-xs">
                <option value="all">All Batches</option>
                <option value="low_stock">Low Stock Only</option>
                <option value="expiring">Expiring / Expired</option>
              </select>
            </div>

            <div className="overflow-x-auto max-h-[420px]">
              <table className="admin-table text-xs">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th>Batch / Exp</th>
                    <th>Stock</th>
                    <th>Price</th>
                    <th>Add</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.length === 0 ? (
                    <tr><td colSpan={5} className="text-center py-6 text-gray-600">No medicines added yet. Click "Add Medicine Stock" above to seed inventory.</td></tr>
                  ) : filteredItems.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <div className="font-bold text-gray-900">{m.name}</div>
                        <div className="text-[11px] text-gray-600">{m.generic_name || m.category}</div>
                      </td>
                      <td>
                        <span className="font-mono text-[11px]">{m.batch_no || '-'}</span>
                        <div className={`text-[11px] font-semibold ${m.isExpired ? 'text-rose-700' : m.isExpiringSoon ? 'text-amber-700' : 'text-gray-600'}`}>
                          {m.expiry_date || 'N/A'} {m.isExpired ? '(EXPIRED)' : m.isExpiringSoon ? '(EXP SOON)' : ''}
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${m.isLowStock ? 'badge-warning' : 'badge-success'}`}>
                          {m.stock_qty} units
                        </span>
                      </td>
                      <td className="font-bold">₹{Number(m.sale_price || m.mrp || 0).toFixed(2)}</td>
                      <td>
                        <button
                          type="button"
                          disabled={m.stock_qty <= 0 || m.isExpired}
                          onClick={() => addToCart(m)}
                          className="btn-primary py-1 px-2.5 text-xs disabled:opacity-40"
                        >
                          + Add
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right POS Cart */}
          <form onSubmit={handleCheckout} className="admin-card space-y-3 h-fit">
            <h3 className="font-bold text-sm text-gray-900 flex items-center gap-1.5 border-b pb-2">
              <ShoppingCart className="w-4 h-4 text-blue-700" /> Current Medicine Bill
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <input
                type="text"
                placeholder="Patient Name (or Walk-in)"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                className="admin-input text-xs"
              />
              <input
                type="text"
                placeholder="Mobile Phone"
                value={patientPhone}
                onChange={(e) => setPatientPhone(e.target.value)}
                className="admin-input text-xs"
              />
            </div>

            {cart.length === 0 ? (
              <p className="text-xs text-gray-600 py-4 text-center border border-dashed rounded">Add medicines from stock list to build bill.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {cart.map((c, idx) => (
                  <div key={c.itemId} className="flex items-center justify-between gap-2 border-b pb-1.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{c.name}</p>
                      <p className="text-[11px] text-gray-600">₹{c.unitPrice} × {c.quantity} (+{c.gstPercent}% GST)</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        min="1"
                        max={c.maxStock || 999}
                        value={c.quantity}
                        onChange={(e) => {
                          const q = Math.max(1, parseInt(e.target.value || 1, 10));
                          setCart((prev) => prev.map((it, i) => (i === idx ? { ...it, quantity: q } : it)));
                        }}
                        className="admin-input w-14 py-1 text-center text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-700 px-1.5 font-bold cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="font-semibold block mb-1">Discount (₹)</label>
                <input type="number" min="0" value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} className="admin-input text-xs" />
              </div>
              <div>
                <label className="font-semibold block mb-1">Payment Mode</label>
                <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} className="admin-input text-xs">
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Card">Card</option>
                </select>
              </div>
            </div>

            <div className="bg-blue-50 p-2.5 rounded text-xs space-y-1 border border-blue-200">
              <div className="flex justify-between"><span>Subtotal:</span><span>₹{cartSubtotal.toFixed(2)}</span></div>
              <div className="flex justify-between"><span>GST:</span><span>₹{cartGst.toFixed(2)}</span></div>
              <div className="flex justify-between font-bold text-sm text-blue-800 border-t border-blue-200 pt-1">
                <span>Payable:</span><span>₹{cartNet.toFixed(2)}</span>
              </div>
            </div>

            <button type="submit" disabled={cart.length === 0 || billingBusy} className="btn-primary w-full justify-center py-2 disabled:opacity-50">
              <CheckCircle2 className="w-4 h-4" />
              <span>{billingBusy ? 'Generating Invoice...' : 'Generate Bill & Print PDF'}</span>
            </button>
          </form>
        </div>
      )}

      {/* Dispense Directly from OPD Prescriptions */}
      {activeTab === 'rx' && (
        <div className="admin-card overflow-x-auto">
          <table className="admin-table text-xs">
            <thead>
              <tr>
                <th>Rx Code</th>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Medicines</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {prescriptions.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-6 text-gray-600">No OPD Digital Prescriptions recorded yet.</td></tr>
              ) : prescriptions.map((rx) => (
                <tr key={rx.id}>
                  <td className="font-mono font-bold text-blue-800">{rx.rx_code}</td>
                  <td>
                    <div className="font-semibold">{rx.patient_name}</div>
                    <div className="text-[11px] text-gray-600">{rx.patient_phone}</div>
                  </td>
                  <td>{rx.doctor_name}</td>
                  <td className="max-w-xs">
                    {(rx.medicines || []).map((m, i) => (
                      <div key={i} className="text-[11px]">{m.name} ({m.dosage}) × {m.durationDays}d</div>
                    ))}
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => handleDispenseFromRx(rx)}
                      className="btn-primary text-xs py-1 px-2.5"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" /> Bill In-Stock Meds
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Full Inventory View */}
      {activeTab === 'inventory' && (
        <div className="admin-card overflow-x-auto">
          <table className="admin-table text-xs">
            <thead>
              <tr>
                <th>SKU / Medicine</th>
                <th>Batch No</th>
                <th>Expiry Date</th>
                <th>Qty in Stock</th>
                <th>MRP / Sale</th>
                <th>GST %</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((m) => (
                <tr key={m.id}>
                  <td>
                    <div className="font-bold">{m.name}</div>
                    <div className="text-[11px] text-gray-600">{m.sku} • {m.generic_name}</div>
                  </td>
                  <td className="font-mono">{m.batch_no}</td>
                  <td className={m.isExpired ? 'text-rose-700 font-bold' : m.isExpiringSoon ? 'text-amber-700 font-bold' : ''}>
                    {m.expiry_date || '-'}
                  </td>
                  <td>
                    <span className={`badge ${m.isLowStock ? 'badge-danger' : 'badge-success'}`}>
                      {m.stock_qty} (Min {m.reorder_level})
                    </span>
                  </td>
                  <td>₹{m.mrp} / <strong>₹{m.sale_price}</strong></td>
                  <td>{m.gst_percent}%</td>
                  <td className="space-x-2 whitespace-nowrap">
                    {canAction('manage_pharmacy_stock') && (
                      <>
                        <button type="button" onClick={() => openAddItem(m)} className="text-blue-700 font-semibold hover:underline cursor-pointer">Edit</button>
                        <button type="button" onClick={() => handleDeleteItem(m)} className="text-rose-700 font-semibold hover:underline cursor-pointer">Delete</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Sales History */}
      {activeTab === 'sales' && (
        <div className="admin-card overflow-x-auto">
          <table className="admin-table text-xs">
            <thead>
              <tr>
                <th>Sale No</th>
                <th>Patient</th>
                <th>Items</th>
                <th>Mode</th>
                <th>Total Paid</th>
                <th>Invoice PDF</th>
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id}>
                  <td className="font-mono font-bold text-emerald-700">{s.sale_no}</td>
                  <td>
                    <div className="font-semibold">{s.patient_name}</div>
                    <div className="text-[11px] text-gray-600">{s.patient_phone}</div>
                  </td>
                  <td>{(s.items || []).map((i) => `${i.name} × ${i.quantity}`).join(', ')}</td>
                  <td>{s.payment_mode}</td>
                  <td className="font-bold">₹{Number(s.total_amount || 0).toFixed(2)}</td>
                  <td>
                    <button type="button" onClick={() => printPharmacyInvoicePdf(s)} className="btn-secondary py-1 px-2.5 text-xs">
                      <Printer className="w-3.5 h-3.5" /> PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Medicine Modal */}
      {showItemModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-lg w-full p-5 space-y-3 shadow-2xl border border-gray-200 text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-bold text-sm">{editingItem ? 'Update Medicine Stock' : 'Add New Pharmacy Medicine'}</h3>
              <button type="button" onClick={() => setShowItemModal(false)} className="text-lg font-bold">&times;</button>
            </div>
            <form onSubmit={handleSaveItem} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-semibold block mb-1">Brand / Medicine Name *</label>
                  <input required type="text" value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} className="admin-input" placeholder="e.g. Dolo 650mg" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Generic Composition</label>
                  <input type="text" value={itemForm.generic_name} onChange={(e) => setItemForm({ ...itemForm, generic_name: e.target.value })} className="admin-input" placeholder="e.g. Paracetamol" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Batch Number</label>
                  <input type="text" value={itemForm.batch_no} onChange={(e) => setItemForm({ ...itemForm, batch_no: e.target.value })} className="admin-input" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Expiry Date</label>
                  <input type="date" value={itemForm.expiry_date} onChange={(e) => setItemForm({ ...itemForm, expiry_date: e.target.value })} className="admin-input" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Stock Quantity</label>
                  <input type="number" min="0" value={itemForm.stock_qty} onChange={(e) => setItemForm({ ...itemForm, stock_qty: e.target.value })} className="admin-input" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Low-Stock Reorder Alert Level</label>
                  <input type="number" min="1" value={itemForm.reorder_level} onChange={(e) => setItemForm({ ...itemForm, reorder_level: e.target.value })} className="admin-input" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">MRP (₹)</label>
                  <input type="number" step="0.01" value={itemForm.mrp} onChange={(e) => setItemForm({ ...itemForm, mrp: e.target.value })} className="admin-input" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Sale Price (₹)</label>
                  <input type="number" step="0.01" value={itemForm.sale_price} onChange={(e) => setItemForm({ ...itemForm, sale_price: e.target.value })} className="admin-input" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t">
                <button type="button" onClick={() => setShowItemModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Save Medicine</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
