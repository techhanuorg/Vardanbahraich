import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Send, Search, User, Bot, RefreshCw, MessageSquare, ShieldAlert } from 'lucide-react';
import api from '../services/api';

export default function MessagesPage() {
  const { authHeader } = useAuth();
  const [patients, setPatients] = useState([]);
  const [activePatient, setActivePatient] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [inputMsg, setInputMsg] = useState('');
  const [searchConv, setSearchConv] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPatients(true);
    const interval = setInterval(() => {
      fetchPatients(false);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const fetchPatients = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const res = await api.get('/patients');
      if (res.data?.success) {
        const list = res.data.data || [];
        setPatients(list);
        if (list.length > 0 && !activePatient) {
          setActivePatient(list[0]);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch patients for messages:', err.message);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const text = inputMsg.trim();
    if (!text || !activePatient) return;

    const userMsg = {
      id: Date.now(),
      sender: 'Patient',
      text: text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setChatMessages(prev => [...prev, userMsg]);
    setInputMsg('');

    try {
      const res = await api.post('/whatsapp/test-chat', {
        phone: activePatient.phone,
        text: text
      });

      if (res.data?.success && res.data.replyText) {
        const botReplyMsg = {
          id: Date.now() + 1,
          sender: 'Bot',
          text: res.data.replyText,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        setChatMessages(prev => [...prev, botReplyMsg]);
      }
    } catch (e) {
      console.warn('[Chat Error]', e.message);
    }
  };

  const filteredConvs = patients.filter(c => 
    (c.name && c.name.toLowerCase().includes(searchConv.toLowerCase())) || 
    (c.phone && c.phone.includes(searchConv))
  );

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex justify-between items-center pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Messages & WhatsApp Conversations</h2>
          <p className="text-xs text-slate-500">Live patient messaging inbox and AI assistant dialogue tester.</p>
        </div>

        <button onClick={() => fetchPatients(true)} className="btn-secondary text-xs flex items-center space-x-1">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Inbox Layout */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Left Conversations List Panel */}
        <div className="wp-card space-y-3 p-3">
          <div className="relative">
            <input 
              type="text" 
              placeholder="Search patients..." 
              value={searchConv}
              onChange={(e) => setSearchConv(e.target.value)}
              className="wp-input pl-8 text-xs"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <div className="space-y-1 max-h-[500px] overflow-y-auto">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-400">Loading live patients...</div>
            ) : filteredConvs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 space-y-1">
                <MessageSquare className="w-6 h-6 text-slate-300 mx-auto" />
                <p className="font-semibold text-slate-700">No Patient Messages Yet</p>
                <p className="text-[11px] text-slate-500">Patients messaging on WhatsApp will appear here live.</p>
              </div>
            ) : (
              filteredConvs.map(c => (
                <div
                  key={c.id}
                  onClick={() => { setActivePatient(c); setChatMessages([]); }}
                  className={`p-2.5 border rounded-md cursor-pointer text-xs transition-colors ${
                    activePatient?.id === c.id 
                      ? 'bg-[#2563eb] text-white border-[#1d4ed8]' 
                      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="flex justify-between font-bold">
                    <span>{c.name || 'Patient'}</span>
                    <span className={`text-[10px] ${activePatient?.id === c.id ? 'text-blue-100' : 'text-slate-400'}`}>
                      {c.source ? c.source.toUpperCase() : 'WHATSAPP'}
                    </span>
                  </div>
                  <p className={`text-[11px] truncate mt-0.5 ${activePatient?.id === c.id ? 'text-blue-100' : 'text-slate-500'}`}>
                    📱 {c.phone}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Active Chat Panel */}
        <div className="md:col-span-2 wp-card flex flex-col h-[550px] p-0 overflow-hidden">
          {activePatient ? (
            <>
              {/* Chat Header */}
              <div className="p-3 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs">
                    {activePatient.name ? activePatient.name[0] : 'P'}
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800 text-xs">{activePatient.name}</h3>
                    <p className="text-[10px] text-slate-500 font-mono">📱 {activePatient.phone}</p>
                  </div>
                </div>

                <span className="badge badge-success text-[10px]">AI Assistant Active</span>
              </div>

              {/* Chat Messages Log */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#f8fafc]">
                {chatMessages.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-xs space-y-1">
                    <Bot className="w-8 h-8 text-blue-500 mx-auto" />
                    <p className="font-semibold text-slate-700">Live Interactive WhatsApp Simulator</p>
                    <p className="text-slate-500 text-[11px]">
                      Type any query below (e.g. "hi", "1", "timing kya hai") to test real-time AI responses.
                    </p>
                  </div>
                ) : (
                  chatMessages.map(m => (
                    <div
                      key={m.id}
                      className={`flex flex-col ${m.sender === 'Patient' ? 'items-end' : 'items-start'}`}
                    >
                      <div className={`p-3 rounded-lg max-w-[80%] text-xs whitespace-pre-line ${
                        m.sender === 'Patient'
                          ? 'bg-blue-600 text-white rounded-br-none'
                          : 'bg-white border border-slate-200 text-slate-800 rounded-bl-none shadow-2xs'
                      }`}>
                        <p className="font-semibold text-[10px] opacity-80 mb-1">
                          {m.sender === 'Patient' ? '👤 Patient' : '🤖 Vardan AI Bot'}
                        </p>
                        <p>{m.text}</p>
                      </div>
                      <span className="text-[9px] text-slate-400 mt-1 px-1">{m.time}</span>
                    </div>
                  ))
                )}
              </div>

              {/* Chat Input Form */}
              <form onSubmit={handleSendMessage} className="p-3 border-t border-slate-200 bg-white flex space-x-2">
                <input
                  type="text"
                  placeholder={`Send WhatsApp message to ${activePatient.name}...`}
                  value={inputMsg}
                  onChange={(e) => setInputMsg(e.target.value)}
                  className="wp-input text-xs flex-1"
                />
                <button type="submit" className="wp-button-primary text-xs px-4">
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-slate-400 text-xs">
              <MessageSquare className="w-8 h-8 text-slate-300 mb-2" />
              <span>Select a patient from the list to view chat conversation.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
