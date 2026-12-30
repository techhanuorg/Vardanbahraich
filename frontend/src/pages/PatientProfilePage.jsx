import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Calendar, MessageSquare, Clock, ArrowLeft, Plus, RefreshCw, Phone, Upload, Send } from 'lucide-react';
import api from '../services/api';

export default function PatientProfilePage() {
  const { id } = useParams();
  const [activeTab, setActiveTab] = useState('Overview');
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [messages, setMessages] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [familyMembers, setFamilyMembers] = useState([]);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportFile, setReportFile] = useState(null);
  const [reportNote, setReportNote] = useState('');
  const [uploading, setUploading] = useState(false);
  const [resendingId, setResendingId] = useState('');

  const loadDeliveries = async (patientId, phone) => {
    try {
      const repRes = await api.get('/reports/deliveries', { params: { patient_id: patientId } });
      if (repRes.data?.data) setDeliveries(repRes.data.data);
      if (phone) {
        const famRes = await api.get('/patients/family', { params: { phone } }).catch(() => ({ data: { data: [] } }));
        if (famRes.data?.data) setFamilyMembers(famRes.data.data);
      }
    } catch (e) {}
  };

  useEffect(() => {
    const loadProfile = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/patients/${encodeURIComponent(id)}`);
        if (res.data?.success && res.data.data) {
          setProfile(res.data.data);
          const pat = res.data.data.patient;
          if (pat?.phone) {
            const msgRes = await api.get(`/whatsapp/messages?phone=${encodeURIComponent(pat.phone)}&limit=50`).catch(() => ({ data: { data: [] } }));
            setMessages(msgRes.data?.data || []);
          }
          await loadDeliveries(pat?.id || id, pat?.phone);
        }
      } catch (e) {
        console.warn('Patient profile load error:', e.message);
      } finally {
        setLoading(false);
      }
    };
    loadProfile();
  }, [id]);

  const handleUploadReportSubmit = async (e) => {
    e.preventDefault();
    if (!reportFile || !profile?.patient?.phone) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', reportFile);
      fd.append('patient_id', profile.patient.id);
      fd.append('patient_name', profile.patient.name);
      fd.append('phone', profile.patient.phone);
      fd.append('note', reportNote.trim());
      const res = await api.post('/reports/upload-send', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      alert(res.data?.message || 'Report uploaded & sent!');
      setShowReportModal(false);
      setReportFile(null);
      setReportNote('');
      await loadDeliveries(profile.patient.id, profile.patient.phone);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to upload report');
    } finally {
      setUploading(false);
    }
  };

  const handleResendReport = async (repId) => {
    setResendingId(repId);
    try {
      const res = await api.post(`/reports/deliveries/${repId}/resend`);
      alert(res.data?.message || 'Resent!');
      await loadDeliveries(profile.patient.id, profile.patient.phone);
    } catch (err) {
      alert(err.response?.data?.message || 'Resend failed');
    } finally {
      setResendingId('');
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-left text-xs text-slate-600 flex items-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-[#0f4c81]" />
        <span>Loading patient profile...</span>
      </div>
    );
  }

  if (!profile?.patient) {
    return (
      <div className="space-y-4">
        <Link to="/patients" className="text-xs text-slate-600 hover:text-[#0f4c81] flex items-center gap-1 font-semibold">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Patients List
        </Link>
        <div className="p-6 text-left text-xs text-slate-600 border border-slate-200 rounded-lg bg-white">
          Patient record not found.
        </div>
      </div>
    );
  }

  const { patient, appointments = [], followups = [], timeline = [] } = profile;
  const initials = (patient.name || 'P')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();

  return (
    <div className="space-y-4">
      <div>
        <Link to="/patients" className="text-xs text-slate-500 hover:text-[#2563eb] flex items-center gap-1 font-semibold">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Patients List
        </Link>
      </div>

      {/* Patient Profile Header Card */}
      <div className="wp-card flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          <div className="w-14 h-14 bg-slate-100 border border-slate-300 rounded-md flex items-center justify-center text-slate-600 font-bold text-lg">
            {initials}
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-xl font-bold text-slate-800">{patient.name}</h2>
              <span className={patient.consent_status === 'opted_out' ? 'wp-badge bg-red-100 text-red-700' : 'wp-badge-success'}>
                {patient.consent_status === 'opted_out' ? 'Opted Out (STOP)' : 'Active'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1 font-medium">
              <span className="font-mono text-slate-700 font-bold inline-flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-[#0f4c81]" />
                <span>{patient.phone}</span>
              </span>
              <span>•</span>
              <span>Age {patient.age || 'N/A'}</span>
              <span>•</span>
              <span className="capitalize">{patient.gender || 'N/A'}</span>
              <span>•</span>
              <span>{patient.address || 'Bahraich'}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setShowReportModal(true)} className="btn-secondary text-xs text-[#0f766e]">
            <Upload className="w-3.5 h-3.5" /> Upload &amp; Send Report
          </button>
          <Link to="/appointments" className="btn-primary text-xs">
            <Plus className="w-3.5 h-3.5" /> Book Appointment
          </Link>
          <Link to="/messages" className="btn-secondary text-xs">
            <MessageSquare className="w-3.5 h-3.5" /> WhatsApp Inbox
          </Link>
        </div>
      </div>

      {/* Tabs Menu */}
      <div className="wp-card p-0 border-b-0 overflow-hidden">
        <div className="flex flex-wrap border-b border-slate-200 bg-slate-50 text-xs font-semibold">
          {['Overview', 'Appointments', 'Follow-ups', 'Reports', 'Messages'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2.5 border-r border-slate-200 transition-colors ${
                activeTab === tab
                  ? 'bg-white text-[#2563eb] border-t-2 border-t-[#2563eb] font-bold'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="p-4 bg-white">
          {activeTab === 'Overview' && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-800 border-b border-slate-200 pb-2">Patient Activity Timeline</h3>
              {timeline.length === 0 ? (
                <p className="text-xs text-slate-400">No recorded activity yet.</p>
              ) : (
                <div className="space-y-3 text-xs">
                  {timeline.map((item, i) => (
                    <div key={i} className="flex items-start space-x-3 pb-3 border-b border-slate-100">
                      <div className={`w-2 h-2 rounded-full mt-1.5 ${item.type === 'appointment' ? 'bg-emerald-500' : 'bg-blue-500'}`} />
                      <div>
                        <p className="font-bold text-slate-800">{item.title}</p>
                        <p className="text-slate-500">{item.details} • {item.date ? new Date(item.date).toLocaleDateString('en-IN') : ''}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'Appointments' && (
            <table className="wp-table">
              <thead>
                <tr>
                  <th>Date & Time</th>
                  <th>Doctor</th>
                  <th>Token / Code</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {appointments.length === 0 ? (
                  <tr><td colSpan="4" className="text-center text-xs text-slate-400 py-4">No appointments recorded.</td></tr>
                ) : (
                  appointments.map((a) => (
                    <tr key={a.id}>
                      <td><Calendar className="w-3.5 h-3.5 inline mr-1 text-slate-400" /> {a.appointment_date} {a.appointment_time}</td>
                      <td className="font-semibold text-slate-800">{a.doctor_name}</td>
                      <td className="font-mono text-xs">{a.token_number} ({a.appointment_code})</td>
                      <td><span className="wp-badge-success">{a.status}</span></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === 'Follow-ups' && (
            <table className="wp-table">
              <thead>
                <tr>
                  <th>Scheduled Date</th>
                  <th>Reason</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {followups.length === 0 ? (
                  <tr><td colSpan="3" className="text-center text-xs text-slate-400 py-4">No follow-ups recorded.</td></tr>
                ) : (
                  followups.map((f) => (
                    <tr key={f.id}>
                      <td><Clock className="w-3.5 h-3.5 inline mr-1 text-slate-400" /> {f.followup_date}</td>
                      <td>{f.reason || f.notes}</td>
                      <td><span className="wp-badge-warning">{f.status}</span></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === 'Reports' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h3 className="text-sm font-bold text-slate-800">Uploaded Reports &amp; WhatsApp Delivery</h3>
                <button type="button" onClick={() => setShowReportModal(true)} className="btn-primary text-xs py-1 px-2.5">
                  <Upload className="w-3.5 h-3.5" /> Upload &amp; Send Report
                </button>
              </div>
              {deliveries.length === 0 ? (
                <p className="text-xs text-slate-500">No reports sent for this patient yet.</p>
              ) : (
                <table className="admin-table text-xs">
                  <thead>
                    <tr>
                      <th>File Name</th>
                      <th>Status</th>
                      <th>Sent Time</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deliveries.map((d) => (
                      <tr key={d.id}>
                        <td className="font-semibold">{d.file_name}</td>
                        <td>
                          <span className={`badge ${d.sent_status === 'sent' ? 'badge-success' : d.sent_status === 'queued' ? 'badge-warning' : 'badge-danger'}`}>
                            {(d.sent_status || 'queued').toUpperCase()}
                          </span>
                        </td>
                        <td className="text-slate-600">{d.sent_at || d.created_at || '-'}</td>
                        <td>
                          <button
                            type="button"
                            disabled={resendingId === d.id}
                            onClick={() => handleResendReport(d.id)}
                            className="btn-secondary py-1 px-2 text-xs"
                          >
                            <Send className="w-3 h-3" /> {resendingId === d.id ? 'Sending...' : 'Resend'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {familyMembers.length > 0 && (
                <div className="pt-3 border-t border-slate-200">
                  <h4 className="text-xs font-bold text-slate-700 mb-2">Linked Family Members on {patient.phone}</h4>
                  <div className="flex flex-wrap gap-2">
                    {familyMembers.map((fm) => (
                      <span key={fm.id} className="px-2.5 py-1 rounded bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-800">
                        {fm.member_name} ({fm.relation || 'Self'}) {fm.age ? `• ${fm.age}y` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'Messages' && (
            <div className="space-y-2 text-xs">
              {messages.length === 0 ? (
                <p className="text-slate-400">No saved WhatsApp messages for this patient.</p>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded flex justify-between gap-2">
                    <div>
                      <span className={`font-bold ${m.direction === 'inbound' ? 'text-slate-800' : 'text-blue-700'}`}>
                        {m.direction === 'inbound' ? 'Patient' : 'Vardan Bot / Staff'}:{' '}
                      </span>
                      <span className="text-slate-700 whitespace-pre-line">{m.message_text || m.content}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {m.timestamp ? new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {showReportModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h3 className="font-bold text-sm text-slate-900">Upload &amp; Send Report to {patient.name}</h3>
              <button type="button" onClick={() => setShowReportModal(false)} className="text-slate-500 font-bold text-lg">&times;</button>
            </div>
            <form onSubmit={handleUploadReportSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Report File (PDF, JPG, PNG) *</label>
                <input
                  type="file"
                  required
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setReportFile(e.target.files?.[0] || null)}
                  className="admin-input"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Note for Patient</label>
                <input
                  type="text"
                  value={reportNote}
                  onChange={(e) => setReportNote(e.target.value)}
                  placeholder="e.g. Blood sugar fasting report"
                  className="admin-input"
                />
              </div>
              <div className="modal-footer-sticky flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowReportModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={uploading} className="btn-primary">
                  <Send className="w-3.5 h-3.5" /> {uploading ? 'Sending...' : 'Confirm & Send'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
