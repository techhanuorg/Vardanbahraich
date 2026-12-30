import React, { useState, useEffect, useRef } from 'react';
import { Plus, Edit, Trash2, ShieldAlert, Camera, Upload, RefreshCw, X } from 'lucide-react';
import api from '../services/api';

const DEFAULT_AVATARS = [
  '/doctors/dr_avatar_surgery.svg',
  '/doctors/dr_avatar_medicine.svg',
  '/doctors/dr_avatar_critical.svg',
  '/doctors/dr_naseeb_ali.webp'
];

export default function DoctorsPage() {
  const [doctors, setDoctors] = useState([
    {
      id: 'doc_praveen_jha',
      name: 'Dr. Praveen Kumar Jha',
      specialization: 'Senior Urologist & Renal Transplant Specialist',
      department: 'Urology',
      qualification: 'MBBS, MS, MCh (Urology)',
      experience_years: 14,
      languages: 'Hindi, English',
      consultation_fee: 500,
      photo_url: '/doctors/dr_praveen_jha.webp',
      available_days: 'Sunday Only',
      available_hours: { start: '09:00', end: '14:00' },
      status: 'active'
    },
    {
      id: 'doc_ms_siddiqui',
      name: 'Dr. M. S. Siddiqui',
      specialization: 'Orthopedic & Joint Replacement Surgeon',
      department: 'Orthopedics',
      qualification: 'MBBS, DNB (ORTHO)',
      experience_years: 12,
      languages: 'Hindi, English',
      consultation_fee: 500,
      photo_url: '/doctors/dr_ms_siddiqui.webp',
      available_days: 'Sunday Only',
      available_hours: { start: '12:00', end: '17:00' },
      status: 'active'
    },
    {
      id: 'doc_naseeb_ali',
      name: 'Dr. Naseeb Ali',
      specialization: 'General Physician & Fever Clinic',
      department: 'General Medicine',
      qualification: 'MBBS',
      experience_years: 8,
      languages: 'Hindi, English',
      consultation_fee: 300,
      photo_url: '/doctors/dr_naseeb_ali.webp',
      available_days: 'Mon - Sat',
      available_hours: { start: '09:00', end: '20:00' },
      status: 'active'
    },
    {
      id: 'doc_atul_pandey',
      name: 'Dr. Atul Kumar Pandey',
      specialization: 'Consultant Neurologist (KGMU)',
      department: 'Neurology',
      qualification: 'MBBS, MD, DM (Neurology)',
      experience_years: 15,
      languages: 'Hindi, English',
      consultation_fee: 800,
      photo_url: '/doctors/dr_atul_pandey.webp',
      available_days: 'Sunday (Special Camp)',
      available_hours: { start: '10:00', end: '16:00' },
      status: 'active'
    },
    {
      id: 'doc_afzal_ansari',
      name: 'Dr. Afzal Ansari',
      specialization: 'Consultant Laparoscopic Surgeon',
      department: 'Laparoscopic Surgery',
      qualification: 'MBBS, MS (General Surgery)',
      experience_years: 11,
      languages: 'Hindi, English',
      consultation_fee: 500,
      photo_url: '/doctors/dr_avatar_surgery.svg',
      available_days: 'Mon - Sat',
      available_hours: { start: '13:00', end: '15:00' },
      status: 'active'
    },
    {
      id: 'doc_abid_ansari',
      name: 'Dr. Abid Ansari',
      specialization: 'Consultant Physician (General Medicine)',
      department: 'General Medicine',
      qualification: 'MBBS, MD (Medicine)',
      experience_years: 10,
      languages: 'Hindi, English',
      consultation_fee: 400,
      photo_url: '/doctors/dr_avatar_medicine.svg',
      available_days: 'On Call',
      available_hours: { start: '10:00', end: '18:00' },
      status: 'active'
    },
    {
      id: 'doc_pramod_tiwari',
      name: 'Dr. Pramod Tiwari',
      specialization: 'Consultant Physician & Critical Care',
      department: 'Emergency & Critical Care',
      qualification: 'MBBS, MD',
      experience_years: 12,
      languages: 'Hindi, English',
      consultation_fee: 400,
      photo_url: '/doctors/dr_avatar_critical.svg',
      available_days: 'On Call',
      available_hours: { start: '10:00', end: '19:00' },
      status: 'active'
    }
  ]);

  const [loading, setLoading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingDoc, setEditingDoc] = useState(null);
  const [deletingDocId, setDeletingDocId] = useState(null);
  const [cardTargetDoc, setCardTargetDoc] = useState(null);
  const fileInputRef = useRef(null);
  const cardFileInputRef = useRef(null);

  const [formData, setFormData] = useState({
    name: '',
    specialization: '',
    department: 'General Medicine',
    qualification: '',
    experience_years: 5,
    languages: 'Hindi, English',
    consultation_fee: 400,
    photo_url: DEFAULT_AVATARS[0],
    available_days: 'Mon - Sat',
    available_time: '09:00 AM - 05:00 PM',
    expertise_summary: '',
    specialization_tags: '',
    services_offered: ''
  });

  // Client-side lightweight photo compression (resizes to max 400x400 JPEG ~25KB)
  const compressImageFile = (file, callback) => {
    if (!file || !file.type.startsWith('image/')) {
      alert('Please select a valid image file (JPG, PNG, WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 400;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else {
          if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const webpDataUrl = canvas.toDataURL('image/webp', 0.84);
        callback(webpDataUrl.startsWith('data:image/webp') ? webpDataUrl : canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleModalPhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    compressImageFile(file, (dataUrl) => {
      setFormData(prev => ({ ...prev, photo_url: dataUrl }));
    });
  };

  const handleCardPhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file || !cardTargetDoc) return;
    compressImageFile(file, (dataUrl) => {
      // Optimistically update card
      setDoctors(prev => prev.map(d => d.id === cardTargetDoc.id ? { ...d, photo_url: dataUrl } : d));
      api.put(`/doctors/${cardTargetDoc.id}`, { photo_url: dataUrl }).catch(err => {
        console.error('Failed to update doctor photo:', err);
        loadDoctors();
      });
      setCardTargetDoc(null);
    });
  };

  const loadDoctors = async () => {
    try {
      setLoading(true);
      const res = await api.get('/doctors');
      if (res.data && res.data.data && res.data.data.length > 0) {
        setDoctors(res.data.data);
      }
    } catch (err) {
      console.warn('Backend doctors fetch warning, using live fallback state');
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
      available_time: '09:00 AM - 05:00 PM',
      expertise_summary: '',
      specialization_tags: '',
      services_offered: ''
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
      available_time: doc.available_hours ? `${doc.available_hours.start} - ${doc.available_hours.end}` : '09:00 AM - 05:00 PM',
      expertise_summary: doc.expertise_summary || '',
      specialization_tags: doc.specialization_tags || '',
      services_offered: doc.services_offered || ''
    });
    setShowAddModal(true);
  };

  const handleSaveDoctor = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    // ⚡ INSTANT OPTIMISTIC UPDATE: Close modal immediately (0ms)
    setShowAddModal(false);

    const payload = {
      ...formData,
      department_id: formData.department?.toLowerCase().includes('neuro') ? 'dept_neuro' :
                     formData.department?.toLowerCase().includes('ped') ? 'dept_pedia' :
                     formData.department?.toLowerCase().includes('emerg') ? 'dept_emergency' : 'dept_genmed',
      languages: typeof formData.languages === 'string' ? formData.languages.split(',').map(s => s.trim()) : formData.languages
    };

    if (editingDoc) {
      // Instantly update state
      const updated = { ...editingDoc, ...formData };
      setDoctors(prev => prev.map(d => d.id === editingDoc.id ? updated : d));
      api.put(`/doctors/${editingDoc.id}`, payload).catch(err => {
        console.error('Failed to update doctor:', err);
        loadDoctors();
      });
    } else {
      // Instantly prepend new doctor card
      const tempId = 'doc_' + Date.now();
      const newObj = { id: tempId, ...formData, status: 'active' };
      setDoctors(prev => [newObj, ...prev]);
      api.post('/doctors', payload).then(res => {
        if (res.data?.data?.id) {
          setDoctors(prev => prev.map(d => d.id === tempId ? res.data.data : d));
        }
      }).catch(err => {
        console.error('Failed to save doctor to backend:', err);
        setDoctors(prev => prev.filter(d => d.id !== tempId));
        alert('Server warning: Doctor could not be saved to database: ' + (err.response?.data?.message || err.message));
      });
    }
  };

  const handleDeleteDoctor = async (id) => {
    // ⚡ INSTANT OPTIMISTIC UPDATE: Remove card immediately in 0ms!
    setDoctors(prev => prev.filter(d => d.id !== id));
    setDeletingDocId(null);

    api.delete(`/doctors/${id}`).catch(err => {
      console.error('Failed to delete doctor:', err);
      loadDoctors();
    });
  };

  const toggleDoctorStatus = async (id) => {
    const target = doctors.find(d => d.id === id);
    if (!target) return;
    const newStatus = target.status === 'active' ? 'inactive' : 'active';
    
    // ⚡ INSTANT OPTIMISTIC UPDATE: Toggle badge immediately in 0ms!
    setDoctors(prev => prev.map(d => d.id === id ? { ...d, status: newStatus } : d));

    api.put(`/doctors/${id}`, { status: newStatus }).catch(err => {
      console.error('Failed to update doctor status:', err);
      loadDoctors();
    });
  };


  return (
    <div className="space-y-4">
      {/* Page Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Our Doctors</h2>
          <p className="text-xs text-slate-600 mt-1">Consultants, OPD schedules, and fees.</p>
        </div>

        <button
          type="button"
          onClick={handleOpenAddModal}
          className="btn-primary mt-2 sm:mt-0 inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Doctor</span>
        </button>
      </div>

      {/* Hidden file input for direct 1-click card photo update */}
      <input 
        type="file" 
        ref={cardFileInputRef} 
        accept="image/*" 
        onChange={handleCardPhotoSelect} 
        className="hidden" 
      />

      {/* Doctors Grid Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 lazy-section">
        {doctors.map((d) => (
          <div key={d.id} className="admin-card flex flex-col justify-between space-y-4 hover:border-slate-300 transition-colors">
            {/* Top Doctor Info & Consistent 1:1 Framed Photo */}
            <div className="flex items-start space-x-3">
              <div className="relative group shrink-0">
                <img
                  src={d.photo_url || DEFAULT_AVATARS[0]}
                  alt={d.name}
                  loading="lazy"
                  decoding="async"
                  width={64}
                  height={64}
                  className="w-16 h-16 aspect-square rounded-lg object-cover object-top border border-slate-200 bg-slate-50"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = DEFAULT_AVATARS[0];
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setCardTargetDoc(d);
                    cardFileInputRef.current?.click();
                  }}
                  className="absolute inset-0 bg-slate-900/60 text-white rounded-lg flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  title="Update Doctor Photo"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span className="text-[10px] font-semibold mt-0.5">Change</span>
                </button>
              </div>

              <div className="min-w-0 flex-1 text-left">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-900 text-sm truncate">{d.name}</h3>
                  <span className={d.status === 'active' || d.status === 'Active' ? 'badge badge-success shrink-0' : 'badge badge-danger shrink-0'}>
                    {d.status === 'active' || d.status === 'Active' ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p className="text-xs font-semibold text-[#0f4c81] mt-0.5">{d.specialization}</p>
                <p className="text-xs text-slate-600 truncate mt-0.5">{d.qualification || 'MBBS'} • {d.department}</p>
              </div>
            </div>

            {/* Flat Specification List (No nested box inside card) */}
            <div className="text-xs space-y-2 border-t border-slate-100 pt-3 text-slate-600 text-left">
              <div className="flex justify-between items-center">
                <span className="text-slate-600 font-medium">Experience:</span>
                <span className="font-semibold text-slate-900">{d.experience_years || d.experience || 5} Years</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-600 font-medium">Languages:</span>
                <span className="font-semibold text-slate-900">{Array.isArray(d.languages) ? d.languages.join(', ') : d.languages}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-600 font-medium">OPD Hours:</span>
                <span className="font-semibold text-slate-900 truncate max-w-[160px] text-right">
                  {d.available_days || 'Mon-Sat'} ({typeof d.available_hours === 'object' ? `${d.available_hours.start}-${d.available_hours.end}` : (d.availableTime || '09:00-17:00')})
                </span>
              </div>
              <div className="flex justify-between items-center pt-1.5 border-t border-slate-100">
                <span className="text-slate-600 font-medium">Consultation Fee:</span>
                <span className="font-mono text-[#0f766e] font-bold text-xs">₹{d.consultation_fee || d.fee || 400}</span>
              </div>
              {d.expertise_summary && (
                <p className="text-[11px] text-slate-700 pt-1.5 border-t border-slate-100 line-clamp-2">
                  <span className="font-semibold text-slate-900">Expertise:</span> {d.expertise_summary}
                </p>
              )}
              {d.specialization_tags && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {String(d.specialization_tags).split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 6).map((tag, idx) => (
                    <span key={idx} className="px-1.5 py-0.5 rounded bg-blue-50 text-[#0f4c81] border border-blue-200 text-[10px] font-semibold">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              {d.services_offered && (
                <p className="text-[11px] text-slate-600 truncate" title={d.services_offered}>
                  <span className="font-semibold text-slate-800">Services:</span> {d.services_offered}
                </p>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center space-x-2 pt-1 border-t border-gray-100">
              <button 
                onClick={() => handleOpenEditModal(d)}
                className="btn-secondary text-xs py-1 px-2.5 flex-1 justify-center"
              >
                <Edit className="w-3.5 h-3.5 text-gray-600" /> Edit
              </button>
              
              <button 
                onClick={() => toggleDoctorStatus(d.id)}
                className={`text-xs py-1 px-2.5 rounded-md font-semibold border transition-colors ${
                  d.status === 'active' || d.status === 'Active'
                    ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                {d.status === 'active' || d.status === 'Active' ? 'Deactivate' : 'Activate'}
              </button>

              <button 
                onClick={() => setDeletingDocId(d.id)}
                className="p-1.5 rounded-md text-red-600 hover:bg-red-50 border border-red-200"
                title="Delete Doctor"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* ADD / EDIT DOCTOR MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 rounded-lg p-5 w-full max-w-lg shadow-xl space-y-4 modal-panel text-left">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="font-bold text-slate-900 text-sm">
                {editingDoc ? 'Edit Doctor Profile' : 'Add Doctor Profile'}
              </h3>
              <button type="button" onClick={() => setShowAddModal(false)} aria-label="Close modal" className="text-slate-500 hover:text-slate-900 p-1 rounded">
                <X className="w-4 h-4" />
              </button>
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
                  placeholder="e.g. Dr. Amit Sharma"
                />
              </div>

              {/* Doctor Photo Upload, Device File Picker & Avatar Palette */}
              <div className="bg-gray-50 border border-gray-200 rounded-md p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-gray-700 flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-blue-600" />
                    Doctor Photo / Profile Picture
                  </label>
                  <span className="text-[10px] text-gray-500 font-medium">Device Gallery / Camera / File</span>
                </div>

                <div className="flex items-center space-x-3">
                  <div className="relative shrink-0">
                    <img
                      src={formData.photo_url || DEFAULT_AVATARS[0]}
                      alt="Doctor Preview"
                      loading="lazy"
                      decoding="async"
                      width={64}
                      height={64}
                      className="w-16 h-16 aspect-square rounded-lg border border-slate-300 object-cover object-top bg-white"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = DEFAULT_AVATARS[0];
                      }}
                    />
                  </div>

                  <div className="flex-1 space-y-2">
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      accept="image/*" 
                      onChange={handleModalPhotoSelect} 
                      className="hidden" 
                    />
                    
                    <div className="flex flex-wrap items-center gap-2">
                      <button 
                        type="button" 
                        onClick={() => fileInputRef.current?.click()}
                        className="btn-primary py-1.5 px-3 text-xs inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" /> Upload Photo from Device
                      </button>

                      {formData.photo_url && (
                        <button 
                          type="button" 
                          onClick={() => setFormData({ ...formData, photo_url: DEFAULT_AVATARS[0] })}
                          className="btn-secondary py-1.5 px-2.5 text-xs text-gray-500 hover:text-gray-700 cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input 
                        type="text" 
                        value={formData.photo_url} 
                        onChange={(e) => setFormData({ ...formData, photo_url: e.target.value })} 
                        className="admin-input py-1 text-xs" 
                        placeholder="Or paste direct image URL (https://...)"
                      />
                    </div>
                  </div>
                </div>

                {/* Quick Presets */}
                <div className="pt-2 border-t border-gray-200 flex items-center justify-between">
                  <span className="text-[11px] text-gray-500 font-medium">Quick Avatars:</span>
                  <div className="flex items-center gap-2">
                    {DEFAULT_AVATARS.map((avatar, idx) => (
                      <button
                        type="button"
                        key={idx}
                        onClick={() => setFormData({ ...formData, photo_url: avatar })}
                        className={`w-8 h-8 aspect-square rounded-lg border-2 overflow-hidden transition-all cursor-pointer ${
                          formData.photo_url === avatar ? 'border-[#0f4c81] ring-2 ring-blue-200' : 'border-slate-200 opacity-70 hover:opacity-100'
                        }`}
                        title={`Select Avatar ${idx + 1}`}
                      >
                        <img src={avatar} alt={`Avatar ${idx + 1}`} loading="lazy" decoding="async" className="w-full h-full object-cover object-top" />
                      </button>
                    ))}
                  </div>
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
                    <option value="Cardiology">Cardiology</option>
                    <option value="Gynecology">Gynecology</option>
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

              <div>
                <label className="font-semibold text-gray-700 mb-1 block">Visesagya Vivran / Expertise Summary</label>
                <textarea
                  rows={2}
                  value={formData.expertise_summary}
                  onChange={(e) => setFormData({ ...formData, expertise_summary: e.target.value })}
                  className="admin-input"
                  placeholder="Short Hinglish/Hindi/English summary of what conditions & symptoms this doctor treats..."
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 mb-1 block">Bimari / Symptom Tags (comma separated)</label>
                <input
                  type="text"
                  value={formData.specialization_tags}
                  onChange={(e) => setFormData({ ...formData, specialization_tags: e.target.value })}
                  className="admin-input"
                  placeholder="fever, bukhar, cold, khansi, bp, sugar"
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 mb-1 block">Available Services / Treatments (comma separated)</label>
                <input
                  type="text"
                  value={formData.services_offered}
                  onChange={(e) => setFormData({ ...formData, services_offered: e.target.value })}
                  className="admin-input"
                  placeholder="OPD Checkup, ECG, Sugar Monitoring, Blood Test"
                />
              </div>

              <div className="modal-footer-sticky flex justify-end space-x-2">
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
              Are you sure you want to delete this doctor profile? This action will remove the doctor from WhatsApp schedule selection.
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
