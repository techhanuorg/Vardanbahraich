import React, { useState, useEffect } from 'react';
import { Plus, Edit, Trash2, Calendar, Check, AlertCircle, Phone, Stethoscope, Clock, ShieldAlert, UserCheck, UserX } from 'lucide-react';
import api from '../services/api';

const DEFAULT_AVATARS = [
  'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=300&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1594824813566-88855ce78347?w=300&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=300&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=300&auto=format&fit=crop&q=80'
];

export default function DoctorsPage() {
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingDoc, setEditingDoc] = useState(null);
  const [deletingDocId, setDeletingDocId] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    specialization: '',
    department: 'General Medicine',
    qualification: 'MBBS, MD',
    experience_years: 5,
    languages: 'Hindi, English',
    consultation_fee: 400,
    photo_url: DEFAULT_AVATARS[0],
    available_days: 'Mon - Sat',
    available_time: '09:00 AM - 08:00 PM',
    status: 'active'
  });

  const loadDoctors = async () => {
    try {
      setLoading(true);
      const res = await api.get('/doctors');
      if (res.data && res.data.data) {
        setDoctors(res.data.data);
      }
    } catch (err) {
      console.warn('Backend doctors fetch error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDoctors();
  }, []);

  const handleOpenAddModal = () => {
    setEditingDoc(null);
    setFormData({
      name: '',
      specialization: '',
      department: 'General Medicine',
      qualification: 'MBBS, MD',
      experience_years: 5,
      languages: 'Hindi, English',
      consultation_fee: 400,
      photo_url: DEFAULT_AVATARS[Math.floor(Math.random() * DEFAULT_AVATARS.length)],
      available_days: 'Mon - Sat',
      available_time: '09:00 AM - 08:00 PM',
      status: 'active'
    });
    setShowAddModal(true);
  };

  const handleOpenEditModal = (doc) => {
    setEditingDoc(doc);
    setFormData({
      name: doc.name || '',
      specialization: doc.specialization || '',
      department: doc.department || 'General Medicine',
      qualification: doc.qualification || 'MBBS',
      experience_years: doc.experience_years || 5,
      languages: Array.isArray(doc.languages) ? doc.languages.join(', ') : (doc.languages || 'Hindi, English'),
      consultation_fee: doc.consultation_fee || 400,
      photo_url: doc.photo_url || DEFAULT_AVATARS[0],
      available_days: doc.available_days || 'Mon - Sat',
      available_time: doc.available_hours ? `${doc.available_hours.start} - ${doc.available_hours.end}` : '09:00 AM - 08:00 PM',
      status: doc.status || 'active'
    });
    setShowAddModal(true);
  };

  const handleSaveDoctor = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    try {
      if (editingDoc) {
        // Update existing doctor
        await api.put(`/doctors/${editingDoc.id}`, formData);
        setDoctors(doctors.map(d => d.id === editingDoc.id ? { ...d, ...formData } : d));
      } else {
        // Create new doctor
        const res = await api.post('/doctors', formData);
        const newObj = res.data?.data || { id: 'doc_' + Date.now(), ...formData };
        setDoctors([newObj, ...doctors]);
      }
    } catch (err) {
      if (editingDoc) {
        setDoctors(doctors.map(d => d.id === editingDoc.id ? { ...d, ...formData } : d));
      } else {
        setDoctors([{ id: 'doc_' + Date.now(), ...formData }, ...doctors]);
      }
    }

    setShowAddModal(false);
  };

  const handleDeleteDoctor = async (id) => {
    try {
      await api.delete(`/doctors/${id}`);
      setDoctors(doctors.filter(d => d.id !== id));
    } catch (err) {
      setDoctors(doctors.filter(d => d.id !== id));
    }
    setDeletingDocId(null);
  };

  const handleSetDoctorStatus = async (id, newStatus) => {
    try {
      await api.put(`/doctors/${id}`, { status: newStatus });
      setDoctors(doctors.map(d => d.id === id ? { ...d, status: newStatus } : d));
    } catch (err) {
      setDoctors(doctors.map(d => d.id === id ? { ...d, status: newStatus } : d));
    }
  };

  return (
    <div className="space-y-4">
      {/* Page Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200">
        <div>
          <h2 className="text-xl font-bold text-gray-900 tracking-tight">Hospital Doctors Management</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Keval wahi doctors WhatsApp par dikhenge jinhe aap yahan add karenge. Leave par hone par appointment block rehti hai.
          </p>
        </div>

        <button 
          onClick={handleOpenAddModal}
          className="btn-primary mt-2 sm:mt-0 inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> + Add New Doctor
        </button>
      </div>

      {/* Loading state */}
      {loading ? (
        <div className="py-12 text-center text-xs text-gray-500">Loading doctor profiles...</div>
      ) : doctors.length === 0 ? (
        /* Empty State: When no doctors are added yet */
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center space-y-3 shadow-xs">
          <div className="w-14 h-14 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
            <Stethoscope className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-gray-900">No Doctors Added Yet</h3>
          <p className="text-xs text-gray-500 max-w-md mx-auto">
            Aapne abhi tak koi doctor add nahi kiya hai. Apne hospital ke doctors add karne ke liye neeche diye gaye button par click karein. WhatsApp par keval aapke dwara add kiye gaye active doctors hi aayenge.
          </p>
          <div className="pt-2">
            <button onClick={handleOpenAddModal} className="btn-primary inline-flex items-center gap-1.5 text-xs py-2 px-4">
              <Plus className="w-4 h-4" /> Add Doctor Profile
            </button>
          </div>
        </div>
      ) : (
        /* Doctors Grid Cards */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {doctors.map((d) => {
            const isLeave = d.status === 'on_leave' || d.status === 'leave';
            const isActive = d.status === 'active' || d.status === 'Active';

            return (
              <div 
                key={d.id} 
                className={`admin-card flex flex-col justify-between space-y-3 transition-colors ${
                  isLeave ? 'border-amber-300 bg-amber-50/20' : (!isActive ? 'border-gray-200 opacity-75' : 'hover:border-blue-300')
                }`}
              >
                {/* Top Doctor Info & Photo */}
                <div className="flex items-start space-x-3">
                  <img 
                    src={d.photo_url || DEFAULT_AVATARS[0]} 
                    alt={d.name}
                    className="w-16 h-16 rounded-md object-cover border border-gray-200 shadow-2xs shrink-0"
                    onError={(e) => {
                      e.target.src = DEFAULT_AVATARS[0];
                    }}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <h3 className="font-bold text-gray-900 text-sm truncate">{d.name}</h3>
                      {isActive && (
                        <span className="badge badge-success shrink-0 text-[10px]">
                          Active (On Duty)
                        </span>
                      )}
                      {isLeave && (
                        <span className="bg-amber-100 text-amber-800 border border-amber-300 font-bold px-2 py-0.5 rounded-full text-[10px] shrink-0 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> On Leave (Chhutti)
                        </span>
                      )}
                      {!isActive && !isLeave && (
                        <span className="badge badge-danger shrink-0 text-[10px]">
                          Inactive
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-blue-600 mt-0.5 truncate">{d.specialization}</p>
                    <p className="text-[11px] text-gray-500 truncate mt-0.5">{d.qualification || 'MBBS'} • {d.department}</p>
                  </div>
                </div>

                {/* Doctor Specifications Box */}
                <div className="text-xs space-y-1.5 bg-gray-50 p-3 border border-gray-200 rounded-md text-gray-600">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-500 font-medium">Experience:</span>
                    <span className="font-semibold text-gray-900">{d.experience_years || 5} Years</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-gray-500 font-medium">Languages:</span>
                    <span className="font-semibold text-gray-900 truncate max-w-[150px] text-right">
                      {Array.isArray(d.languages) ? d.languages.join(', ') : (d.languages || 'Hindi, English')}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-gray-500 font-medium">Timings:</span>
                    <span className="font-semibold text-gray-900 truncate max-w-[150px] text-right">
                      {d.available_days || 'Mon-Sat'} ({typeof d.available_hours === 'object' ? `${d.available_hours.start}-${d.available_hours.end}` : (d.availableTime || '09:00-20:00')})
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-1 border-t border-gray-200">
                    <span className="text-gray-500 font-medium">Consultation Fee:</span>
                    <span className="font-mono text-blue-700 font-bold text-xs">₹{d.consultation_fee || 400}</span>
                  </div>
                  {isLeave && (
                    <div className="mt-1 p-1.5 bg-amber-100 rounded text-[11px] text-amber-900 font-semibold text-center border border-amber-200">
                      ⚠️ Doctor leave par hain. WhatsApp booking block hai.
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="space-y-1.5 pt-1 border-t border-gray-100">
                  <div className="flex items-center gap-1.5">
                    {/* Mark on Leave / Mark Active Toggle */}
                    {isActive ? (
                      <button 
                        onClick={() => handleSetDoctorStatus(d.id, 'on_leave')}
                        className="text-xs py-1 px-2.5 rounded-md font-semibold bg-amber-50 text-amber-700 border border-amber-300 hover:bg-amber-100 flex-1 flex items-center justify-center gap-1"
                        title="Doctor ko chhutti / leave par mark karein taaki appointment book na ho"
                      >
                        <Clock className="w-3.5 h-3.5" /> Mark on Leave
                      </button>
                    ) : (
                      <button 
                        onClick={() => handleSetDoctorStatus(d.id, 'active')}
                        className="text-xs py-1 px-2.5 rounded-md font-semibold bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100 flex-1 flex items-center justify-center gap-1"
                        title="Doctor ko active karein taaki appointment booking shuru ho sake"
                      >
                        <Check className="w-3.5 h-3.5" /> Mark Active
                      </button>
                    )}

                    <button 
                      onClick={() => handleOpenEditModal(d)}
                      className="btn-secondary text-xs py-1 px-2.5 flex items-center gap-1"
                    >
                      <Edit className="w-3.5 h-3.5 text-gray-600" /> Edit
                    </button>

                    <button 
                      onClick={() => setDeletingDocId(d.id)}
                      className="p-1.5 rounded-md text-red-600 hover:bg-red-50 border border-red-200"
                      title="Delete Doctor"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ADD / EDIT DOCTOR MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 bg-gray-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-300 rounded-md p-5 w-full max-w-lg shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-gray-200 pb-2.5">
              <h3 className="font-bold text-gray-900 text-sm">
                {editingDoc ? 'Edit Doctor Profile' : 'Add New Doctor Profile'}
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-700 font-bold">✕</button>
            </div>

            <form onSubmit={handleSaveDoctor} className="space-y-3 text-xs">
              {/* Doctor Name & Photo URL */}
              <div>
                <label className="font-semibold text-gray-700 mb-1 block">Full Doctor Name *</label>
                <input 
                  type="text" 
                  required 
                  value={formData.name} 
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })} 
                  className="admin-input" 
                  placeholder="e.g. Dr. Rajesh Agnihotri"
                />
              </div>

              {/* Status Selector */}
              <div>
                <label className="font-semibold text-gray-700 mb-1 block">Doctor Duty / Leave Status *</label>
                <select 
                  value={formData.status} 
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })} 
                  className="admin-input font-semibold"
                >
                  <option value="active">Active (Duty Par - WhatsApp Par Booking Khuli Rahegi)</option>
                  <option value="on_leave">On Leave (Chhutti Par - WhatsApp Booking Band Rahegi)</option>
                  <option value="inactive">Inactive (Deactivated)</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-gray-700 mb-1 block">Doctor Photo URL / Avatar</label>
                <div className="flex items-center space-x-2">
                  <input 
                    type="url" 
                    value={formData.photo_url} 
                    onChange={(e) => setFormData({ ...formData, photo_url: e.target.value })} 
                    className="admin-input" 
                    placeholder="https://example.com/doctor-photo.jpg"
                  />
                  <img 
                    src={formData.photo_url} 
                    alt="Preview" 
                    className="w-8 h-8 rounded border border-gray-200 object-cover shrink-0" 
                    onError={(e) => { e.target.src = DEFAULT_AVATARS[0]; }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Specialization *</label>
                  <input 
                    type="text" 
                    required
                    value={formData.specialization} 
                    onChange={(e) => setFormData({ ...formData, specialization: e.target.value })} 
                    className="admin-input" 
                    placeholder="e.g. General Physician"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Qualification</label>
                  <input 
                    type="text" 
                    value={formData.qualification} 
                    onChange={(e) => setFormData({ ...formData, qualification: e.target.value })} 
                    className="admin-input" 
                    placeholder="e.g. MBBS, MD"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Department</label>
                  <select 
                    value={formData.department} 
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })} 
                    className="admin-input"
                  >
                    <option value="General Medicine">General Medicine</option>
                    <option value="Neurology">Neurology</option>
                    <option value="Emergency Care">Emergency Care</option>
                    <option value="Cardiology">Cardiology</option>
                    <option value="Pediatrics">Pediatrics</option>
                    <option value="Orthopedics">Orthopedics</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Experience (Years)</label>
                  <input 
                    type="number" 
                    value={formData.experience_years} 
                    onChange={(e) => setFormData({ ...formData, experience_years: e.target.value })} 
                    className="admin-input" 
                    placeholder="10"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Languages</label>
                  <input 
                    type="text" 
                    value={formData.languages} 
                    onChange={(e) => setFormData({ ...formData, languages: e.target.value })} 
                    className="admin-input" 
                    placeholder="Hindi, English"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Consultation Fee (₹)</label>
                  <input 
                    type="number" 
                    value={formData.consultation_fee} 
                    onChange={(e) => setFormData({ ...formData, consultation_fee: e.target.value })} 
                    className="admin-input" 
                    placeholder="400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Available Days</label>
                  <input 
                    type="text" 
                    value={formData.available_days} 
                    onChange={(e) => setFormData({ ...formData, available_days: e.target.value })} 
                    className="admin-input" 
                    placeholder="Mon - Sat"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Available Time</label>
                  <input 
                    type="text" 
                    value={formData.available_time} 
                    onChange={(e) => setFormData({ ...formData, available_time: e.target.value })} 
                    className="admin-input" 
                    placeholder="09:00 AM - 08:00 PM"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end space-x-2 border-t border-gray-200">
                <button type="button" onClick={() => setShowAddModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">{editingDoc ? 'Update Doctor' : 'Save Doctor'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deletingDocId && (
        <div className="fixed inset-0 bg-gray-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-300 rounded-md p-5 w-full max-w-sm shadow-xl space-y-4">
            <div className="flex items-center space-x-3 text-red-600">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <h3 className="font-bold text-gray-900 text-sm">Confirm Delete Doctor</h3>
            </div>
            <p className="text-xs text-gray-600">
              Are you sure you want to delete this doctor profile? This doctor will be removed from WhatsApp appointment booking.
            </p>
            <div className="flex justify-end space-x-2 border-t border-gray-200 pt-3">
              <button onClick={() => setDeletingDocId(null)} className="btn-secondary">Cancel</button>
              <button onClick={() => handleDeleteDoctor(deletingDocId)} className="btn-danger">Delete Doctor</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
