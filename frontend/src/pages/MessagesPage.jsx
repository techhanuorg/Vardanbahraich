import React, { useState } from 'react';
import { Send, Search } from 'lucide-react';
import api from '../services/api';

export default function MessagesPage() {
  const [conversations, setConversations] = useState([
    { id: 1, name: 'Ramesh Kumar', phone: '919876543210', status: 'AI Active', lastMsg: 'Kal 10:30 AM available hai. Book kar doon?', time: '10:14 AM' },
    { id: 2, name: 'Sunita Devi', phone: '919823456789', status: 'Take Over', lastMsg: 'Dr. Neha is available at 11:00 AM', time: 'Yesterday' },
    { id: 3, name: 'Rahul Kumar', phone: '919811122233', status: 'AI Active', lastMsg: 'Reminded for follow-up tomorrow', time: 'Sep 21' }
  ]);

  const [activeConv, setActiveConv] = useState(conversations[0]);
  const [chatMessages, setChatMessages] = useState([
    { id: 1, sender: 'Patient', text: 'Namaste', time: '10:10 AM' },
    { id: 2, sender: 'Bot', text: 'Namaste ji 🙏 Vardan Hospital, Bahraich WhatsApp Assistant mein aapka swagat hai.\n\n1. Appointment Book Karein\n2. Doctor Timings\n3. Address', time: '10:11 AM' }
  ]);

  const [inputMsg, setInputMsg] = useState('');
  const [searchConv, setSearchConv] = useState('');

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const text = inputMsg.trim();
    if (!text) return;

    const patientMsg = {
      id: Date.now(),
      sender: 'Patient',
      text: text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setChatMessages(prev => [...prev, patientMsg]);
    setInputMsg('');

    try {
      const res = await api.post('/whatsapp/test-chat', {
        phone: activeConv.phone,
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

  const toggleTakeover = () => {
    const newStatus = activeConv.status === 'AI Active' ? 'Take Over' : 'AI Active';
    setActiveConv({ ...activeConv, status: newStatus });
    setConversations(conversations.map(c => c.id === activeConv.id ? { ...c, status: newStatus } : c));
  };

  const filteredConvs = conversations.filter(c => c.name.toLowerCase().includes(searchConv.toLowerCase()) || c.phone.includes(searchConv));

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="pb-2 border-b border-slate-200">
        <h2 className="text-xl font-bold text-slate-800">Messages</h2>
        <p className="text-xs text-slate-500">Patient messaging inbox and automated assistant takeover.</p>
      </div>

      {/* Inbox Layout */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Left Conversations List Panel */}
        <div className="wp-card space-y-3 p-3">
          <div className="relative">
            <input 
              type="text" 
              placeholder="Search conversations..." 
              value={searchConv}
              onChange={(e) => setSearchConv(e.target.value)}
              className="wp-input pl-8"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <div className="space-y-1">
            {filteredConvs.map(c => (
              <div
                key={c.id}
                onClick={() => setActiveConv(c)}
                className={`p-2.5 border rounded-md cursor-pointer text-xs transition-colors ${
                  activeConv.id === c.id 
                    ? 'bg-[#2563eb] text-white border-[#1d4ed8]' 
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                <div className="flex justify-between font-bold">
                  <span>{c.name}</span>
                  <span className={`text-[10px] ${activeConv.id === c.id ? 'text-blue-100' : 'text-slate-400'}`}>{c.time}</span>
                </div>
                <p className={`text-[11px] truncate mt-0.5 ${activeConv.id === c.id ? 'text-blue-50' : 'text-slate-500'}`}>{c.lastMsg}</p>
                <div className="mt-1 flex items-center justify-between">
                  <span className={`text-[10px] font-semibold px-1.5 py-0.2 rounded ${
                    c.status === 'AI Active' 
                      ? (activeConv.id === c.id ? 'bg-emerald-700 text-white' : 'wp-badge-success') 
                      : (activeConv.id === c.id ? 'bg-amber-600 text-white' : 'wp-badge-warning')
                  }`}>
                    {c.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Conversation Chat Panel (2 Cols) */}
        <div className="md:col-span-2 wp-card flex flex-col h-[520px] p-0 overflow-hidden">
          {/* Conversation Header */}
          <div className="p-3 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">{activeConv.name}</h3>
              <p className="text-[11px] font-mono text-slate-500">{activeConv.phone}</p>
            </div>

            <div className="flex items-center space-x-2">
              <span className={activeConv.status === 'AI Active' ? 'wp-badge-success' : 'wp-badge-warning'}>
                {activeConv.status}
              </span>

              <button 
                onClick={toggleTakeover}
                className={activeConv.status === 'AI Active' ? 'wp-button-secondary' : 'wp-button-primary'}
              >
                {activeConv.status === 'AI Active' ? 'Take Over' : 'AI Active'}
              </button>
            </div>
          </div>

          {/* Conversation Bubbles */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#f8fafc]">
            {chatMessages.map(m => (
              <div 
                key={m.id} 
                className={`flex flex-col ${m.sender === 'Patient' ? 'items-start' : 'items-end'}`}
              >
                <span className="text-[10px] text-slate-400 font-semibold mb-0.5">{m.sender}</span>
                <div className={`p-3 max-w-md text-xs border rounded-md shadow-2xs ${
                  m.sender === 'Patient' 
                    ? 'bg-white border-slate-200 text-slate-800' 
                    : m.sender === 'Bot' 
                    ? 'bg-sky-50 border-sky-200 text-sky-900' 
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}>
                  <p>{m.text}</p>
                  <span className="text-[10px] text-slate-400 block text-right font-mono mt-1">{m.time}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Bottom Send Input */}
          <form onSubmit={handleSendMessage} className="p-2.5 border-t border-slate-200 bg-white flex space-x-2">
            <input 
              type="text" 
              placeholder="Type a message..." 
              value={inputMsg}
              onChange={(e) => setInputMsg(e.target.value)}
              className="wp-input flex-1"
            />
            <button type="submit" className="wp-button-primary">
              <Send className="w-3.5 h-3.5" /> Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
