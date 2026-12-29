import React, { useState, useEffect } from 'react';
import api from '../services/api';
import {
  Plus, Send, Pause, Play, ShieldCheck, CheckCircle2,
  Clock, AlertCircle, RefreshCw, Users, Megaphone
} from 'lucide-react';

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState([]);
  const [patientsCount, setPatientsCount] = useState(0);
  const [quota, setQuota] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [dispatchConfirmId, setDispatchConfirmId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionBusyId, setActionBusyId] = useState(null);

  const [newCamp, setNewCamp] = useState({
    name: '',
    audience: 'all_patients',
    message: 'Namaste {{name}}, Vardan Hospital, Bahraich mein nisulk health camp ka aayojan ho raha hai.'
  });

  const fetchData = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const [campRes, patRes, quotaRes] = await Promise.all([
        api.get('/campaigns'),
        api.get('/patients?limit=200'),
        api.get('/campaigns/wa-quota').catch(() => ({ data: { success: false } }))
      ]);

      if (campRes.data?.success) {
        setCampaigns(campRes.data.data || []);
      }

      if (patRes.data?.success) {
        const pData = patRes.data.data;
        const count =
          typeof pData?.total === 'number'
            ? pData.total
            : Array.isArray(pData?.patients)
            ? pData.patients.length
            : Array.isArray(pData)
            ? pData.length
            : 0;
        setPatientsCount(count);
      }

      if (quotaRes.data?.success) {
        setQuota(quotaRes.data.data);
      }
    } catch (err) {
      console.error('Error fetching campaign data:', err);
      setError('Network error while loading campaign data');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(true);
  }, []);

  // Poll live progress every 4s while any broadcast queue is processing
  useEffect(() => {
    const hasRunning = campaigns.some((c) => c.status === 'processing');
    if (!hasRunning) return undefined;
    const t = setInterval(() => fetchData(false), 4000);
    return () => clearInterval(t);
  }, [campaigns]);

  const handleCreateCampaign = async (e) => {
    e.preventDefault();
    if (!newCamp.name.trim() || !newCamp.message.trim()) return;

    setSubmitting(true);
    try {
      const res = await api.post('/campaigns', {
        name: newCamp.name.trim(),
        targetAudience: newCamp.audience,
        messageContent: newCamp.message.trim()
      });

      if (res.data?.success) {
        setShowCreateModal(false);
        setNewCamp({
          name: '',
          audience: 'all_patients',
          message: 'Namaste {{name}}, Vardan Hospital, Bahraich mein nisulk health camp ka aayojan ho raha hai.'
        });
        fetchData(false);
      } else {
        alert(res.data?.message || 'Failed to create campaign');
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error creating campaign');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDispatchCampaign = async (id) => {
    setActionBusyId(id);
    try {
      const res = await api.post(`/campaigns/${id}/dispatch`);
      if (res.data?.success) {
        setDispatchConfirmId(null);
        fetchData(false);
      } else {
        alert(res.data?.message || 'Failed to dispatch campaign');
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error dispatching campaign');
    } finally {
      setActionBusyId(null);
    }
  };

  const handlePauseCampaign = async (id) => {
    setActionBusyId(id);
    try {
      await api.post(`/campaigns/${id}/pause`);
      fetchData(false);
    } catch (err) {
      alert('Failed to pause campaign');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleResumeCampaign = async (id) => {
    setActionBusyId(id);
    try {
      await api.post(`/campaigns/${id}/resume`);
      fetchData(false);
    } catch (err) {
      alert('Failed to resume campaign');
    } finally {
      setActionBusyId(null);
    }
  };

  const totalSent = campaigns.reduce((acc, c) => acc + (c.successful_count || 0), 0);
  const activeCount = campaigns.filter((c) => c.status === 'completed' || c.status === 'processing').length;
  const quotaPct = quota && quota.dailyCap > 0 ? Math.min(100, Math.round((quota.sentCount / quota.dailyCap) * 100)) : 0;

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200">
        <div>
          <h2 className="text-xl font-bold text-gray-900 tracking-tight">WhatsApp Broadcast Campaigns (Anti-Ban Queue)</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Rate-limited bulk WhatsApp broadcasts with opt-out filtering, IST business-hours guard, and daily cap safety.
          </p>
        </div>

        <div className="flex items-center gap-2 mt-2 sm:mt-0">
          <button
            onClick={() => fetchData(true)}
            className="btn-secondary text-xs inline-flex items-center space-x-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="btn-primary text-xs inline-flex items-center space-x-1"
          >
            <Plus className="w-4 h-4" />
            <span>Create Broadcast Campaign</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Anti-Ban Safety Quota Strip */}
      {quota && (
        <div className="admin-card bg-emerald-50/60 border-emerald-200 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-emerald-950">
                Anti-Ban Daily Guard: {quota.sentCount} / {quota.dailyCap} sent today ({quota.remaining} remaining)
              </p>
              <p className="text-emerald-800 text-[11px] mt-0.5">
                Pacing: 15-45s human delay • 10 msgs/batch + 3 min pause • IST Window ({quota.businessHours?.start || 9}:00-{quota.businessHours?.end || 20}:00):{' '}
                <strong>{quota.withinBusinessHours ? 'OPEN (Safe to Send)' : 'PAUSED (Outside Hours)'}</strong>
              </p>
            </div>
          </div>
          <div className="w-full md:w-52">
            <div className="w-full h-2 bg-emerald-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${quotaPct >= 90 ? 'bg-red-600' : 'bg-emerald-600'}`}
                style={{ width: `${quotaPct}%` }}
              />
            </div>
            <p className="text-[10px] text-emerald-800 mt-1 text-right font-mono">
              Broadcasts: {quota.broadcastCount} | Reminders: {quota.reminderCount}
            </p>
          </div>
        </div>
      )}

      {/* Campaigns Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="admin-card">
          <p className="text-gray-500 font-semibold uppercase tracking-wider text-[11px]">Total Patient Audience</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{patientsCount} Patients</p>
          <p className="text-blue-600 font-medium mt-0.5">Deduplicated Opt-In Registry</p>
        </div>
        <div className="admin-card">
          <p className="text-gray-500 font-semibold uppercase tracking-wider text-[11px]">Total Messages Sent</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{totalSent}</p>
          <p className="text-emerald-600 font-medium mt-0.5">Delivered via Vardan WhatsApp</p>
        </div>
        <div className="admin-card">
          <p className="text-gray-500 font-semibold uppercase tracking-wider text-[11px]">Total Broadcasts</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{campaigns.length} Broadcasts</p>
          <p className="text-amber-600 font-medium mt-0.5">{activeCount} Active / Completed</p>
        </div>
      </div>

      {/* Campaigns Data Table */}
      <div className="admin-card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-xs text-gray-500 flex flex-col items-center justify-center space-y-2">
              <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
              <span>Loading campaigns...</span>
            </div>
          ) : campaigns.length === 0 ? (
            <div className="p-10 text-center text-xs text-gray-500 space-y-3">
              <Megaphone className="w-8 h-8 text-gray-300 mx-auto" />
              <p className="text-sm font-semibold text-gray-800">No Broadcast Campaigns Found</p>
              <p className="text-xs text-gray-500 max-w-sm mx-auto">
                Click below to create a rate-limited anti-ban WhatsApp broadcast campaign for Vardan Hospital patients.
              </p>
              <button
                onClick={() => setShowCreateModal(true)}
                className="btn-primary text-xs px-4 py-2"
              >
                + Create Broadcast Campaign
              </button>
            </div>
          ) : (
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Campaign Title</th>
                  <th>Target Segment</th>
                  <th>Recipients</th>
                  <th>Sent</th>
                  <th>Deferred / Opt-Out</th>
                  <th>Failed</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50 transition-colors">
                    <td>
                      <p className="font-bold text-gray-900">{c.name}</p>
                      {c.error_message && (
                        <p className="text-[10px] text-amber-700 mt-0.5">{c.error_message}</p>
                      )}
                    </td>
                    <td className="text-gray-700 capitalize">
                      {c.target_audience ? c.target_audience.replace(/_/g, ' ') : 'All Patients'}
                    </td>
                    <td className="font-mono text-gray-700">{c.total_recipients || 0}</td>
                    <td className="font-mono text-emerald-700 font-bold">{c.successful_count || 0}</td>
                    <td className="font-mono text-amber-700">
                      {(c.deferred_count || 0)} def / {(c.opted_out_skipped || 0)} opt-out
                    </td>
                    <td className="font-mono text-red-600">{c.failed_count || 0}</td>
                    <td>
                      <span
                        className={
                          c.status === 'completed'
                            ? 'badge badge-success'
                            : c.status === 'processing'
                            ? 'badge bg-blue-100 text-blue-800'
                            : 'badge badge-warning'
                        }
                      >
                        {c.status ? c.status.toUpperCase() : 'DRAFT'}
                      </span>
                    </td>
                    <td className="text-right space-x-2">
                      {c.status === 'draft' && (
                        <button
                          onClick={() => setDispatchConfirmId(c.id)}
                          disabled={actionBusyId === c.id}
                          className="btn-primary py-1 px-2.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3 h-3" /> Dispatch Safely
                        </button>
                      )}
                      {c.status === 'processing' && (
                        <button
                          onClick={() => handlePauseCampaign(c.id)}
                          disabled={actionBusyId === c.id}
                          className="btn-secondary py-1 px-2.5 text-xs inline-flex items-center gap-1 text-amber-700"
                        >
                          <Pause className="w-3 h-3" /> Pause
                        </button>
                      )}
                      {(c.status === 'paused' || c.status === 'paused_quota' || c.status === 'deferred') && (
                        <button
                          onClick={() => handleResumeCampaign(c.id)}
                          disabled={actionBusyId === c.id}
                          className="btn-primary py-1 px-2.5 text-xs inline-flex items-center gap-1"
                        >
                          <Play className="w-3 h-3" /> Resume
                        </button>
                      )}
                      {c.status === 'completed' && (
                        <span className="text-xs text-emerald-700 font-semibold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Done
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* CREATE CAMPAIGN MODAL FORM */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-gray-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-300 rounded-lg p-5 w-full max-w-lg shadow-xl space-y-4">
            <div className="flex justify-between items-center border-b border-gray-200 pb-2.5">
              <h3 className="font-bold text-gray-900 text-sm">Create WhatsApp Broadcast Campaign</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-gray-400 font-bold p-1">✕</button>
            </div>

            <form onSubmit={handleCreateCampaign} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-gray-700 mb-1 block">Campaign Title *</label>
                <input
                  type="text"
                  required
                  value={newCamp.name}
                  onChange={(e) => setNewCamp({ ...newCamp, name: e.target.value })}
                  className="admin-input"
                  placeholder="e.g. Neurology Special Camp Announcement"
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 mb-1 block">Target Audience Segment</label>
                <select
                  value={newCamp.audience}
                  onChange={(e) => setNewCamp({ ...newCamp, audience: e.target.value })}
                  className="admin-input"
                >
                  <option value="all_patients">All Opted-In Patients ({patientsCount})</option>
                  <option value="followup_due">Patients with Follow-up Due</option>
                  <option value="appointment_patients">Patients with Appointments</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-gray-700 mb-1 block">
                  Message Content * <span className="font-normal text-gray-500">(Use {'{{name}}'} for personalization)</span>
                </label>
                <textarea
                  rows="4"
                  required
                  value={newCamp.message}
                  onChange={(e) => setNewCamp({ ...newCamp, message: e.target.value })}
                  className="admin-input font-mono text-xs"
                  placeholder="Type official WhatsApp broadcast message..."
                />
                <p className="text-[11px] text-emerald-700 mt-1">
                  Auto-appends opt-out footer ("STOP likhein") and enforces 15-45s jitter + daily limit guard.
                </p>
              </div>

              <div className="pt-3 flex justify-end space-x-2 border-t border-gray-200">
                <button type="button" onClick={() => setShowCreateModal(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="btn-primary">
                  {submitting ? 'Creating...' : 'Create Campaign'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DISPATCH CONFIRMATION MODAL */}
      {dispatchConfirmId && (
        <div className="fixed inset-0 bg-gray-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-300 rounded-lg p-5 w-full max-w-sm shadow-xl space-y-4">
            <div className="flex items-center space-x-2.5 text-blue-700">
              <ShieldCheck className="w-5 h-5 shrink-0" />
              <h3 className="font-bold text-gray-900 text-sm">Start Anti-Ban Broadcast Queue</h3>
            </div>
            <p className="text-xs text-gray-600 leading-relaxed">
              Messages run safely in the background with 15-45s random intervals, 3-minute batch pauses, active WhatsApp check, and automatic stop at your daily cap ({quota?.dailyCap || 50}/day). You can pause anytime.
            </p>
            <div className="flex justify-end space-x-2 border-t border-gray-200 pt-3">
              <button onClick={() => setDispatchConfirmId(null)} className="btn-secondary">Cancel</button>
              <button
                onClick={() => handleDispatchCampaign(dispatchConfirmId)}
                disabled={actionBusyId === dispatchConfirmId}
                className="btn-primary"
              >
                {actionBusyId === dispatchConfirmId ? 'Starting...' : 'Confirm & Queue'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
