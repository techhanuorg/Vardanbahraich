import React, { useState, useEffect } from 'react';
import { Download, Shield, Users, HardDrive, Volume2, Plus, RefreshCw } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

const STORAGE_KEY = 'vardan_hospital_settings_v1';

const DEFAULT_SETTINGS = {
  hospitalName: 'Vardan Hospital, Bahraich',
  hospitalPhone: '+91 83181 41915',
  hospitalAddress: 'RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich, UP - 271801',
  adminName: 'Hospital Administrator',
  adminEmail: 'admin@vardanhospital.com',
  adminPhone: '+91 83181 41915',
  notifyEmail: true,
  notifySMS: false,
  voice_reply_enabled: false,
  whatsappGatewayMode: 'WhatsApp Automation Engine',
  defaultLanguage: 'Hinglish (Hindi + English)'
};

export default function SettingsPage() {
  const { authHeader, canAction } = useAuth();
  const [activeSection, setActiveSection] = useState('Hospital Information');
  const [savedNotice, setSavedNotice] = useState('');
  const [waStatus, setWaStatus] = useState(null);
  const [users, setUsers] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [backupLogs, setBackupLogs] = useState([]);
  const [backupBusy, setBackupBusy] = useState(false);

  const [newUser, setNewUser] = useState({
    name: '',
    username: '',
    password: '',
    role: 'RECEPTIONIST',
    doctor_id: '',
    phone: ''
  });

  const [form, setForm] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return DEFAULT_SETTINGS;
      const parsed = JSON.parse(saved);
      const mode = String(parsed.whatsappGatewayMode || '');
      if (!mode || mode.includes('@') || mode.includes('+') || mode.includes('/') || mode.toLowerCase().startsWith('built-in')) {
        parsed.whatsappGatewayMode = DEFAULT_SETTINGS.whatsappGatewayMode;
      }
      return { ...DEFAULT_SETTINGS, ...parsed };
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const loadAdminExtras = async () => {
    try {
      const [waRes, setRes, usrRes, docRes, bkRes] = await Promise.all([
        api.get('/whatsapp/status').catch(() => null),
        api.get('/hospital/settings').catch(() => null),
        canAction('manage_users') ? api.get('/users').catch(() => null) : null,
        api.get('/doctors').catch(() => null),
        canAction('manage_backups') ? api.get('/backups/history').catch(() => null) : null
      ]);
      if (waRes?.data?.success) setWaStatus(waRes.data.data);
      if (setRes?.data?.data?.settings) {
        setForm((prev) => ({ ...prev, ...setRes.data.data.settings }));
      }
      if (usrRes?.data?.data) setUsers(usrRes.data.data);
      if (docRes?.data?.data) setDoctors(docRes.data.data);
      if (bkRes?.data?.data) setBackupLogs(bkRes.data.data);
    } catch (e) {}
  };

  useEffect(() => {
    loadAdminExtras();
  }, []);

  const sections = [
    'Hospital Information',
    'Admin Profile',
    'Notification & Voice Note',
    'Message Settings',
    'Language Settings',
    ...(canAction('manage_users') ? ['Staff Logins & RBAC'] : []),
    ...(canAction('manage_backups') ? ['Backups & Cloud Export'] : [])
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
    try {
      await api.put('/hospital/settings', {
        settings: {
          voice_reply_enabled: Boolean(form.voice_reply_enabled),
          defaultLanguage: form.defaultLanguage,
          notifyEmail: Boolean(form.notifyEmail),
          notifySMS: Boolean(form.notifySMS)
        }
      });
    } catch (err) {}
    setSavedNotice('Settings saved & synced!');
    setTimeout(() => setSavedNotice(''), 3000);
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      await api.post('/users', newUser);
      setNewUser({ name: '', username: '', password: '', role: 'RECEPTIONIST', doctor_id: '', phone: '' });
      setSavedNotice('Staff login created!');
      setTimeout(() => setSavedNotice(''), 3000);
      loadAdminExtras();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create staff login');
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Remove staff login "${u.email}" (${u.role})?`)) return;
    try {
      await api.delete(`/users/${u.id}`);
      loadAdminExtras();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete account');
    }
  };

  const handleDownloadBackup = async (format) => {
    setBackupBusy(true);
    try {
      const response = await fetch(`/api/backups/export?format=${format}`, {
        headers: authHeader()
      });
      if (!response.ok) throw new Error('Backup export failed');
      const blob = await response.blob();
      const disp = response.headers.get('content-disposition') || '';
      const match = disp.match(/filename="([^"]+)"/);
      const filename = match ? match[1] : `vardan_backup_${Date.now()}.${format === 'enc' ? 'vardanbak' : format}`;
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      loadAdminExtras();
    } catch (err) {
      alert(err.message || 'Export error');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRunCloudBackup = async () => {
    setBackupBusy(true);
    try {
      const res = await api.post('/backups/run');
      setSavedNotice(res.data?.message || 'Cloud backup completed!');
      setTimeout(() => setSavedNotice(''), 4000);
      loadAdminExtras();
    } catch (err) {
      alert(err.response?.data?.message || 'Cloud backup failed');
    } finally {
      setBackupBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="pb-2 border-b border-slate-200 flex flex-wrap justify-between items-center gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Settings, RBAC Logins &amp; Automated Backups</h2>
          <p className="text-xs text-slate-500">Configure Vardan Hospital profile, Hindi Voice Note replies, Staff RBAC credentials, and encrypted daily backups.</p>
        </div>
        {savedNotice && (
          <span className="text-xs bg-emerald-100 text-emerald-800 px-3 py-1 rounded font-semibold">{savedNotice}</span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="admin-card p-0 overflow-hidden h-fit border border-slate-200">
          {sections.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setActiveSection(sec)}
              className={`w-full text-left px-3.5 py-2.5 text-xs font-semibold border-b border-slate-200 last:border-b-0 transition-colors cursor-pointer ${
                activeSection === sec
                  ? 'bg-[#2563eb] text-white border-l-4 border-l-[#1d4ed8]'
                  : 'bg-slate-50 text-slate-700 hover:bg-white'
              }`}
            >
              {sec}
            </button>
          ))}
        </div>

        <div className="md:col-span-3 admin-card space-y-4">
          <h3 className="font-bold text-slate-800 text-sm border-b border-slate-200 pb-2">{activeSection}</h3>

          {['Hospital Information', 'Admin Profile', 'Notification & Voice Note', 'Message Settings', 'Language Settings'].includes(activeSection) && (
            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              {activeSection === 'Hospital Information' && (
                <>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Hospital Name</label>
                    <input type="text" value={form.hospitalName} onChange={(e) => setForm({ ...form, hospitalName: e.target.value })} className="admin-input max-w-md" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Hospital Helpline Phone</label>
                    <input type="text" value={form.hospitalPhone} onChange={(e) => setForm({ ...form, hospitalPhone: e.target.value })} className="admin-input max-w-md" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Hospital Address</label>
                    <input type="text" value={form.hospitalAddress} onChange={(e) => setForm({ ...form, hospitalAddress: e.target.value })} className="admin-input max-w-lg" />
                  </div>
                </>
              )}

              {activeSection === 'Admin Profile' && (
                <>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Admin Name</label>
                    <input type="text" value={form.adminName} onChange={(e) => setForm({ ...form, adminName: e.target.value })} className="admin-input max-w-md" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Admin Email</label>
                    <input type="email" value={form.adminEmail} onChange={(e) => setForm({ ...form, adminEmail: e.target.value })} className="admin-input max-w-md" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Admin Contact Phone</label>
                    <input type="text" value={form.adminPhone} onChange={(e) => setForm({ ...form, adminPhone: e.target.value })} className="admin-input max-w-md" />
                  </div>
                </>
              )}

              {activeSection === 'Notification & Voice Note' && (
                <div className="space-y-3">
                  <label className="flex items-center space-x-2 cursor-pointer font-bold text-emerald-800 p-2.5 bg-emerald-50 border border-emerald-200 rounded-md">
                    <input
                      type="checkbox"
                      checked={Boolean(form.voice_reply_enabled)}
                      onChange={(e) => setForm({ ...form, voice_reply_enabled: e.target.checked })}
                    />
                    <Volume2 className="w-4 h-4 shrink-0" />
                    <span>Auto-attach Hindi Voice Note (TTS) with automated WhatsApp patient replies (for low-literacy patients)</span>
                  </label>
                  <label className="flex items-center space-x-2 cursor-pointer font-bold text-slate-700">
                    <input type="checkbox" checked={form.notifyEmail} onChange={(e) => setForm({ ...form, notifyEmail: e.target.checked })} />
                    <span>Send daily email digests for missed appointments</span>
                  </label>
                  <label className="flex items-center space-x-2 cursor-pointer font-bold text-slate-700">
                    <input type="checkbox" checked={form.notifySMS} onChange={(e) => setForm({ ...form, notifySMS: e.target.checked })} />
                    <span>Enable emergency SMS fallback alerts</span>
                  </label>
                </div>
              )}

              {activeSection === 'Message Settings' && (
                <div className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">WhatsApp Gateway</label>
                    <input type="text" value={form.whatsappGatewayMode} onChange={(e) => setForm({ ...form, whatsappGatewayMode: e.target.value })} className="admin-input max-w-md" />
                  </div>
                  {waStatus && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded max-w-md space-y-1">
                      <p><strong>WhatsApp Connection:</strong> {waStatus.status === 'CONNECTED' ? 'WhatsApp Connected' : waStatus.status}</p>
                      <p><strong>Connected Phone:</strong> {waStatus.connectedPhone || 'Not connected'}</p>
                    </div>
                  )}
                </div>
              )}

              {activeSection === 'Language Settings' && (
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Primary Dialogue Language</label>
                  <select value={form.defaultLanguage} onChange={(e) => setForm({ ...form, defaultLanguage: e.target.value })} className="admin-input max-w-md">
                    <option value="Hinglish (Hindi + English)">Hinglish (Hindi + English)</option>
                    <option value="Hindi">Pure Hindi</option>
                    <option value="English">English</option>
                  </select>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200">
                <button type="submit" className="btn-primary">Save Changes</button>
              </div>
            </form>
          )}

          {activeSection === 'Staff Logins & RBAC' && (
            <div className="space-y-4 text-xs">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-md text-blue-900">
                <strong>Strict RBAC Roles:</strong> Doctor sees only own OPD/Rx • Receptionist cannot delete expenses or inspect profit • Lab Tech sees only Lab &amp; Radiology • Pharmacist manages Medical Store &amp; Billing.
              </div>

              <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 border rounded-md bg-gray-50">
                <input required placeholder="Full Name" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} className="admin-input" />
                <input required placeholder="Login Username" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} className="admin-input" />
                <input required type="password" placeholder="Password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="admin-input" />
                <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className="admin-input">
                  <option value="RECEPTIONIST">Receptionist</option>
                  <option value="DOCTOR">Doctor (Scoped OPD/Rx)</option>
                  <option value="LAB_TECH">Lab Technician (Lab &amp; X-Ray Only)</option>
                  <option value="PHARMACIST">Pharmacist (Store &amp; Billing)</option>
                  <option value="NURSE">Ward / IPD Nurse</option>
                  <option value="HOSPITAL_ADMIN">Hospital Administrator</option>
                </select>
                {newUser.role === 'DOCTOR' ? (
                  <select value={newUser.doctor_id} onChange={(e) => setNewUser({ ...newUser, doctor_id: e.target.value })} className="admin-input">
                    <option value="">Link to Doctor Profile...</option>
                    {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                ) : (
                  <input placeholder="Phone (optional)" value={newUser.phone} onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })} className="admin-input" />
                )}
                <button type="submit" className="btn-primary justify-center">
                  <Plus className="w-3.5 h-3.5" /> Add Staff Account
                </button>
              </form>

              <div className="overflow-x-auto">
                <table className="admin-table text-xs">
                  <thead>
                    <tr>
                      <th>Staff Name</th>
                      <th>Username</th>
                      <th>RBAC Role</th>
                      <th>Linked Doctor</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="font-bold">{u.name}</td>
                        <td className="font-mono">{u.email}</td>
                        <td><span className="badge badge-info">{u.role}</span></td>
                        <td>{doctors.find((d) => d.id === u.doctor_id)?.name || '-'}</td>
                        <td><span className="badge badge-success">{u.status}</span></td>
                        <td>
                          {u.email !== 'vardan' && (
                            <button type="button" onClick={() => handleDeleteUser(u)} className="text-rose-700 hover:underline font-semibold cursor-pointer">
                              Remove
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSection === 'Backups & Cloud Export' && (
            <div className="space-y-4 text-xs">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-900 flex items-center gap-2">
                <HardDrive className="w-4 h-4 shrink-0" />
                <span>Automated daily cloud backup runs every night (23:00–23:59 IST). You can also download full snapshots or trigger an instant encrypted cloud backup below.</span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={backupBusy} onClick={() => handleDownloadBackup('zip')} className="btn-primary">
                  <Download className="w-3.5 h-3.5" /> Download Full ZIP (SQLite + JSON + DPDP CSV)
                </button>
                <button type="button" disabled={backupBusy} onClick={() => handleDownloadBackup('enc')} className="btn-secondary">
                  <Shield className="w-3.5 h-3.5 text-emerald-700" /> Download AES-256 Encrypted (.vardanbak)
                </button>
                <button type="button" disabled={backupBusy} onClick={() => handleDownloadBackup('json')} className="btn-secondary">
                  <Download className="w-3.5 h-3.5" /> JSON Snapshot
                </button>
                <button type="button" disabled={backupBusy} onClick={handleRunCloudBackup} className="btn-secondary">
                  <RefreshCw className={`w-3.5 h-3.5 ${backupBusy ? 'animate-spin' : ''}`} /> Run Cloud Backup Now
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="admin-table text-xs">
                  <thead>
                    <tr>
                      <th>Backup Artifact</th>
                      <th>Trigger</th>
                      <th>Size / Counts</th>
                      <th>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {backupLogs.length === 0 ? (
                      <tr><td colSpan={4} className="text-center py-4 text-gray-600">No backup runs logged yet.</td></tr>
                    ) : backupLogs.map((b) => (
                      <tr key={b.id}>
                        <td className="font-mono font-semibold">{b.resource_id || b.action}</td>
                        <td>{b.metadata?.trigger || b.action}</td>
                        <td>{b.metadata?.patients ?? 0} patients • {b.metadata?.bills ?? 0} bills</td>
                        <td>{new Date(b.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
