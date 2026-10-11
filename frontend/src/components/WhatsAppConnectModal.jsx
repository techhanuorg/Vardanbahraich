import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { 
  QrCode, Phone, RefreshCw, CheckCircle2, AlertCircle, 
  Copy, LogOut, Smartphone, ShieldCheck, Wifi, WifiOff, Loader2
} from 'lucide-react';

export default function WhatsAppConnectModal({ isOpen, onClose }) {
  const [connectMethod, setConnectMethod] = useState('qr'); // 'qr' | 'pairing'
  const [session, setSession] = useState({
    status: 'DISCONNECTED',
    connectedPhone: null,
    sessionName: null,
    deviceModel: null,
    batteryLevel: null,
    isCharging: false,
    connectedAt: null
  });

  const [loading, setLoading] = useState(false);
  const [qrLoading, setQrLoading] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [pairingCode, setPairingCode] = useState(null);
  const [pairingTimer, setPairingTimer] = useState(120);
  const [qrCodeData, setQrCodeData] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Fetch status from backend
  const fetchStatus = async () => {
    try {
      const res = await api.get('/whatsapp/status');
      if (res.data?.success && res.data.data) {
        const data = res.data.data;
        setSession({
          status: data.status,
          connectedPhone: data.connectedPhone,
          sessionName: data.sessionName,
          deviceModel: data.deviceModel,
          batteryLevel: data.batteryLevel,
          isCharging: data.isCharging,
          connectedAt: data.connectedAt
        });

        // If backend provides fresh QR code, update state
        if (data.qrCodeData && data.status !== 'CONNECTED') {
          setQrCodeData(data.qrCodeData);
        }

        // If connected, clear pairing code
        if (data.status === 'CONNECTED') {
          setPairingCode(null);
          setQrCodeData(null);
        }
      }
    } catch (e) {
      console.warn('[WhatsApp Status Poll Error]:', e.message);
    }
  };

  // Fetch / Refresh QR code
  const handleFetchQR = async (forceRefresh = false) => {
    setQrLoading(true);
    setErrorMsg('');
    try {
      const res = await api.post('/whatsapp/qr/generate', { refresh: forceRefresh });
      if (res.data?.success) {
        if (res.data.status === 'CONNECTED') {
          setSession(prev => ({ ...prev, status: 'CONNECTED', connectedPhone: res.data.connectedPhone }));
        } else if (res.data.qrCodeData) {
          setQrCodeData(res.data.qrCodeData);
          setSession(prev => ({ ...prev, status: 'WAITING_FOR_SCAN' }));
        }
      }
    } catch (e) {
      setErrorMsg('Failed to load WhatsApp QR code. Please check your internet connection and retry.');
    } finally {
      setQrLoading(false);
    }
  };

  // Poll status while modal is open
  useEffect(() => {
    if (!isOpen) return;

    fetchStatus();
    handleFetchQR(false);

    // Auto-polling every 2.5 seconds to detect live scan or pairing completion
    const interval = setInterval(() => {
      fetchStatus();
    }, 2500);

    return () => clearInterval(interval);
  }, [isOpen]);

  // Pairing Code Countdown Timer
  useEffect(() => {
    if (!pairingCode || pairingTimer <= 0) return;
    const t = setInterval(() => {
      setPairingTimer(time => Math.max(0, time - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [pairingCode, pairingTimer]);

  const handleGeneratePairingCode = async (e) => {
    e.preventDefault();
    if (!phoneInput.trim()) {
      setErrorMsg('Please enter your WhatsApp mobile number.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.post('/whatsapp/pairing/generate', { phone: phoneInput });
      if (res.data?.success && res.data.pairingCode) {
        setPairingCode(res.data.pairingCode);
        setPairingTimer(120);
        setSession(prev => ({ ...prev, status: 'PAIRING', pairingPhone: res.data.phoneNumber }));
      } else {
        setErrorMsg(res.data?.message || 'Could not generate pairing code. Please verify phone number format.');
      }
    } catch (e) {
      setErrorMsg(e.response?.data?.message || 'Failed to request pairing code from WhatsApp. Make sure your number includes country code (+91).');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm('Are you sure you want to disconnect this WhatsApp session? This will unlink the current phone.')) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.post('/whatsapp/disconnect');
      setSession({
        status: 'DISCONNECTED',
        connectedPhone: null,
        sessionName: null,
        deviceModel: null,
        batteryLevel: null,
        isCharging: false,
        connectedAt: null
      });
      setPairingCode(null);

      // If disconnect endpoint returned fresh QR, load it immediately
      if (res.data?.qrCodeData) {
        setQrCodeData(res.data.qrCodeData);
      } else {
        handleFetchQR(true);
      }
    } catch (e) {
      setErrorMsg('Error disconnecting session: ' + (e.response?.data?.message || e.message));
    } finally {
      setLoading(false);
    }
  };

  const isConnected = session.status === 'CONNECTED' && Boolean(session.connectedPhone);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white border border-slate-300 rounded-lg p-6 w-full max-w-lg shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex justify-between items-center border-b border-slate-200 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-blue-600" /> WhatsApp Gateway Connection
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Link Vardan Hospital's official WhatsApp account via QR Code or 8-Digit Pairing Code.
            </p>
          </div>
          <button 
            onClick={onClose} 
            className="text-slate-400 hover:text-slate-700 font-bold text-lg leading-none p-1"
          >
            ✕
          </button>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-md text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="flex-1">{errorMsg}</span>
            <button onClick={() => setErrorMsg('')} className="font-bold text-rose-500">&times;</button>
          </div>
        )}

        {/* VIEW 1: ALREADY CONNECTED VIEW */}
        {isConnected ? (
          <div className="space-y-4">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span className="font-bold text-emerald-800 text-sm">CONNECTED & ACTIVE</span>
                </div>
                <span className="text-xs bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded font-mono">
                  {session.batteryLevel || '98%'} Battery
                </span>
              </div>

              <div className="text-xs space-y-1.5 text-slate-700 pt-1">
                <p>
                  <span className="font-semibold text-slate-900">Linked WhatsApp Number:</span>{' '}
                  <span className="font-mono font-bold text-blue-700 text-sm">{session.connectedPhone}</span>
                </p>
                <p>
                  <span className="font-semibold text-slate-900">Hospital Profile:</span>{' '}
                  <span>{session.sessionName || 'Vardan Hospital WhatsApp Official'}</span>
                </p>
                <p>
                  <span className="font-semibold text-slate-900">Engine:</span>{' '}
                  <span>{session.deviceModel || 'WhatsApp Web Baileys Engine'}</span>
                </p>
                {session.connectedAt && (
                  <p>
                    <span className="font-semibold text-slate-900">Connected Since:</span>{' '}
                    <span className="font-mono text-slate-500">{new Date(session.connectedAt).toLocaleString()}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-slate-200">
              <span className="text-[11px] text-slate-500 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Live socket active for patient appointments & inquiries
              </span>
              <button 
                onClick={handleDisconnect} 
                disabled={loading} 
                className="wp-button-danger text-xs flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" /> 
                {loading ? 'Unlinking...' : 'Disconnect Session'}
              </button>
            </div>
          </div>
        ) : (
          /* VIEW 2: DISCONNECTED / PAIRING VIEW */
          <div className="space-y-4">
            {/* Connection Method Tabs */}
            <div className="flex border border-slate-300 rounded-md overflow-hidden bg-slate-50 text-xs font-semibold">
              <button
                onClick={() => {
                  setConnectMethod('qr');
                  if (!qrCodeData) handleFetchQR(false);
                }}
                className={`flex-1 py-2 flex items-center justify-center gap-1.5 transition-colors ${
                  connectMethod === 'qr' ? 'bg-white text-blue-600 font-bold border-b-2 border-b-blue-600' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <QrCode className="w-4 h-4" /> Scan QR Code
              </button>
              <button
                onClick={() => setConnectMethod('pairing')}
                className={`flex-1 py-2 flex items-center justify-center gap-1.5 transition-colors ${
                  connectMethod === 'pairing' ? 'bg-white text-blue-600 font-bold border-b-2 border-b-blue-600' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Phone className="w-4 h-4" /> Phone Pairing Code
              </button>
            </div>

            {/* TAB 1: REAL QR CODE METHOD */}
            {connectMethod === 'qr' && (
              <div className="space-y-4 text-center">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg inline-block mx-auto shadow-inner relative">
                  {qrLoading && (
                    <div className="absolute inset-0 bg-white/80 backdrop-blur-xs flex flex-col items-center justify-center z-10 rounded-lg">
                      <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                      <span className="text-xs font-semibold text-slate-700 mt-2">Connecting to WhatsApp...</span>
                    </div>
                  )}

                  {qrCodeData ? (
                    <img 
                      src={qrCodeData} 
                      alt="WhatsApp Web QR Code" 
                      className="w-52 h-52 mx-auto rounded shadow-sm border border-slate-200" 
                    />
                  ) : (
                    <div className="w-52 h-52 border-2 border-dashed border-slate-300 rounded flex flex-col items-center justify-center text-slate-400 text-xs p-3">
                      <Loader2 className="w-6 h-6 animate-spin text-blue-600 mb-2" />
                      <span className="font-semibold text-slate-700">Connecting WhatsApp Servers...</span>
                      <span className="text-[11px] text-slate-500 mt-1">Generating fresh QR code</span>
                    </div>
                  )}
                </div>

                <div className="text-xs text-slate-600 space-y-1.5 max-w-sm mx-auto bg-slate-50 p-3 rounded-md border border-slate-200 text-left">
                  <p className="font-bold text-slate-900 text-center">Scan QR Code using your Phone:</p>
                  <ol className="list-decimal pl-5 space-y-1 text-[11px] text-slate-600">
                    <li>Apne mobile phone mein <strong>WhatsApp</strong> open karein.</li>
                    <li>Top right par <strong>Three dots (⋮)</strong> ya <strong>Settings (⚙️)</strong> tap karein.</li>
                    <li><strong>Linked Devices</strong> → <strong>Link a Device</strong> par click karein.</li>
                    <li>Camera se upar diya gaya QR code scan karein.</li>
                  </ol>
                </div>

                <div className="flex items-center justify-center gap-2 pt-2 border-t border-slate-200">
                  <button 
                    onClick={() => handleFetchQR(true)} 
                    disabled={qrLoading || loading} 
                    className="wp-button-secondary text-xs flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${qrLoading ? 'animate-spin' : ''}`} /> 
                    {qrLoading ? 'Refreshing QR...' : 'Refresh QR Code'}
                  </button>
                  <span className="text-[11px] text-slate-400">
                    • Auto-refreshes every 30 seconds
                  </span>
                </div>
              </div>
            )}

            {/* TAB 2: PHONE PAIRING CODE METHOD */}
            {connectMethod === 'pairing' && (
              <div className="space-y-4">
                <form onSubmit={handleGeneratePairingCode} className="space-y-3 text-xs">
                  <div>
                    <label className="font-bold text-slate-800 block mb-1">
                      WhatsApp Mobile Number *
                    </label>
                    <div className="flex space-x-2">
                      <input 
                        type="text" 
                        required 
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="e.g. +91 94511 83429" 
                        className="admin-input flex-1 font-mono text-sm"
                      />
                      <button 
                        type="submit" 
                        disabled={loading} 
                        className="wp-button-primary whitespace-nowrap flex items-center gap-1 text-xs"
                      >
                        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Phone className="w-3.5 h-3.5" />}
                        Get 8-Digit Code
                      </button>
                    </div>
                    <span className="text-[11px] text-slate-500 mt-1 block">
                      Apna country code (+91) ke saath WhatsApp mobile number dalein.
                    </span>
                  </div>
                </form>

                {/* PAIRING CODE DISPLAY */}
                {pairingCode && (
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg text-center space-y-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>WhatsApp Pairing Code:</span>
                      <span className="font-mono text-blue-700 font-bold">Expires in {pairingTimer}s</span>
                    </div>

                    <div className="text-3xl font-black font-mono tracking-widest text-blue-700 bg-white py-3 px-6 border-2 border-blue-300 rounded-lg inline-block shadow-sm">
                      {pairingCode}
                    </div>

                    <div className="text-left text-xs space-y-1.5 text-slate-700 bg-white p-3 border border-slate-200 rounded-md">
                      <p className="font-bold text-slate-900">Phone Instructions:</p>
                      <ol className="list-decimal pl-5 text-[11px] text-slate-600 space-y-1">
                        <li>Apne phone ({phoneInput}) par <strong>WhatsApp</strong> kholein.</li>
                        <li><strong>Linked Devices</strong> → <strong>Link a Device</strong> par tap karein.</li>
                        <li>Neeche <strong>"Link with phone number instead"</strong> par click karein.</li>
                        <li>Upar diya gaya 8-digit code <strong className="text-blue-700">{pairingCode}</strong> enter karein.</li>
                      </ol>
                    </div>

                    <p className="text-[11px] text-emerald-700 font-semibold flex items-center justify-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                      Waiting for code entry on your phone... System will auto-connect once verified!
                    </p>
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
