import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import { QrCode, Phone, RefreshCw, CheckCircle2, AlertCircle, Copy, LogOut, Smartphone, ShieldCheck } from 'lucide-react';

export default function WhatsAppConnectModal({ isOpen, onClose }) {
  const [connectMethod, setConnectMethod] = useState('qr'); // 'qr' | 'pairing'
  const [session, setSession] = useState({
    status: 'DISCONNECTED',
    connectedPhone: null,
    sessionName: 'Vardan Hospital WhatsApp Official',
    deviceModel: 'WhatsApp Service',
    batteryLevel: null,
    isCharging: true,
    connectedAt: null
  });

  const [loading, setLoading] = useState(false);
  const [qrLoading, setQrLoading] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [phoneInput, setPhoneInput] = useState('+91 ');
  const [pairingCode, setPairingCode] = useState(null);
  const [pairingTimer, setPairingTimer] = useState(120);
  const [qrCodeData, setQrCodeData] = useState(null);
  const [copied, setCopied] = useState(false);

  // Poll status when open
  useEffect(() => {
    let interval = null;
    if (isOpen) {
      initModal();
      interval = setInterval(checkStatus, 2500);
    } else {
      setQrCodeData(null);
      setPairingCode(null);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isOpen]);

  // Pairing timer countdown
  useEffect(() => {
    let timer = null;
    if (pairingCode && pairingTimer > 0) {
      timer = setInterval(() => {
        setPairingTimer(prev => prev - 1);
      }, 1000);
    } else if (pairingTimer === 0) {
      setPairingCode(null);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [pairingCode, pairingTimer]);

  const initModal = async () => {
    try {
      const res = await api.get('/whatsapp/status');
      if (res.data?.success && res.data.data) {
        const d = res.data.data;
        setSession(d);
        if (d.status === 'CONNECTED') {
          return;
        }
        if (d.qrCodeData) {
          setQrCodeData(d.qrCodeData);
        } else {
          handleGenerateQR(false);
        }
      } else {
        handleGenerateQR(false);
      }
    } catch (e) {
      handleGenerateQR(false);
    }
  };

  const checkStatus = async () => {
    try {
      const res = await api.get('/whatsapp/status');
      if (res.data?.success && res.data.data) {
        const d = res.data.data;
        setSession(d);
        if (d.status === 'CONNECTED') {
          setQrCodeData(null);
          setPairingCode(null);
        } else if (d.qrCodeData && !qrCodeData) {
          setQrCodeData(d.qrCodeData);
        }
      }
    } catch (e) {
      // ignore background poll errors
    }
  };

  const handleGenerateQR = async (force = false) => {
    setQrLoading(true);
    try {
      const res = await api.post('/whatsapp/qr/generate', { force });
      if (res.data?.success) {
        if (res.data.status === 'CONNECTED') {
          setSession(prev => ({ ...prev, status: 'CONNECTED' }));
          setQrCodeData(null);
        } else if (res.data.qrCodeData) {
          setQrCodeData(res.data.qrCodeData);
          setSession(prev => ({ ...prev, status: 'WAITING_FOR_SCAN' }));
        }
      }
    } catch (e) {
      console.warn('QR fetch warning:', e.message);
    } finally {
      setQrLoading(false);
    }
  };

  const handleGeneratePairingCode = async (e) => {
    e.preventDefault();
    const cleanPhone = phoneInput.replace(/[^\d]/g, '');
    if (!cleanPhone || cleanPhone.length < 10) {
      alert('Kripya valid 10-digit mobile number dalein (country code ke sath e.g. +91 9876543210)');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/whatsapp/pairing/generate', { phone: phoneInput });
      if (res.data?.success && res.data.pairingCode) {
        setPairingCode(res.data.pairingCode);
        setSession(prev => ({ ...prev, status: 'PAIRING', pairingPhone: phoneInput }));
        setPairingTimer(120);
      } else {
        alert(res.data?.message || 'Pairing code generate nahi ho paya. Kripya QR Code method use karein.');
      }
    } catch (e) {
      alert('Pairing code request me error aaya. Kripya QR Code method se scan karein.');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm('Kya aap WhatsApp session ko disconnect / unlink karna chahte hain?')) return;
    setDisconnecting(true);
    setQrCodeData(null);
    setPairingCode(null);
    try {
      const res = await api.post('/whatsapp/disconnect');
      setSession({
        status: 'WAITING_FOR_SCAN',
        connectedPhone: null,
        sessionName: null,
        batteryLevel: null,
        connectedAt: null
      });
      setConnectMethod('qr');
      if (res.data?.success && res.data.qrCodeData) {
        setQrCodeData(res.data.qrCodeData);
      } else {
        await handleGenerateQR(true);
      }
    } catch (e) {
      console.error('Disconnect error:', e);
      await handleGenerateQR(true);
    } finally {
      setDisconnecting(false);
    }
  };

  const handleCopyCode = () => {
    if (pairingCode) {
      navigator.clipboard.writeText(pairingCode.replace('-', ''));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white border border-slate-300 rounded-xl p-6 w-full max-w-lg shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex justify-between items-center border-b border-slate-200 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-blue-600" /> WhatsApp Gateway Connection
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Real-time WhatsApp Web sync via Baileys Cloud Engine</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 font-bold text-sm p-1 rounded">✕</button>
        </div>

        {/* ALREADY CONNECTED VIEW */}
        {session.status === 'CONNECTED' ? (
          <div className="space-y-4">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span className="font-bold text-emerald-800 text-sm">CONNECTED & ACTIVE</span>
                </div>
                {session.batteryLevel && (
                  <span className="text-xs bg-emerald-100 text-emerald-800 font-semibold px-2 py-0.5 rounded font-mono">
                    {session.batteryLevel} Battery
                  </span>
                )}
              </div>

              <div className="text-xs space-y-1.5 text-slate-700 pt-1">
                <p>
                  <span className="font-semibold text-slate-900">Linked Phone:</span>{' '}
                  <span className="font-mono font-bold text-blue-600 text-sm">
                    {session.connectedPhone || 'Official Hospital WhatsApp'}
                  </span>
                </p>
                <p>
                  <span className="font-semibold text-slate-900">Connected Since:</span>{' '}
                  <span className="font-mono text-slate-500">
                    {session.connectedAt ? new Date(session.connectedAt).toLocaleString('en-IN') : 'Live Active'}
                  </span>
                </p>
                <p className="text-[11px] text-emerald-700 font-medium">
                  ✅ Automated appointment reminders, bot replies aur patient alerts live chal rahe hain.
                </p>
              </div>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-slate-200">
              <button 
                onClick={handleDisconnect} 
                disabled={disconnecting} 
                className="wp-button-secondary text-xs flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${disconnecting ? 'animate-spin' : ''}`} /> 
                {disconnecting ? 'Re-pairing...' : 'Re-pair Device'}
              </button>
              <button 
                onClick={handleDisconnect} 
                disabled={disconnecting} 
                className="wp-button-danger text-xs flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" /> 
                {disconnecting ? 'Disconnecting...' : 'Disconnect Session'}
              </button>
            </div>
          </div>
        ) : (
          /* DISCONNECTED / PAIRING VIEW */
          <div className="space-y-4">
            {/* Method Selector Tabs */}
            <div className="flex border border-slate-300 rounded-lg overflow-hidden bg-slate-50 text-xs font-semibold">
              <button
                onClick={() => { setConnectMethod('qr'); if (!qrCodeData) handleGenerateQR(false); }}
                className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 transition-colors ${
                  connectMethod === 'qr' ? 'bg-white text-blue-600 font-bold border-b-2 border-b-blue-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <QrCode className="w-4 h-4" /> Scan QR Code
              </button>
              <button
                onClick={() => setConnectMethod('pairing')}
                className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 transition-colors ${
                  connectMethod === 'pairing' ? 'bg-white text-blue-600 font-bold border-b-2 border-b-blue-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Phone className="w-4 h-4" /> Phone Pairing Code
              </button>
            </div>

            {/* TAB 1: QR CODE METHOD */}
            {connectMethod === 'qr' && (
              <div className="space-y-3.5 text-center">
                <div className="p-3 bg-white border border-slate-200 rounded-lg inline-block mx-auto shadow-sm">
                  {qrCodeData ? (
                    <div className="relative">
                      <img src={qrCodeData} alt="WhatsApp QR Code" className="w-52 h-52 mx-auto rounded" />
                      {qrLoading && (
                        <div className="absolute inset-0 bg-white/70 backdrop-blur-2xs flex items-center justify-center rounded">
                          <RefreshCw className="w-6 h-6 text-blue-600 animate-spin" />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="w-52 h-52 border border-dashed border-slate-300 bg-slate-50 rounded-lg flex flex-col items-center justify-center text-slate-500 text-xs font-medium gap-2.5 p-4">
                      <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                      <p className="font-semibold text-slate-700">Connecting to WhatsApp...</p>
                      <p className="text-[10px] text-slate-400 text-center">Official WhatsApp Web QR Code load ho raha hai (2-3 seconds)</p>
                    </div>
                  )}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-700 text-left space-y-1.5 max-w-sm mx-auto">
                  <p className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-blue-600" /> Mobile WhatsApp se scan karein:
                  </p>
                  <ol className="list-decimal pl-5 space-y-0.5 text-[11px] text-slate-600">
                    <li>Apne mobile par <strong>WhatsApp</strong> open karein</li>
                    <li>Top right par <strong>Settings</strong> ya <strong>3 Dots</strong> tap karein</li>
                    <li><strong>Linked Devices</strong> &rarr; <strong>Link a Device</strong> par click karein</li>
                    <li>Camera ko is QR code par point karke scan karein</li>
                  </ol>
                  <p className="text-[10px] text-emerald-600 font-semibold pt-0.5">
                    ⚡ Scan karte hi status automatically CONNECTED ho jayega!
                  </p>
                </div>

                <div className="flex items-center justify-center gap-2 pt-1 border-t border-slate-200">
                  <button 
                    onClick={() => handleGenerateQR(true)} 
                    disabled={qrLoading || disconnecting} 
                    className="wp-button-secondary text-xs flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${qrLoading ? 'animate-spin' : ''}`} /> 
                    {qrLoading ? 'Refreshing QR...' : 'Refresh QR Code'}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: PHONE PAIRING CODE METHOD */}
            {connectMethod === 'pairing' && (
              <div className="space-y-4">
                <form onSubmit={handleGeneratePairingCode} className="space-y-3 text-xs">
                  <div>
                    <label className="font-bold text-slate-800 block mb-1">WhatsApp Phone Number *</label>
                    <div className="flex space-x-2">
                      <input 
                        type="text" 
                        required 
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="+91 9876543210" 
                        className="admin-input flex-1 font-mono text-sm"
                      />
                      <button type="submit" disabled={loading} className="wp-button-primary whitespace-nowrap">
                        {loading ? 'Generating...' : 'Get 8-Digit Code'}
                      </button>
                    </div>
                    <span className="text-[11px] text-slate-500 mt-1 block">Country code shamil karein (e.g. +91 Bharat ke liye).</span>
                  </div>
                </form>

                {/* PAIRING CODE DISPLAY */}
                {pairingCode && (
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg text-center space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">WhatsApp 8-Digit Pairing Code</span>
                      <span className="text-xs font-mono font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                        Expires in: {pairingTimer}s
                      </span>
                    </div>

                    <div className="flex items-center justify-center gap-2">
                      <div className="text-2xl font-black font-mono tracking-widest text-blue-600 bg-white py-2 px-5 border border-blue-300 rounded-md shadow-xs">
                        {pairingCode}
                      </div>
                      <button 
                        onClick={handleCopyCode} 
                        className="p-2.5 bg-white border border-blue-300 hover:bg-blue-50 text-blue-600 rounded-md transition-colors"
                        title="Copy Code"
                      >
                        {copied ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <Copy className="w-5 h-5" />}
                      </button>
                    </div>

                    <div className="text-left text-xs space-y-1 text-slate-600 bg-white p-3 border border-slate-200 rounded-md">
                      <p className="font-bold text-slate-800">Mobile Phone par karne ke steps:</p>
                      <ol className="list-decimal pl-5 text-[11px] text-slate-600 space-y-0.5">
                        <li>Phone WhatsApp me <strong>Linked Devices</strong> &rarr; <strong>Link a Device</strong> kholein</li>
                        <li>Niche <strong>Link with phone number instead</strong> par tap karein</li>
                        <li>Screen par dikhaya gaya 8-digit code dalein: <strong className="text-blue-600 font-mono">{pairingCode}</strong></li>
                      </ol>
                      <p className="text-[10px] text-emerald-600 font-semibold pt-1">
                        ⚡ Code enter karte hi ye session automatically Linked & Active ho jayega!
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
