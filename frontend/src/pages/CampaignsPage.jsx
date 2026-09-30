import React, { useState } from 'react';
import { Plus, Send, FileText, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import api from '../services/api';

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState([
    { id: 1, name: 'Free Heart Checkup Camp Notice', audience: 'All Patients', recipients: 1284, sent: 1284, delivered: 1260, failed: 24, status: 'Completed' },
    { id: 2, name: 'Diabetic Health Guidelines', audience: 'Senior Citizens', recipients: 320, sent: 320, delivered: 315, failed: 5, status: 'Completed' },
    { id: 3, name: 'Monsoon Health & Dengue Advisory', audience: 'All Patients', recipients: 1284, sent: 0, delivered: 0, failed: 0, status: 'Draft' }
  ]);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [dispatchConfirmId, setDispatchConfirmId] = useState(null);

  const [newCamp, setNewCamp] = useState({
    name: '',
    audience: 'All Patients (1,284)',
    template: 'Namaste {{name}}, Vardan Hospital, Bahraich me Nisulk Free Health Consultation Camp ka aayojan ho raha hai.',
    recipients: 1284,
    schedule: 'Immediate'
  });

  const handleSaveCampaign = (status = 'Completed') => {
    if (!newCamp.name) return;
    setCampaigns([
      { 
        id: Date.now(), 
        name: newCamp.name,
        audience: newCamp.audience,
        recipients: newCamp.recipients,
        sent: status === 'Completed' ? newCamp.recipients : 0, 
        delivered: status === 'Completed' ? newCamp.recipients - 5 : 0, 
        failed: status === 'Completed' ? 5 : 0, 
        status 
      },
      ...campaigns
    ]);
    setShowCreateModal(false);
    setNewCamp({
      name: '',
      audience: 'All Patients (1,284)',
      template: 'Namaste {{name}}, Vardan Hospital, Bahraich me Nisulk Free Health Consultation Camp ka aayojan ho raha hai.',
      recipients: 1284,
      schedule: 'Immediate'
    });
  };

  const handleDispatchDraft = (id) => {
    setCampaigns(campaigns.map(c => c.id === id ? { ...c, status: 'Completed', sent: c.recipients, delivered: c.recipients - 2, failed: 2 } : c));
    setDispatchConfirmId(null);
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200">
        <div>
          <h2 className="text-xl font-bold text-gray-900 tracking-tight">WhatsApp Broadcast Campaigns</h2>
          <p className="text-xs text-gray-500 mt-0.5">Create and dispatch bulk WhatsApp messages for hospital health announcements & camps.</p>
        </div>

        <button onClick={() => setShowCreateModal(true)} className="btn-primary text-xs mt-2 sm:mt-0">
          <Plus className="w-4 h-4" /> Create Broadcast Campaign
        </button>
      </div>

      {/* Campaigns Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="admin-card">
          <p className="text-gray-500 font-semibold uppercase tracking-wider text-[11px]">Total Audience Reach</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">1,284 Patients</p>
          <p className="text-blue-600 font-medium mt-0.5">Opted-in WhatsApp recipients</p>
        </div>
        <div className="admin-card">
          <p className="text-gray-500 font-semibold uppercase tracking-wider text-[11px]">Messages Sent</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">2,888</p>
          <p className="text-emerald-600 font-medium mt-0.5">99.1% Delivery Success Rate</p>
        </div>
        <div className="admin-card">
          <p className="text-gray-500 font-semibold uppercase tracking-wider text-[11px]">Active Campaigns</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">3 Broadcasts</p>
          <p className="text-amber-600 font-medium mt-0.5">1 Draft ready for dispatch</p>
        </div>
      </div>

      {/* Campaigns Data Table */}
      <div className="admin-card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Campaign Name</th>
                <th>Audience Segment</th>
                <th>Recipients</th>
                <th>Sent</th>
                <th>Delivered</th>
                <th>Failed</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map(c => (
                <tr key={c.id} className="hover:bg-gray-50 transition-colors">
                  <td className="font-bold text-gray-900">{c.name}</td>
                  <td className="text-gray-700">{c.audience}</td>
                  <td className="font-mono text-gray-700">{c.recipients}</td>
                  <td className="font-mono text-gray-700">{c.sent}</td>
                  <td className="font-mono text-emerald-700 font-bold">{c.delivered}</td>
                  <td className="font-mono text-red-600">{c.failed}</td>
                  <td>
                    <span className={c.status === 'Completed' ? 'badge badge-success' : 'badge badge-warning'}>
                      {c.status}
                    </span>
                  </td>
                  <td className="text-right space-x-2">
                    {c.status === 'Draft' ? (
                      <button 
                        onClick={() => setDispatchConfirmId(c.id)}
                        className="btn-primary py-1 px-2.5 text-xs inline-flex items-center gap-1"
                      >
                        <Send className="w-3 h-3" /> Dispatch Now
                      </button>
                    ) : (
                      <button className="text-blue-600 hover:text-blue-800 font-semibold text-xs">
                        View Analytics
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE CAMPAIGN MODAL FORM */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-gray-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-300 rounded-md p-5 w-full max-w-lg shadow-xl space-y-4">
            <div className="flex justify-between items-center border-b border-gray-200 pb-2.5">
              <h3 className="font-bold text-gray-900 text-sm">Create WhatsApp Broadcast Campaign</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-gray-400 font-bold">✕</button>
            </div>

            <form onSubmit={(e) => { e.preventDefault(); handleSaveCampaign('Completed'); }} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-gray-700 mb-1 block">Campaign Title *</label>
                <input 
                  type="text" 
                  required 
                  value={newCamp.name} 
                  onChange={(e) => setNewCamp({ ...newCamp, name: e.target.value })} 
                  className="admin-input" 
                  placeholder="e.g. Free Eye Checkup Camp Advisory"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Audience Segment</label>
                  <select 
                    value={newCamp.audience} 
                    onChange={(e) => setNewCamp({ ...newCamp, audience: e.target.value })} 
                    className="admin-input"
                  >
                    <option value="All Patients (1,284)">All Patients (1,284)</option>
                    <option value="Neurology Camp Patients (320)">Neurology Camp Patients (320)</option>
                    <option value="Senior Citizens (180)">Senior Citizens (180)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-gray-700 mb-1 block">Dispatch Schedule</label>
                  <select 
                    value={newCamp.schedule} 
                    onChange={(e) => setNewCamp({ ...newCamp, schedule: e.target.value })} 
                    className="admin-input"
                  >
                    <option value="Immediate">Send Immediately</option>
                    <option value="Tomorrow 10:00 AM">Tomorrow 10:00 AM</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-gray-700 mb-1 block">WhatsApp Broadcast Message Template *</label>
                <textarea 
                  rows="4" 
                  required 
                  value={newCamp.template} 
                  onChange={(e) => setNewCamp({ ...newCamp, template: e.target.value })} 
                  className="admin-input font-mono text-xs" 
                />
              </div>

              <div className="pt-3 flex justify-end space-x-2 border-t border-gray-200">
                <button type="button" onClick={() => handleSaveCampaign('Draft')} className="btn-secondary">Save Draft</button>
                <button type="submit" className="btn-primary">Dispatch Broadcast</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DISPATCH CONFIRMATION MODAL */}
      {dispatchConfirmId && (
        <div className="fixed inset-0 bg-gray-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-300 rounded-md p-5 w-full max-w-sm shadow-xl space-y-4">
            <div className="flex items-center space-x-2.5 text-blue-700">
              <Send className="w-5 h-5 shrink-0" />
              <h3 className="font-bold text-gray-900 text-sm">Confirm WhatsApp Broadcast Dispatch</h3>
            </div>
            <p className="text-xs text-gray-600">
              This action will send bulk WhatsApp messages to <strong>1,284 recipients</strong> via WhatsApp Gateway. Do you wish to proceed?
            </p>
            <div className="flex justify-end space-x-2 border-t border-gray-200 pt-3">
              <button onClick={() => setDispatchConfirmId(null)} className="btn-secondary">Cancel</button>
              <button onClick={() => handleDispatchDraft(dispatchConfirmId)} className="btn-primary">Confirm & Send</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
