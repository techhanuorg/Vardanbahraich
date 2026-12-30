import React, { useState, useEffect } from 'react';
import { Send, Search, User, Bot, RefreshCw, MessageSquare, ShieldAlert, CheckCircle2, Volume2, Phone } from 'lucide-react';
import api from '../services/api';

export default function MessagesPage() {
  const [patients, setPatients] = useState([]);
  const [handoffs, setHandoffs] = useState([]);
  const [activePatient, setActivePatient] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [inputMsg, setInputMsg] = useState('');
  const [sendMode, setSendMode] = useState('real'); // 'real' | 'simulator'
  const [includeVoiceNote, setIncludeVoiceNote] = useState(false);
  const [searchConv, setSearchConv] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const fetchPatientsAndHandoffs = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const [patRes, hoRes] = await Promise.all([
        api.get('/patients?limit=150'),
        api.get('/handoff/queue?status=all').catch(() => ({ data: { data: [] } }))
      ]);

      if (patRes.data?.success) {
        const rawData = patRes.data.data;
        const list = Array.isArray(rawData)
          ? rawData
          : Array.isArray(rawData?.patients)
          ? rawData.patients
          : [];
        setPatients(list);
        if (list.length > 0 && !activePatient) {
          setActivePatient(list[0]);
        }
      }

      if (hoRes.data?.success && Array.isArray(hoRes.data.data)) {
        setHandoffs(hoRes.data.data.filter((h) => h.status !== 'resolved'));
      }
    } catch (err) {
      console.warn('Failed to fetch patients/handoffs:', err.message);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const fetchConversationHistory = async (phone) => {
    if (!phone) return;
    try {
      const res = await api.get(`/whatsapp/messages?phone=${encodeURIComponent(phone)}&limit=100`);
      if (res.data?.success && Array.isArray(res.data.data)) {
        const mapped = res.data.data.map((m) => ({
          id: m.id,
          sender: m.direction === 'inbound' ? 'Patient' : 'Bot',
          text: m.message_text || m.content || '',
          status: m.status,
          time: m.timestamp ? new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''
        }));
        setChatMessages(mapped);
      }
    } catch (e) {
      console.warn('Failed to load WhatsApp message history:', e.message);
    }
  };

  useEffect(() => {
    fetchPatientsAndHandoffs(true);
    const interval = setInterval(() => fetchPatientsAndHandoffs(false), 8000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (activePatient?.phone) {
      fetchConversationHistory(activePatient.phone);
      const t = setInterval(() => fetchConversationHistory(activePatient.phone), 4000);
      return () => clearInterval(t);
    }
    return undefined;
  }, [activePatient?.phone]);

  const activeHandoffForPatient = activePatient
    ? handoffs.find((h) => {
        const p1 = String(h.phone || '').replace(/[^\d]/g, '').slice(-10);
        const p2 = String(activePatient.phone || '').replace(/[^\d]/g, '').slice(-10);
        return (p1 && p2 && p1 === p2) || (h.patient_id && h.patient_id === activePatient.id);
      })
    : null;

  const handleResolveHandoff = async (handoffId, phone) => {
    try {
      await api.post(`/handoff/${handoffId}/resolve`, { phone });
      fetchPatientsAndHandoffs(false);
    } catch (e) {
      alert('Failed to resolve human handoff');
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const text = inputMsg.trim();
    if (!text || !activePatient) return;

    setSending(true);
    setInputMsg('');
    try {
      if (sendMode === 'simulator') {
        await api.post('/whatsapp/test-chat', {
          phone: activePatient.phone,
          text
        });
      } else {
        const res = await api.post('/whatsapp/send', {
          phone: activePatient.phone,
          patientId: activePatient.id,
          text,
          withVoiceNote: includeVoiceNote
        });
        if (res.data?.queued) {
          alert('WhatsApp abhi connected nahi hai — message queue me save ho gaya hai aur WhatsApp connect hote hi chala jayega.');
        } else if (res.data?.data?.status === 'opted_out') {
          alert('Ye patient STOP likhkar opt-out ho chuke hain.');
        }
      }
      await fetchConversationHistory(activePatient.phone);
    } catch (e) {
      console.warn('[Chat Error]', e.message);
    } finally {
      setSending(false);
    }
  };

  const handleSendVoiceOnly = async () => {
    const text = inputMsg.trim();
    if (!text || !activePatient) return;
    setSending(true);
    try {
      const res = await api.post('/whatsapp/send-voice', {
        phone: activePatient.phone,
        patientId: activePatient.id,
        text
      });
      if (res.data?.success) {
        setInputMsg('');
        await fetchConversationHistory(activePatient.phone);
      } else {
        alert(res.data?.message || 'Hindi voice note send nahi ho paya');
      }
    } catch (e) {
      alert(e.response?.data?.message || 'Voice note error');
    } finally {
      setSending(false);
    }
  };

  const filteredConvs = patients.filter(
    (c) =>
      (c.name && c.name.toLowerCase().includes(searchConv.toLowerCase())) ||
      (c.phone && c.phone.includes(searchConv))
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Patient Inbox</h2>
          <p className="text-xs text-slate-600 mt-1">WhatsApp messages, receptionist handoffs, and Hindi voice summaries.</p>
        </div>

        <button onClick={() => { fetchPatientsAndHandoffs(true); if (activePatient) fetchConversationHistory(activePatient.phone); }} className="btn-secondary text-xs flex items-center space-x-1 self-start sm:self-auto">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Inbox</span>
        </button>
      </div>

      {/* Pending Human Handoff Banner */}
      {handoffs.length > 0 && (
        <div className="admin-card bg-amber-50 border-amber-200 text-xs space-y-2">
          <div className="flex items-center gap-2 text-amber-900 font-bold">
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            <span>{handoffs.length} Active Receptionist / Emergency Handoff Request(s)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {handoffs.map((h) => (
              <div key={h.id} className="bg-white border border-amber-300 rounded px-2.5 py-1.5 flex items-center gap-2">
                <span className="font-semibold text-gray-800">{h.patient_name || h.phone}</span>
                <span className="text-gray-500">({h.reason})</span>
                <button
                  onClick={() => handleResolveHandoff(h.id, h.phone)}
                  className="text-emerald-700 font-bold hover:underline ml-1"
                >
                  Resolve & Resume Bot
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inbox Layout */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Left Conversations List Panel */}
        <div className="wp-card space-y-3 p-3">
          <div className="relative">
            <input
              type="text"
              placeholder="Search patients by name or phone..."
              value={searchConv}
              onChange={(e) => setSearchConv(e.target.value)}
              className="wp-input pl-8 text-xs"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <div className="space-y-1 max-h-[500px] overflow-y-auto">
            {loading ? (
              <div className="p-4 text-left text-xs text-slate-600">Loading patients...</div>
            ) : filteredConvs.length === 0 ? (
              <div className="p-4 text-left text-xs text-slate-600 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="font-semibold text-slate-700">No matching patients</span>
              </div>
            ) : (
              filteredConvs.map((c) => {
                const isHandoff = handoffs.some((h) => String(h.phone || '').slice(-10) === String(c.phone || '').slice(-10));
                return (
                  <div
                    key={c.id}
                    onClick={() => setActivePatient(c)}
                    className={`p-3 border rounded-lg cursor-pointer text-xs transition-colors ${
                      activePatient?.id === c.id
                        ? 'bg-[#0f4c81] text-white border-[#0f4c81]'
                        : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  >
                    <div className="flex justify-between items-center font-bold">
                      <span className="truncate">{c.name || 'Patient'}</span>
                      <span className={`text-[10px] ${activePatient?.id === c.id ? 'text-blue-100' : isHandoff ? 'text-amber-700 font-bold' : 'text-slate-500'}`}>
                        {isHandoff ? 'HANDOFF' : c.consent_status === 'opted_out' ? 'STOP' : (c.source || 'WA').toUpperCase()}
                      </span>
                    </div>
                    <p className={`text-xs truncate mt-1 flex items-center gap-1 ${activePatient?.id === c.id ? 'text-blue-100' : 'text-slate-600'}`}>
                      <Phone className="w-3 h-3 shrink-0" />
                      <span>{c.phone}</span>
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Active Chat Panel */}
        <div className="md:col-span-2 wp-card flex flex-col h-[560px] p-0 overflow-hidden">
          {activePatient ? (
            <>
              {/* Chat Header */}
              <div className="p-3 border-b border-slate-200 bg-slate-50 flex flex-wrap justify-between items-center gap-2">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 text-[#0f4c81] font-bold flex items-center justify-center text-xs border border-slate-200">
                    {activePatient.name ? activePatient.name[0] : 'P'}
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-xs">{activePatient.name}</h3>
                    <p className="text-xs text-slate-600 font-mono flex items-center gap-1">
                      <Phone className="w-3 h-3 shrink-0" />
                      <span>{activePatient.phone}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {activeHandoffForPatient ? (
                    <button
                      onClick={() => handleResolveHandoff(activeHandoffForPatient.id, activePatient.phone)}
                      className="text-[11px] bg-amber-100 text-amber-900 border border-amber-300 px-2 py-1 rounded font-semibold inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Resolve Handoff
                    </button>
                  ) : (
                    <span className="badge badge-success text-[10px]">AI Assistant Active</span>
                  )}
                </div>
              </div>

              {/* Chat Messages Log */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#f8fafc]">
                {chatMessages.length === 0 ? (
                  <div className="py-6 px-2 text-left text-slate-600 text-xs space-y-1.5">
                    <div className="flex items-center gap-2 font-semibold text-slate-800">
                      <Bot className="w-4 h-4 text-[#0f4c81]" />
                      <span>No messages saved for this patient yet</span>
                    </div>
                    <p className="text-slate-600 text-xs">
                      Type below to send a direct WhatsApp message or simulate an AI reply.
                    </p>
                  </div>
                ) : (
                  chatMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col ${m.sender === 'Patient' ? 'items-start' : 'items-end'}`}
                    >
                      <div
                        className={`p-3 rounded-lg max-w-[80%] text-xs whitespace-pre-line ${
                          m.sender === 'Patient'
                            ? 'bg-white border border-slate-200 text-slate-800 rounded-bl-none'
                            : 'bg-[#0f4c81] text-white rounded-br-none'
                        }`}
                      >
                        <p className="font-semibold text-[11px] opacity-85 mb-1 flex items-center gap-1">
                          {m.sender === 'Patient' ? <User className="w-3 h-3" /> : <Bot className="w-3 h-3" />}
                          <span>{m.sender === 'Patient' ? 'Patient' : 'Vardan Hospital'}</span>
                        </p>
                        <p>{m.text}</p>
                      </div>
                      <span className="text-[10px] text-slate-500 mt-1 px-1">{m.time}</span>
                    </div>
                  ))
                )}
              </div>

              {/* Chat Input Form */}
              <div className="p-3 border-t border-slate-200 bg-white space-y-2">
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <label className="flex items-center gap-1 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="radio"
                      name="sendMode"
                      checked={sendMode === 'real'}
                      onChange={() => setSendMode('real')}
                    />
                    <span>Send Live WhatsApp Reply (Staff)</span>
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer font-semibold text-blue-700">
                    <input
                      type="radio"
                      name="sendMode"
                      checked={sendMode === 'simulator'}
                      onChange={() => setSendMode('simulator')}
                    />
                    <span>Test AI Bot (Simulate Patient Msg)</span>
                  </label>
                  {sendMode === 'real' && (
                    <label className="flex items-center gap-1 cursor-pointer font-semibold text-emerald-700 ml-auto">
                      <input
                        type="checkbox"
                        checked={includeVoiceNote}
                        onChange={(e) => setIncludeVoiceNote(e.target.checked)}
                      />
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Also send Hindi Voice Note</span>
                    </label>
                  )}
                </div>
                <form onSubmit={handleSendMessage} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    placeholder={
                      sendMode === 'simulator'
                        ? 'Simulate patient message (e.g. "hi", "Dr Naseeb timing")...'
                        : `Type real WhatsApp message or Hindi audio summary for ${activePatient.name}...`
                    }
                    value={inputMsg}
                    onChange={(e) => setInputMsg(e.target.value)}
                    className="wp-input text-xs flex-1 min-w-[180px]"
                  />
                  {sendMode === 'real' && (
                    <button
                      type="button"
                      disabled={sending || !inputMsg.trim()}
                      onClick={handleSendVoiceOnly}
                      className="btn-secondary text-xs px-3 disabled:opacity-50"
                      title="Convert text to Hindi audio summary and send as WhatsApp voice note"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Voice Note</span>
                    </button>
                  )}
                  <button type="submit" disabled={sending} className="wp-button-primary text-xs px-4">
                    <Send className="w-3.5 h-3.5" />
                    <span>{sending ? 'Sending...' : 'Send'}</span>
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-slate-400 text-xs">
              <MessageSquare className="w-8 h-8 text-slate-300 mb-2" />
              <span>Select a patient from the list to view WhatsApp chat history.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
