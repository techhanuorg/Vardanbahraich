import React, { useState, useEffect, useCallback } from 'react';
import {
  MessageSquare,
  Mail,
  Send,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Clock
} from 'lucide-react';
import api from '../services/api';

const MODULES = [
  'General System',
  'WhatsApp Automation',
  'Broadcast Campaigns',
  'Patient Appointments',
  'OPD & Billing',
  'IPD & Beds',
  'Laboratory & Radiology',
  'Settings & Access'
];

const PRIORITIES = [
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' }
];

const DEFAULT_SUPPORT = {
  whatsappConfigured: true,
  whatsappRedirectPath: '/api/helpdesk/whatsapp-redirect',
  email: 'techhanu.io@gmail.com',
  mailtoUrl: 'mailto:techhanu.io@gmail.com',
  hospitalName: 'Vardan Hospital, Bahraich'
};

export default function HelpDeskPage() {
  const [support, setSupport] = useState(DEFAULT_SUPPORT);
  const [recentActivity, setRecentActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [copiedEmail, setCopiedEmail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState(null);

  const [form, setForm] = useState({
    module: 'General System',
    priority: 'normal',
    reporterName: '',
    reporterPhone: '',
    subject: '',
    description: ''
  });

  const loadHelpDesk = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await api.get('/helpdesk/info');
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        setSupport({
          whatsappConfigured: d.whatsappConfigured !== false,
          whatsappRedirectPath: d.whatsappRedirectPath || DEFAULT_SUPPORT.whatsappRedirectPath,
          email: d.email || DEFAULT_SUPPORT.email,
          mailtoUrl: d.mailtoUrl || `mailto:${d.email || DEFAULT_SUPPORT.email}`,
          hospitalName: d.hospitalName || DEFAULT_SUPPORT.hospitalName
        });
        setRecentActivity(Array.isArray(d.recentAlerts) ? d.recentAlerts : []);
      }
    } catch {
      // Keep default support metadata when API is temporarily unreachable
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadHelpDesk(false);
  }, [loadHelpDesk]);

  const buildWhatsAppRedirectUrl = () => {
    const basePath = support.whatsappRedirectPath || DEFAULT_SUPPORT.whatsappRedirectPath;
    const params = new URLSearchParams();
    if (form.module) params.set('module', form.module);
    if (form.priority) params.set('priority', form.priority);
    if (form.reporterName.trim()) params.set('name', form.reporterName.trim());
    if (form.reporterPhone.trim()) params.set('phone', form.reporterPhone.trim());
    if (form.subject.trim()) params.set('subject', form.subject.trim());
    if (form.description.trim()) params.set('description', form.description.trim());
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const buildMailtoUrl = () => {
    const email = support.email || DEFAULT_SUPPORT.email;
    const sub = form.subject.trim()
      ? `[${support.hospitalName}] [${form.module}] ${form.subject.trim()}`
      : `[${support.hospitalName}] Support Request`;
    const bodyLines = [
      `Hospital: ${support.hospitalName}`,
      `Module: ${form.module}`,
      `Priority: ${form.priority.toUpperCase()}`,
      form.reporterName.trim() ? `Reported By: ${form.reporterName.trim()}` : null,
      form.reporterPhone.trim() ? `Callback Contact: ${form.reporterPhone.trim()}` : null,
      '',
      form.description.trim() || 'Please assist with the issue described above.'
    ].filter((line) => line !== null);

    return `mailto:${email}?subject=${encodeURIComponent(sub)}&body=${encodeURIComponent(bodyLines.join('\n'))}`;
  };

  const handleCopyEmail = async () => {
    const email = support.email || DEFAULT_SUPPORT.email;
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // Fallback ignored when clipboard API is unavailable
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.subject.trim() || !form.description.trim()) {
      setSubmitFeedback({ type: 'error', text: 'Please enter both a subject and issue details.' });
      return;
    }

    setSubmitting(true);
    setSubmitFeedback(null);
    try {
      const res = await api.post('/helpdesk/report', {
        module: form.module,
        priority: form.priority,
        reporterName: form.reporterName.trim(),
        reporterPhone: form.reporterPhone.trim(),
        subject: form.subject.trim(),
        description: form.description.trim()
      });

      if (res.data?.success) {
        if (res.data?.data) {
          setRecentActivity((prev) => [res.data.data, ...prev].slice(0, 20));
        }
        setSubmitFeedback({
          type: 'success',
          text: res.data.message || 'Support ticket submitted.'
        });
        setForm((prev) => ({
          ...prev,
          subject: '',
          description: ''
        }));
      }
    } catch (err) {
      setSubmitFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Unable to submit ticket. Use WhatsApp or Email below.'
      });
    } finally {
      setSubmitting(false);
    }
  };

  const getSeverityBadge = (severity = '') => {
    const level = String(severity).toUpperCase();
    if (level === 'CRITICAL' || level === 'ERROR') return 'badge badge-danger';
    if (level === 'SUPPORT') return 'badge badge-warning';
    return 'badge badge-info';
  };

  const getDeliveryLabel = (item) => {
    if (item.deliveredViaWhatsApp) return { text: 'Notified', className: 'badge badge-success' };
    if (item.queued) return { text: 'Queued', className: 'badge badge-warning' };
    return { text: 'Logged', className: 'badge badge-info' };
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="pb-2 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Help Desk</h2>
          <p className="text-xs text-slate-500">
            Contact technical support or raise a service request for Vardan Hospital.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadHelpDesk(true)}
          disabled={refreshing}
          className="btn-secondary self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Refreshing' : 'Refresh'}</span>
        </button>
      </div>

      {/* Support Channels */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* WhatsApp Support Card (redirect handled server-side without exposing contact number) */}
        <div className="admin-card flex flex-col justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">WhatsApp Support</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Direct technical support desk via WhatsApp
              </p>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Start a direct support chat for urgent operational or messaging issues.
              </p>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500">
              Channel status: {support.whatsappConfigured ? 'Available' : 'Configured'}
            </span>
            <a
              href={buildWhatsAppRedirectUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chat on WhatsApp</span>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>
          </div>
        </div>

        {/* Email Support Card */}
        <div className="admin-card flex flex-col justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">Email Support</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Service tickets, screenshots & configuration help
              </p>
              <p className="text-xs font-mono font-medium text-slate-800 mt-2 break-all">
                {support.email}
              </p>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCopyEmail}
              className="btn-secondary"
            >
              {copiedEmail ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Email</span>
                </>
              )}
            </button>
            <a
              href={buildMailtoUrl()}
              className="btn-primary"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Send Email</span>
            </a>
          </div>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Ticket Form */}
        <div className="lg:col-span-7 admin-card">
          <div className="pb-3 mb-4 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">Submit Support Request</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Fill in the details below to submit a ticket or send directly via WhatsApp or Email.
            </p>
          </div>

          {submitFeedback && (
            <div
              className={`mb-4 px-3 py-2.5 rounded-md border text-xs flex items-start gap-2 ${
                submitFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {submitFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              )}
              <span>{submitFeedback.text}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Area / Module
                </label>
                <select
                  value={form.module}
                  onChange={(e) => setForm({ ...form, module: e.target.value })}
                  className="admin-input"
                >
                  {MODULES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Priority
                </label>
                <select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="admin-input"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Staff Name <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  type="text"
                  value={form.reporterName}
                  onChange={(e) => setForm({ ...form, reporterName: e.target.value })}
                  placeholder="e.g. Reception Desk"
                  className="admin-input"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Callback Number <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  type="text"
                  value={form.reporterPhone}
                  onChange={(e) => setForm({ ...form, reporterPhone: e.target.value })}
                  placeholder="10-digit staff number"
                  className="admin-input"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Subject <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                placeholder="Brief summary of the issue"
                className="admin-input"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Issue Details <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={4}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Mention the screen, action performed, and any error message shown."
                className="admin-input resize-y"
                required
              />
            </div>

            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={buildWhatsAppRedirectUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border border-emerald-600 text-emerald-700 hover:bg-emerald-50 transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Send via WhatsApp</span>
                </a>
                <a
                  href={buildMailtoUrl()}
                  className="btn-secondary"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Send via Email</span>
                </a>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-primary disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? 'Submitting...' : 'Submit Ticket'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right Side: Activity & Guidelines */}
        <div className="lg:col-span-5 space-y-4">
          <div className="admin-card">
            <div className="pb-2.5 mb-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Recent Tickets & Incidents</h3>
              {recentActivity.length > 0 && (
                <span className="text-[11px] font-medium text-slate-500">
                  {recentActivity.length}
                </span>
              )}
            </div>

            {loading ? (
              <p className="text-xs text-slate-500 py-4 text-center">Loading activity...</p>
            ) : recentActivity.length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-xs text-slate-500">No support requests recorded yet.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto pr-1">
                {recentActivity.slice(0, 10).map((item) => {
                  const statusInfo = getDeliveryLabel(item);
                  return (
                    <div key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={getSeverityBadge(item.severity)}>
                            {item.severity || 'INFO'}
                          </span>
                          <span className="text-xs font-medium text-slate-800 truncate">
                            {item.module || 'System'}
                          </span>
                        </div>
                        <span className={statusInfo.className}>{statusInfo.text}</span>
                      </div>
                      <p className="text-xs text-slate-700 leading-snug break-words">
                        {item.message}
                      </p>
                      <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
                        <Clock className="w-3 h-3" />
                        <span>{item.timeIST || item.timestamp}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="admin-card bg-slate-50">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
              Support Guidelines
            </h4>
            <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
              <li>Include the affected module and exact error text when reporting an issue.</li>
              <li>Use Urgent priority or WhatsApp if reception or OPD workflow is impacted.</li>
              <li>Attach screenshots via email when reporting display or billing discrepancies.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
