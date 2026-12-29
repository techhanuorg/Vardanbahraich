import React, { useState, useEffect } from 'react';
import {
  LifeBuoy, MessageSquare, Mail, Copy, Check, Send,
  AlertTriangle, CheckCircle2, Clock, RefreshCw, ExternalLink, Phone
} from 'lucide-react';
import api from '../services/api';

const DEFAULT_SUPPORT = {
  whatsappNumber: '8470901434',
  whatsappE164: '+918470901434',
  whatsappDisplay: '+91 8470901434',
  whatsappUrl: 'https://wa.me/918470901434',
  email: 'techhanu.io@gmail.com',
  mailtoUrl: 'mailto:techhanu.io@gmail.com',
  hospitalName: 'Vardan Hospital, Bahraich'
};

export default function HelpDeskPage() {
  const [support, setSupport] = useState(DEFAULT_SUPPORT);
  const [recentAlerts, setRecentAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copiedField, setCopiedField] = useState('');

  const [moduleName, setModuleName] = useState('WhatsApp Assistant');
  const [priority, setPriority] = useState('normal');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterPhone, setReporterPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [testingAlert, setTestingAlert] = useState(false);
  const [statusNotice, setStatusNotice] = useState(null);

  const fetchHelpDeskInfo = async () => {
    setLoading(true);
    try {
      const res = await api.get('/helpdesk/info');
      if (res.data?.success && res.data.data) {
        const { recentAlerts: alertsList, ...contactInfo } = res.data.data;
        setSupport({ ...DEFAULT_SUPPORT, ...contactInfo });
        setRecentAlerts(Array.isArray(alertsList) ? alertsList : []);
      }
    } catch (err) {
      console.warn('Help desk info fallback active:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHelpDeskInfo();
  }, []);

  const handleCopy = async (label, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField(''), 2000);
    } catch (e) {}
  };

  const buildDirectWhatsAppLink = (customSubject, customDesc) => {
    const text = customSubject || customDesc
      ? `Namaste, Vardan Hospital System Help Desk:\n*Module:* ${moduleName}\n*Problem:* ${customSubject || 'Technical Issue'}\n*Details:* ${customDesc || ''}`
      : 'Namaste, mujhe Vardan Hospital System me technical help chahiye.';
    return `https://wa.me/${support.whatsappE164.replace('+', '')}?text=${encodeURIComponent(text)}`;
  };

  const buildDirectMailLink = (customSubject, customDesc) => {
    const mailSubject = customSubject
      ? `[Vardan Hospital Help Desk] ${moduleName}: ${customSubject}`
      : '[Vardan Hospital Help Desk] Technical Support Request';
    const mailBody = customDesc
      ? `Module / Page: ${moduleName}\nPriority: ${priority}\nReporter: ${reporterName || 'Hospital Staff'} (${reporterPhone || 'N/A'})\n\nProblem Details:\n${customDesc}`
      : 'Namaste,\n\nMujhe Vardan Hospital System me is samasya par help chahiye:\n';
    return `mailto:${support.email}?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(mailBody)}`;
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) return;

    setSubmitting(true);
    setStatusNotice(null);
    try {
      const res = await api.post('/helpdesk/report', {
        module: moduleName,
        priority,
        subject: subject.trim(),
        description: description.trim(),
        reporterName: reporterName.trim(),
        reporterPhone: reporterPhone.trim()
      });

      if (res.data?.success) {
        setStatusNotice({
          type: 'success',
          text: res.data.message || 'Issue report bhej diya gaya hai.',
          waLink: buildDirectWhatsAppLink(subject.trim(), description.trim()),
          mailLink: buildDirectMailLink(subject.trim(), description.trim())
        });
        setSubject('');
        setDescription('');
        fetchHelpDeskInfo();
      } else {
        setStatusNotice({
          type: 'error',
          text: res.data?.message || 'Report save karne me samasya aayi. Kripya neeche WhatsApp ya Email button use karein.'
        });
      }
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err.response?.data?.message || 'Server se connection fail hua — aap neeche WhatsApp ya Email button se seedhe message bhej sakte hain.',
        waLink: buildDirectWhatsAppLink(subject.trim(), description.trim()),
        mailLink: buildDirectMailLink(subject.trim(), description.trim())
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleTestBackendAlert = async () => {
    setTestingAlert(true);
    setStatusNotice(null);
    try {
      const res = await api.post('/helpdesk/test-alert');
      setStatusNotice({
        type: res.data?.data?.deliveredViaWhatsApp ? 'success' : 'info',
        text: res.data?.message || 'Test alert complete.'
      });
      fetchHelpDeskInfo();
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err.response?.data?.message || 'Test alert failed.'
      });
    } finally {
      setTestingAlert(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200 gap-2">
        <div>
          <h2 className="text-xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <LifeBuoy className="w-5 h-5 text-blue-600" />
            <span>Help Desk & Technical Support</span>
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Kisi bhi technical problem, WhatsApp issue ya bug report ke liye seedhe WhatsApp ya Email par sampark karein. Backend errors automatically alert hote hain.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleTestBackendAlert}
            disabled={testingAlert}
            className="btn-secondary text-xs inline-flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5 text-emerald-600" />
            <span>{testingAlert ? 'Sending Test...' : 'Send Test Alert to WhatsApp'}</span>
          </button>
          <button
            onClick={fetchHelpDeskInfo}
            className="btn-secondary text-xs inline-flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Contact Support Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* WhatsApp Card */}
        <div className="admin-card border-l-4 border-l-emerald-500 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-200">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">WhatsApp Technical Support</p>
                <p className="text-lg font-extrabold text-gray-900 font-mono mt-0.5">{support.whatsappDisplay}</p>
                <p className="text-xs text-gray-500 mt-1">
                  Problem screenshot ya error message seedhe WhatsApp par bhejein. Automatic backend alerts bhi isi number par aate hain.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
            <a
              href={buildDirectWhatsAppLink()}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary bg-emerald-600 hover:bg-emerald-700 border-emerald-700 text-xs inline-flex items-center gap-1.5 no-underline"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>WhatsApp par Message Karein</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={`tel:${support.whatsappE164}`}
              className="btn-secondary text-xs inline-flex items-center gap-1.5 no-underline"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Call</span>
            </a>
            <button
              type="button"
              onClick={() => handleCopy('phone', support.whatsappNumber)}
              className="btn-secondary text-xs inline-flex items-center gap-1"
            >
              {copiedField === 'phone' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedField === 'phone' ? 'Copied!' : 'Copy Number'}</span>
            </button>
          </div>
        </div>

        {/* Email Card */}
        <div className="admin-card border-l-4 border-l-blue-600 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-blue-50 text-blue-700 rounded-lg border border-blue-200">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">Email Technical Support</p>
                <p className="text-lg font-extrabold text-gray-900 font-mono mt-0.5 break-all">{support.email}</p>
                <p className="text-xs text-gray-500 mt-1">
                  Detailed bug reports, data requests ya screenshots email karne ke liye seedhe mail bhejein.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
            <a
              href={buildDirectMailLink()}
              className="btn-primary text-xs inline-flex items-center gap-1.5 no-underline"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email Bhejein</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={() => handleCopy('email', support.email)}
              className="btn-secondary text-xs inline-flex items-center gap-1"
            >
              {copiedField === 'email' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedField === 'email' ? 'Copied!' : 'Copy Email'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Status Notice */}
      {statusNotice && (
        <div
          className={`p-3 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            statusNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : statusNotice.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {statusNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span>{statusNotice.text}</span>
          </div>
          {(statusNotice.waLink || statusNotice.mailLink) && (
            <div className="flex items-center gap-2 shrink-0">
              {statusNotice.waLink && (
                <a
                  href={statusNotice.waLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 bg-emerald-600 text-white rounded text-[11px] font-bold no-underline hover:bg-emerald-700"
                >
                  Open in WhatsApp
                </a>
              )}
              {statusNotice.mailLink && (
                <a
                  href={statusNotice.mailLink}
                  className="px-2.5 py-1 bg-blue-600 text-white rounded text-[11px] font-bold no-underline hover:bg-blue-700"
                >
                  Open in Email
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Split: Report Form & Recent Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Issue Report Form */}
        <div className="admin-card space-y-4">
          <div className="border-b border-gray-200 pb-2">
            <h3 className="font-bold text-gray-900 text-sm">Problem Report Bhejein</h3>
            <p className="text-[11px] text-gray-500">
              Form submit karne par backend turant {support.whatsappDisplay} par problem alert bhejega.
            </p>
          </div>

          <form onSubmit={handleReportSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Module / Section *</label>
                <select
                  value={moduleName}
                  onChange={(e) => setModuleName(e.target.value)}
                  className="admin-input"
                >
                  <option value="WhatsApp Assistant">WhatsApp Assistant</option>
                  <option value="Broadcast Campaigns">Broadcast Campaigns</option>
                  <option value="OPD / IPD / EPD">OPD / IPD / EPD</option>
                  <option value="Patients & Appointments">Patients & Appointments</option>
                  <option value="Follow-ups">Follow-ups</option>
                  <option value="Billing & Expenses">Billing & Expenses</option>
                  <option value="Imports / Google Sheets">Imports / Google Sheets</option>
                  <option value="Other System Issue">Other System Issue</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="admin-input"
                >
                  <option value="normal">Normal</option>
                  <option value="high">High / Urgent</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Aapka Naam (Optional)</label>
                <input
                  type="text"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  className="admin-input"
                  placeholder="e.g. Reception / Dr. Name"
                />
              </div>
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Contact Mobile (Optional)</label>
                <input
                  type="text"
                  value={reporterPhone}
                  onChange={(e) => setReporterPhone(e.target.value)}
                  className="admin-input"
                  placeholder="e.g. +91 98..."
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-gray-700 block mb-1">Problem Title / Subject *</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="admin-input"
                placeholder="e.g. WhatsApp reply nahi ja raha / Page load error"
              />
            </div>

            <div>
              <label className="font-semibold text-gray-700 block mb-1">Problem Details *</label>
              <textarea
                rows="4"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="admin-input"
                placeholder="Kis jagah aur kya problem aa rahi hai, detail me likhein..."
              />
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100">
              <div className="flex items-center gap-2">
                <a
                  href={buildDirectWhatsAppLink(subject.trim(), description.trim())}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-700 font-semibold hover:underline"
                >
                  WhatsApp App se bhejein →
                </a>
                <span className="text-gray-300">|</span>
                <a
                  href={buildDirectMailLink(subject.trim(), description.trim())}
                  className="text-blue-700 font-semibold hover:underline"
                >
                  Email se bhejein →
                </a>
              </div>
              <button type="submit" disabled={submitting} className="btn-primary inline-flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? 'Submitting...' : 'Submit Problem Report'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Automatic System Alerts History */}
        <div className="admin-card space-y-3">
          <div className="border-b border-gray-200 pb-2 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-gray-900 text-sm">Automatic Problem Alerts Log</h3>
              <p className="text-[11px] text-gray-500">
                Server errors aur manual alerts automatically {support.whatsappDisplay} par bheje jaate hain.
              </p>
            </div>
            <span className="text-[11px] font-mono bg-gray-100 text-gray-700 px-2 py-0.5 rounded font-semibold">
              {recentAlerts.length} Alerts
            </span>
          </div>

          {recentAlerts.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-500 space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="font-semibold text-gray-800">Abhi koi backend error alert nahi aaya hai</p>
              <p className="text-[11px] text-gray-500 max-w-xs mx-auto">
                Jab bhi backend me koi problem hogi, exact jagah aur error message {support.whatsappDisplay} par automatic WhatsApp hoga.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {recentAlerts.map((a) => (
                <div key={a.id} className="p-2.5 border border-gray-200 rounded-md bg-gray-50/70 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-gray-900">
                      {a.module} <span className="text-gray-500 font-normal">({a.location})</span>
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        a.deliveryStatus === 'sent'
                          ? 'bg-emerald-100 text-emerald-800'
                          : a.deliveryStatus === 'queued'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-gray-200 text-gray-700'
                      }`}
                    >
                      {a.deliveryStatus === 'sent'
                        ? 'WA SENT'
                        : a.deliveryStatus === 'queued'
                        ? 'WA QUEUED'
                        : a.deliveryStatus}
                    </span>
                  </div>
                  <p className="text-gray-700">{a.message}</p>
                  <p className="text-[10px] text-gray-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {a.timeIST || a.timestamp}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
