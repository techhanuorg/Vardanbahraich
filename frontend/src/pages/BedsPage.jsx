import React, { useState, useEffect } from 'react';
import { BedDouble, CheckCircle2, User, Clock, AlertCircle, RefreshCw, X, Plus, LogOut } from 'lucide-react';
import api from '../services/api';

export default function BedsPage() {
  const [beds, setBeds] = useState([]);
  const [wards, setWards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedWard, setSelectedWard] = useState('ALL');
  
  // Allocate Modal state
  const [showAllocateModal, setShowAllocateModal] = useState(false);
  const [selectedBed, setSelectedBed] = useState(null);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  const fetchBedsData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/beds');
      if (res.data?.data) {
        setBeds(res.data.data.beds || []);
        setWards(res.data.data.wards || []);
      }
    } catch (err) {
      console.warn('Failed to fetch beds:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBedsData();
  }, []);

  const handleOpenAllocate = (bed) => {
    setSelectedBed(bed);
    setPatientName('');
    setPatientPhone('');
    setNotes('');
    setShowAllocateModal(true);
  };

  const handleAllocateSubmit = async (e) => {
    e.preventDefault();
    if (!selectedBed || !patientName.trim()) return;

    setSubmitting(true);
    try {
      const res = await api.post('/beds/allocate', {
        bedId: selectedBed.id,
        patientName,
        patientPhone,
        notes
      });
      setMessage({ type: 'success', text: res.data?.message || 'Bed allocated successfully' });
      setShowAllocateModal(false);
      fetchBedsData();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to allocate bed' });
    } finally {
      setSubmitting(false);
      setTimeout(() => setMessage(null), 5000);
    }
  };

  const handleDischarge = async (bed) => {
    if (!window.confirm(`Are you sure you want to discharge ${bed.patient_name || 'this patient'} from ${bed.bed_number}?`)) {
      return;
    }

    try {
      const res = await api.post(`/beds/${bed.id}/discharge`);
      setMessage({ type: 'success', text: res.data?.message || 'Patient discharged successfully' });
      fetchBedsData();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Discharge failed' });
    } finally {
      setTimeout(() => setMessage(null), 5000);
    }
  };

  const filteredBeds = selectedWard === 'ALL' 
    ? beds 
    : beds.filter(b => b.ward_id === selectedWard);

  const totalCount = beds.length;
  const occupiedCount = beds.filter(b => b.status === 'occupied').length;
  const availableCount = beds.filter(b => b.status === 'available').length;
  const cleaningCount = beds.filter(b => b.status === 'cleaning').length;

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#e5e7eb] gap-2">
        <div>
          <h2 className="text-xl font-bold text-[#111827]">Beds & IPD Ward Management</h2>
          <p className="text-xs text-[#6b7280]">Real-time hospital bed allocations, occupancy tracker & discharge workflows.</p>
        </div>

        <div className="flex items-center space-x-2">
          <button onClick={fetchBedsData} className="btn-secondary text-xs flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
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

      {/* KPI Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500 uppercase">Total Beds</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{totalCount}</p>
          <p className="text-[11px] text-gray-500">Across 5 hospital wards</p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500 uppercase">Occupied Beds</p>
          <p className="text-2xl font-bold text-rose-600 mt-1">{occupiedCount}</p>
          <p className="text-[11px] text-rose-600 font-medium">{Math.round((occupiedCount / (totalCount || 1)) * 100)}% Occupancy Rate</p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500 uppercase">Available Beds</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{availableCount}</p>
          <p className="text-[11px] text-emerald-600 font-medium">Ready for admission</p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs">
          <p className="text-xs font-semibold text-gray-500 uppercase">Sanitizing / Cleaning</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{cleaningCount}</p>
          <p className="text-[11px] text-amber-600 font-medium">Post-discharge sterilization</p>
        </div>
      </div>

      {/* Ward Filter Buttons */}
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          onClick={() => setSelectedWard('ALL')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            selectedWard === 'ALL'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
          }`}
        >
          All Wards ({beds.length})
        </button>
        {wards.map((w) => {
          const count = beds.filter(b => b.ward_id === w.id).length;
          return (
            <button
              key={w.id}
              onClick={() => setSelectedWard(w.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                selectedWard === w.id
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {w.name} ({count})
            </button>
          );
        })}
      </div>

      {/* Bed Grid Display */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
        {filteredBeds.map((bed) => {
          const isOccupied = bed.status === 'occupied';
          const isAvailable = bed.status === 'available';
          const isCleaning = bed.status === 'cleaning';

          return (
            <div 
              key={bed.id} 
              className={`bg-white rounded-xl border p-4 shadow-2xs flex flex-col justify-between transition-shadow hover:shadow-md ${
                isOccupied 
                  ? 'border-rose-200 ring-1 ring-rose-100' 
                  : (isAvailable ? 'border-emerald-200' : 'border-amber-200')
              }`}
            >
              <div>
                {/* Header: Bed # and Status Badge */}
                <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                  <div className="flex items-center space-x-2">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs ${
                      isOccupied 
                        ? 'bg-rose-100 text-rose-700' 
                        : (isAvailable ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')
                    }`}>
                      <BedDouble className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-gray-900 leading-tight">{bed.bed_number}</h4>
                      <p className="text-[10px] text-gray-500">{bed.ward_name}</p>
                    </div>
                  </div>

                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${
                    isOccupied 
                      ? 'bg-rose-50 text-rose-700 border border-rose-200' 
                      : (isAvailable ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200')
                  }`}>
                    {bed.status}
                  </span>
                </div>

                {/* Patient Information if Occupied */}
                {isOccupied ? (
                  <div className="mt-3 space-y-1.5 text-xs text-gray-700 bg-rose-50/50 p-2.5 rounded-lg border border-rose-100">
                    <p className="font-bold text-gray-900 flex items-center gap-1.5 truncate">
                      <User className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      {bed.patient_name}
                    </p>
                    {bed.patient_phone && (
                      <p className="text-gray-600 text-[11px] pl-5">📞 {bed.patient_phone}</p>
                    )}
                    {bed.notes && (
                      <p className="text-[11px] text-gray-600 pl-5 italic truncate">"{bed.notes}"</p>
                    )}
                    {bed.allocated_at && (
                      <p className="text-[10px] text-gray-400 pl-5">
                        Admitted: {new Date(bed.allocated_at).toLocaleDateString('en-IN')}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="mt-3 p-3 text-center text-xs text-gray-400 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                    {isAvailable ? '✨ Ready for patient admission' : '🧹 Sterilization in progress'}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="mt-4 pt-2 border-t border-gray-100 flex items-center justify-end">
                {isAvailable && (
                  <button
                    onClick={() => handleOpenAllocate(bed)}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-1.5 px-3 rounded-lg text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> Allocate Patient
                  </button>
                )}

                {isOccupied && (
                  <button
                    onClick={() => handleDischarge(bed)}
                    className="w-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold py-1.5 px-3 rounded-lg text-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Discharge Patient
                  </button>
                )}

                {isCleaning && (
                  <button
                    onClick={() => handleDischarge(bed)}
                    className="w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-semibold py-1.5 px-3 rounded-lg text-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Mark Ready
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Allocate Bed Modal */}
      {showAllocateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-5 border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div>
                <h3 className="text-base font-bold text-gray-900">Allocate Bed: {selectedBed?.bed_number}</h3>
                <p className="text-xs text-gray-500">{selectedBed?.ward_name}</p>
              </div>
              <button 
                onClick={() => setShowAllocateModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAllocateSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Patient Full Name *</label>
                <input 
                  type="text" 
                  required
                  placeholder="Enter Patient Full Name" 
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="admin-input w-full py-2 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Mobile / WhatsApp Number</label>
                <input 
                  type="tel" 
                  placeholder="e.g. 9876543210" 
                  value={patientPhone}
                  onChange={(e) => setPatientPhone(e.target.value)}
                  className="admin-input w-full py-2 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Admission Diagnosis / Clinical Notes</label>
                <textarea 
                  rows="2"
                  placeholder="e.g. Acute Respiratory Infection / Post-Trauma observation" 
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="admin-input w-full py-2 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowAllocateModal(false)}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg text-xs disabled:opacity-50 shadow-2xs"
                >
                  {submitting ? 'Allocating...' : 'Confirm Bed Allocation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
