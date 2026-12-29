import React, { useState, useEffect } from 'react';
import api from '../services/api';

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
  whatsappGatewayMode: 'WhatsApp Automation Engine',
  defaultLanguage: 'Hinglish (Hindi + English)'
};

export default function SettingsPage() {
  const [activeSection, setActiveSection] = useState('Hospital Information');
  const [savedNotice, setSavedNotice] = useState('');
  const [waStatus, setWaStatus] = useState(null);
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

  useEffect(() => {
    api.get('/whatsapp/status').then((res) => {
      if (res.data?.success) setWaStatus(res.data.data);
    }).catch(() => {});
  }, []);

  const sections = [
    'Hospital Information',
    'Admin Profile',
    'Notification Settings',
    'Message Settings',
    'Language Settings'
  ];

  const handleSubmit = (e) => {
    e.preventDefault();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
    setSavedNotice('Settings saved successfully!');
    setTimeout(() => setSavedNotice(''), 3000);
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="pb-2 border-b border-slate-200 flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Settings</h2>
          <p className="text-xs text-slate-500">Configure Vardan Hospital profile, administrator account, and WhatsApp gateway status.</p>
        </div>
        {savedNotice && (
          <span className="text-xs bg-emerald-100 text-emerald-800 px-3 py-1 rounded font-semibold">{savedNotice}</span>
        )}
      </div>

      {/* Two Column Settings Layout */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="wp-card p-0 overflow-hidden h-fit border border-slate-200">
          {sections.map((sec) => (
            <button
              key={sec}
              onClick={() => setActiveSection(sec)}
              className={`w-full text-left px-3.5 py-2.5 text-xs font-semibold border-b border-slate-200 last:border-b-0 transition-colors ${
                activeSection === sec
                  ? 'bg-[#2563eb] text-white border-l-4 border-l-[#1d4ed8]'
                  : 'bg-slate-50 text-slate-700 hover:bg-white'
              }`}
            >
              {sec}
            </button>
          ))}
        </div>

        <div className="md:col-span-3 wp-card space-y-4">
          <h3 className="font-bold text-slate-800 text-sm border-b border-slate-200 pb-2">{activeSection}</h3>

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            {activeSection === 'Hospital Information' && (
              <>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Hospital Name</label>
                  <input
                    type="text"
                    value={form.hospitalName}
                    onChange={(e) => setForm({ ...form, hospitalName: e.target.value })}
                    className="wp-input max-w-md"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Hospital Helpline Phone</label>
                  <input
                    type="text"
                    value={form.hospitalPhone}
                    onChange={(e) => setForm({ ...form, hospitalPhone: e.target.value })}
                    className="wp-input max-w-md"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Hospital Address</label>
                  <input
                    type="text"
                    value={form.hospitalAddress}
                    onChange={(e) => setForm({ ...form, hospitalAddress: e.target.value })}
                    className="wp-input max-w-lg"
                  />
                </div>
              </>
            )}

            {activeSection === 'Admin Profile' && (
              <>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Admin Name</label>
                  <input
                    type="text"
                    value={form.adminName}
                    onChange={(e) => setForm({ ...form, adminName: e.target.value })}
                    className="wp-input max-w-md"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Admin Email</label>
                  <input
                    type="email"
                    value={form.adminEmail}
                    onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
                    className="wp-input max-w-md"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Admin Contact Phone</label>
                  <input
                    type="text"
                    value={form.adminPhone}
                    onChange={(e) => setForm({ ...form, adminPhone: e.target.value })}
                    className="wp-input max-w-md"
                  />
                </div>
              </>
            )}

            {activeSection === 'Notification Settings' && (
              <div className="space-y-2">
                <label className="flex items-center space-x-2 cursor-pointer font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.notifyEmail}
                    onChange={(e) => setForm({ ...form, notifyEmail: e.target.checked })}
                  />
                  <span>Send daily email digests for missed appointments</span>
                </label>
                <label className="flex items-center space-x-2 cursor-pointer font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.notifySMS}
                    onChange={(e) => setForm({ ...form, notifySMS: e.target.checked })}
                  />
                  <span>Enable emergency SMS fallback alerts</span>
                </label>
              </div>
            )}

            {activeSection === 'Message Settings' && (
              <div className="space-y-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">WhatsApp Gateway</label>
                  <input
                    type="text"
                    value={form.whatsappGatewayMode}
                    onChange={(e) => setForm({ ...form, whatsappGatewayMode: e.target.value })}
                    className="wp-input max-w-md"
                  />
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
                <select
                  value={form.defaultLanguage}
                  onChange={(e) => setForm({ ...form, defaultLanguage: e.target.value })}
                  className="wp-input max-w-md"
                >
                  <option value="Hinglish (Hindi + English)">Hinglish (Hindi + English)</option>
                  <option value="Hindi">Pure Hindi</option>
                  <option value="English">English</option>
                </select>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200">
              <button type="submit" className="wp-button-primary">Save Changes</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
