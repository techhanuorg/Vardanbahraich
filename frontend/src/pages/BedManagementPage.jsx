import React, { useState, useEffect } from 'react';
import { BedDouble, CheckCircle2, AlertCircle, RefreshCw, Plus, UserMinus, ShieldCheck } from 'lucide-react';
import api from '../services/api';

export default function BedManagementPage() {
  const [wards, setWards] = useState([]);
  const [beds, setBeds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedWard, setSelectedWard] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [showAllocateModal, setShowAllocateModal] = useState(false);
  const [targetBed, setTargetBed] = useState(null);

  // Form state
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [expectedDischarge, setExpectedDischarge] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [wardsRes, bedsRes] = await Promise.all([
        api.get('/wards'),
        api.get('/beds')
      ]);
      if (wardsRes.data?.data) setWards(wardsRes.data.data);
      if (bedsRes.data?.data) setBeds(bedsRes.data.data);
    } catch (err) {
      console.warn('Failed to load wards/beds:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const totalBedsCount = beds.length || 22;
  const occupiedBedsCount = beds.filter(b => b.status === 'occupied').length;
  const availableBedsCount = totalBedsCount - occupiedBedsCount;
  const occupancyRate = totalBedsCount > 0 ? Math.round((occupiedBedsCount / totalBedsCount) * 100) : 0;

  const filteredBeds = beds.filter(b => {
    if (selectedWard !== 'all' && b.ward_id !== selectedWard) return false;
    if (selectedStatus !== 'all' && b.status !== selectedStatus) return false;
    return true;
  });

  const handleOpenAllocate = (bed) => {
    setTargetBed(bed);
    setPatientName('');
    setPatientPhone('');
    setNotes('');
    setExpectedDischarge('');
    setShowAllocateModal(true);
  };

  const handleAllocateSubmit = async (e) => {
    e.preventDefault();
    if (!targetBed || !patientName.trim()) return;

    // ⚡ INSTANT OPTIMISTIC UPDATE: Close modal and mark bed occupied immediately (0ms)
    setShowAllocateModal(false);
    const prevBeds = [...beds];
    const allocatedBed = {
      ...targetBed,
      status: 'occupied',
      patient_name: patientName.trim(),
      patient_phone: patientPhone.trim(),
      allocated_at: new Date().toISOString()
    };
    setBeds(prev => prev.map(b => b.id === targetBed.id ? allocatedBed : b));

    try {
      await api.post('/beds/allocate', {
        bed_id: targetBed.id,
        patient_name: patientName.trim(),
        patient_phone: patientPhone.trim(),
        notes: notes.trim(),
        expected_discharge: expectedDischarge || null
      });
    } catch (err) {
      setBeds(prevBeds);
      alert(err.response?.data?.message || 'Failed to allocate bed');
    }
  };

  const handleDischarge = async (bed) => {
    if (!window.confirm(`Discharge patient ${bed.patient_name || 'from this bed'} and mark Bed ${bed.bed_number} as available?`)) return;

    // ⚡ INSTANT OPTIMISTIC UPDATE: Mark bed available immediately (0ms)
    const prevBeds = [...beds];
    setBeds(prev => prev.map(b => b.id === bed.id ? { ...b, status: 'available', patient_name: null, patient_phone: null, allocated_at: null } : b));

    try {
      await api.post(`/beds/${bed.id}/discharge`);
    } catch (err) {
      setBeds(prevBeds);
      alert(err.response?.data?.message || 'Failed to discharge bed');
    }
  };


  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#e5e7eb]">
        <div>
          <h2 className="text-xl font-bold text-[#111827] flex items-center gap-2">
            <BedDouble className="w-5 h-5 text-blue-600" />
            Bed & Ward Management
          </h2>
          <p className="text-xs text-[#6b7280] mt-0.5">
            Real-time inpatient bed occupancy, ward allocations, and patient stay tracking.
          </p>
        </div>

        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button onClick={fetchData} className="btn-secondary text-xs flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="admin-card">
          <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Total Beds</p>
          <p className="text-2xl font-bold text-[#111827] mt-1">{totalBedsCount}</p>
          <p className="text-[11px] text-gray-500 font-medium mt-0.5">5 Operational Wards</p>
        </div>

        <div className="admin-card">
          <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Occupied Beds</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{occupiedBedsCount}</p>
          <p className="text-[11px] text-blue-700 font-medium mt-0.5">Active Inpatients</p>
        </div>

        <div className="admin-card">
          <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Available Beds</p>
          <p className="text-2xl font-bold text-green-600 mt-1">{availableBedsCount}</p>
          <p className="text-[11px] text-green-700 font-medium mt-0.5">Ready for Admission</p>
        </div>

        <div className="admin-card">
          <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wider">Occupancy Rate</p>
          <p className="text-2xl font-bold text-[#111827] mt-1">{occupancyRate}%</p>
          <div className="w-full bg-gray-200 rounded-full h-1.5 mt-2">
            <div 
              className={`h-1.5 rounded-full ${occupancyRate > 75 ? 'bg-red-500' : occupancyRate > 50 ? 'bg-amber-500' : 'bg-blue-600'}`} 
              style={{ width: `${occupancyRate}%` }}
            ></div>
          </div>
        </div>
      </div>

      {/* Wards Overview Strip */}
      <div className="admin-card">
        <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Ward Breakdown</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
          {wards.map((w) => {
            const occ = w.occupied_beds || 0;
            const tot = w.total_beds || 1;
            const pct = Math.round((occ / tot) * 100);
            return (
              <div key={w.id} className="p-2.5 rounded-lg border border-gray-200 bg-gray-50 hover:bg-white transition-colors">
                <p className="text-xs font-bold text-gray-900 truncate">{w.name}</p>
                <div className="flex items-center justify-between text-xs text-gray-600 mt-1">
                  <span>{occ} / {tot} Beds</span>
                  <span className="font-semibold text-blue-700">{pct}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-1 mt-1.5">
                  <div className="bg-blue-600 h-1 rounded-full" style={{ width: `${pct}%` }}></div>
                </div>
                <p className="text-[10px] text-gray-500 mt-1 font-medium">₹{w.charge_per_day} / day</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-white border border-[#e5e7eb] rounded-lg">
        <div className="flex items-center space-x-2 text-xs">
          <label className="font-semibold text-gray-700">Ward:</label>
          <select 
            value={selectedWard} 
            onChange={(e) => setSelectedWard(e.target.value)}
            className="border border-gray-300 rounded px-2 py-1 text-xs bg-white"
          >
            <option value="all">All Wards</option>
            {wards.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>

          <label className="font-semibold text-gray-700 ml-3">Status:</label>
          <select 
            value={selectedStatus} 
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="border border-gray-300 rounded px-2 py-1 text-xs bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="available">Available</option>
            <option value="occupied">Occupied</option>
          </select>
        </div>

        <div className="text-xs text-gray-500 font-medium">
          Showing {filteredBeds.length} of {totalBedsCount} Beds
        </div>
      </div>

      {/* Beds Visual Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {filteredBeds.map((bed) => {
          const isOccupied = bed.status === 'occupied';
          return (
            <div 
              key={bed.id} 
              className={`p-3 rounded-lg border transition-all ${
                isOccupied 
                  ? 'border-blue-300 bg-blue-50/40 shadow-xs' 
                  : 'border-green-300 bg-white hover:border-green-500'
              }`}
            >
              <div className="flex items-center justify-between pb-2 border-b border-gray-200">
                <div className="flex items-center space-x-2">
                  <span className="font-bold text-sm text-gray-900">{bed.bed_number}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isOccupied ? 'bg-blue-100 text-blue-800' : 'bg-green-100 text-green-800'
                  }`}>
                    {isOccupied ? 'Occupied' : 'Available'}
                  </span>
                </div>
                <span className="text-[11px] text-gray-500 truncate max-w-[100px]">{bed.ward_name}</span>
              </div>

              {isOccupied ? (
                <div className="py-2 space-y-1 text-xs">
                  <p className="font-bold text-gray-900 truncate">👤 {bed.patient_name}</p>
                  <p className="text-gray-600 text-[11px]">📞 {bed.patient_phone || 'No phone recorded'}</p>
                  {bed.notes && (
                    <p className="text-[11px] text-gray-500 italic truncate">📋 {bed.notes}</p>
                  )}
                  <p className="text-[10px] text-gray-400 mt-1">
                    Admitted: {bed.allocated_at ? new Date(bed.allocated_at).toLocaleDateString() : 'Active'}
                  </p>
                  <div className="pt-2">
                    <button 
                      onClick={() => handleDischarge(bed)}
                      className="w-full py-1 text-xs font-semibold rounded bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 flex items-center justify-center gap-1 transition-colors"
                    >
                      <UserMinus className="w-3.5 h-3.5" /> Discharge Patient
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-3 text-center">
                  <p className="text-xs text-green-700 font-medium">Ready for Inpatient</p>
                  <button 
                    onClick={() => handleOpenAllocate(bed)}
                    className="mt-3 w-full py-1 text-xs font-semibold rounded bg-blue-600 text-white hover:bg-blue-700 flex items-center justify-center gap-1 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> Allocate Bed
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Allocate Bed Modal */}
      {showAllocateModal && targetBed && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="font-bold text-base text-gray-900">
                Allocate Bed: {targetBed.bed_number}
              </h3>
              <button 
                onClick={() => setShowAllocateModal(false)}
                className="text-gray-400 hover:text-gray-600 font-bold text-lg"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleAllocateSubmit} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Ward</label>
                <input 
                  type="text" 
                  value={targetBed.ward_name} 
                  disabled 
                  className="w-full bg-gray-100 border border-gray-300 rounded px-2.5 py-1.5 text-xs text-gray-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Patient Full Name *</label>
                <input 
                  type="text" 
                  required
                  placeholder="e.g. Ramesh Chandra"
                  value={patientName} 
                  onChange={(e) => setPatientName(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Patient Contact Phone</label>
                <input 
                  type="text" 
                  placeholder="e.g. +91 98765 43210"
                  value={patientPhone} 
                  onChange={(e) => setPatientPhone(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Expected Discharge Date</label>
                <input 
                  type="date" 
                  value={expectedDischarge} 
                  onChange={(e) => setExpectedDischarge(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Admission Diagnosis / Notes</label>
                <textarea 
                  rows={2}
                  placeholder="e.g. Post-fever observation, IV fluids ongoing"
                  value={notes} 
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                ></textarea>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-gray-200">
                <button 
                  type="button" 
                  onClick={() => setShowAllocateModal(false)}
                  className="px-3 py-1.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-100 font-medium"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={submitting}
                  className="px-4 py-1.5 rounded bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-50"
                >
                  {submitting ? 'Allocating...' : 'Confirm Allocation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
