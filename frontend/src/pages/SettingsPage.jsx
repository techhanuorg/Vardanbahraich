import React, { useState } from 'react';

export default function SettingsPage() {
  const [activeSection, setActiveSection] = useState('Hospital Information');
  const [form, setForm] = useState({
    hospitalName: 'Techhanu Super Specialty Hospital',
    hospitalPhone: '+91 83181 41915',
    hospitalAddress: 'Civil Lines, Outer Ring Road, New Delhi - 110054',
    adminName: 'Hospital Administrator',
    adminEmail: 'admin@techhanuhospital.com',
    adminPhone: '+91 98765 43210',
    notifyEmail: true,
    notifySMS: false,
    whatsappGatewayUrl: 'http://localhost:8080',
    defaultLanguage: 'Hinglish (Hindi + English)'
  });

  const sections = [
    'Hospital Information',
    'Admin Profile',
    'Notification Settings',
    'Message Settings',
    'Language Settings'
  ];

  const handleSubmit = (e) => {
    e.preventDefault();
    alert('Settings saved successfully!');
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="pb-2 border-b border-slate-200">
        <h2 className="text-xl font-bold text-slate-800">Settings</h2>
        <p className="text-xs text-slate-500">Configure hospital profile, administrator account, and messaging options.</p>
      </div>

      {/* Two Column Settings Layout */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Left Side Settings Sections */}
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

        {/* Right Side Form */}
        <div className="md:col-span-3 wp-card space-y-4">
          <h3 className="font-bold text-slate-800 text-sm border-b border-slate-200 pb-2">
            {activeSection}
          </h3>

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
                  <label className="font-bold text-slate-700 block mb-1">Hospital Phone</label>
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
              <div>
                <label className="font-bold text-slate-700 block mb-1">Gateway Endpoint URL</label>
                <input 
                  type="text" 
                  value={form.whatsappGatewayUrl} 
                  onChange={(e) => setForm({ ...form, whatsappGatewayUrl: e.target.value })} 
                  className="wp-input max-w-md"
                />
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
              <button type="submit" className="wp-button-primary">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
