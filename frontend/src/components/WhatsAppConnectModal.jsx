import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import {
  QrCode, Phone, RefreshCw, AlertCircle,
  LogOut, Smartphone, ShieldCheck, Loader2
} from 'lucide-react';

export default function WhatsAppConnectModal({ isOpen, onClose, returnFocusRef }) {
  const [connectMethod, setConnectMethod] = useState('qr'); // 'qr' | 'pairing'
  const [session, setSession] = useState({
    status: 'DISCONNECTED',
    connectedPhone: null,
    sessionName: null,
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

  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const prevOpenRef = useRef(false);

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

  // Manage keyboard focus trapping, Escape to close, and focus restoration
  useEffect(() => {
    if (isOpen) {
      prevOpenRef.current = true;
      const focusTimer = setTimeout(() => {
        closeBtnRef.current?.focus();
      }, 0);

      const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
          return;
        }
        if (e.key === 'Tab' && dialogRef.current) {
          const focusables = dialogRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          );
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => {
        clearTimeout(focusTimer);
        document.removeEventListener('keydown', handleKeyDown);
      };
    } else if (prevOpenRef.current) {
      prevOpenRef.current = false;
      returnFocusRef?.current?.focus();
    }
  }, [isOpen, onClose, returnFocusRef]);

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
    <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wa-modal-title"
        className="bg-white border border-slate-300 rounded-lg p-6 w-full max-w-lg shadow-2xl space-y-4 relative z-10 max-h-[90vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex justify-between items-start gap-3 border-b border-slate-200 pb-3 bg-white">
          <div>
            <h2 id="wa-modal-title" className="font-bold text-slate-900 text-base flex items-center gap-2 leading-unitless">
              <Smartphone className="w-5 h-5 text-blue-800" aria-hidden="true" /> WhatsApp Gateway Connection
            </h2>
            <p className="text-xs text-slate-700 mt-1 leading-unitless">
              Link Vardan Hospital&apos;s official WhatsApp account via QR Code or 8-Digit Pairing Code.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close WhatsApp connection modal"
            className="text-slate-700 hover:text-slate-900 font-bold text-lg leading-none p-1.5 rounded hover:bg-slate-100"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-md text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="flex-1">{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              aria-label="Dismiss error message"
              className="font-bold text-rose-700 hover:text-rose-900 px-1"
            >
              <span aria-hidden="true">&times;</span>
            </button>
          </div>
        )}

        {/* VIEW 1: ALREADY CONNECTED VIEW */}
        {isConnected ? (
          <div className="space-y-4">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span className="w-3 h-3 rounded-full bg-emerald-600 animate-pulse" aria-hidden="true"></span>
                  <span className="font-bold text-emerald-800 text-sm">WhatsApp Connected</span>
                </div>
                <span className="text-xs bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded font-mono">
                  {session.batteryLevel || '98%'} Battery
                </span>
              </div>

              <div className="text-xs space-y-1.5 text-slate-700 pt-1">
                <p>
                  <span className="font-semibold text-slate-900">Linked WhatsApp Number:</span>{' '}
                  <span className="font-mono font-bold text-blue-800 text-sm">{session.connectedPhone}</span>
                </p>
                <p>
                  <span className="font-semibold text-slate-900">Hospital Profile:</span>{' '}
                  <span>{session.sessionName || 'Vardan Hospital WhatsApp Official'}</span>
                </p>
                {session.connectedAt && (
                  <p>
                    <span className="font-semibold text-slate-900">Connected Since:</span>{' '}
                    <span className="font-mono text-slate-700">{new Date(session.connectedAt).toLocaleString()}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-slate-200">
              <span className="text-xs text-slate-700 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-800" aria-hidden="true" />
                WhatsApp Connected for patient appointments &amp; inquiries
              </span>
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={loading}
                className="wp-button-danger text-xs"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                {loading ? 'Disconnecting...' : 'Disconnect WhatsApp'}
              </button>
            </div>
          </div>
        ) : (
          /* VIEW 2: DISCONNECTED / PAIRING VIEW */
          <div className="space-y-4">
            {/* Connection Method Tabs */}
            <div className="flex border border-slate-300 rounded-md overflow-hidden bg-slate-50 text-xs font-semibold" role="tablist" aria-label="WhatsApp connection method">
              <button
                type="button"
                role="tab"
                aria-selected={connectMethod === 'qr'}
                onClick={() => {
                  setConnectMethod('qr');
                  if (!qrCodeData) handleFetchQR(false);
                }}
                className={`flex-1 py-2 flex items-center justify-center gap-1.5 transition-colors ${
                  connectMethod === 'qr' ? 'bg-white text-blue-800 font-bold border-b-2 border-b-blue-800' : 'bg-slate-50 text-slate-700 hover:text-slate-900'
                }`}
              >
                <QrCode className="w-4 h-4" aria-hidden="true" /> Scan QR Code
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={connectMethod === 'pairing'}
                onClick={() => setConnectMethod('pairing')}
                className={`flex-1 py-2 flex items-center justify-center gap-1.5 transition-colors ${
                  connectMethod === 'pairing' ? 'bg-white text-blue-800 font-bold border-b-2 border-b-blue-800' : 'bg-slate-50 text-slate-700 hover:text-slate-900'
                }`}
              >
                <Phone className="w-4 h-4" aria-hidden="true" /> Phone Pairing Code
              </button>
            </div>

            {/* TAB 1: REAL QR CODE METHOD */}
            {connectMethod === 'qr' && (
              <div className="space-y-4 text-center">
                <div className="p-4 bg-white border border-slate-200 rounded-lg inline-block mx-auto shadow-inner relative">
                  {qrLoading && (
                    <div className="absolute inset-0 bg-white flex flex-col items-center justify-center z-10 rounded-lg">
                      <Loader2 className="w-8 h-8 text-blue-800 animate-spin" aria-hidden="true" />
                      <span className="text-xs font-semibold text-slate-800 mt-2">Connecting to WhatsApp...</span>
                    </div>
                  )}

                  {qrCodeData ? (
                    <img
                      src={qrCodeData}
                      alt="WhatsApp Web QR Code"
                      loading="lazy"
                      decoding="async"
                      width={208}
                      height={208}
                      className="w-52 h-52 aspect-square mx-auto rounded-lg border border-slate-200"
                    />
                  ) : (
                    <div className="w-52 h-52 border-2 border-dashed border-slate-300 rounded flex flex-col items-center justify-center bg-white text-slate-700 text-xs p-3">
                      <Loader2 className="w-6 h-6 animate-spin text-blue-800 mb-2" aria-hidden="true" />
                      <span className="font-semibold text-slate-800">Connecting WhatsApp Servers...</span>
                      <span className="text-xs text-slate-700 mt-1">Generating fresh QR code</span>
                    </div>
                  )}
                </div>

                <div className="text-xs text-slate-700 space-y-2 max-w-sm mx-auto bg-slate-50 p-4 rounded-lg border border-slate-200 text-left">
                  <p className="font-bold text-slate-900">Steps to Link Phone:</p>
                  <ol className="list-decimal pl-5 space-y-1 text-xs text-slate-700 leading-unitless">
                    <li>Open <strong>WhatsApp</strong> on your mobile phone.</li>
                    <li>Tap <strong>Three dots</strong> (or <strong>Settings</strong> on iOS).</li>
                    <li>Tap <strong>Linked Devices</strong> &rarr; <strong>Link a Device</strong>.</li>
                    <li>Scan the QR code displayed above.</li>
                  </ol>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-slate-200 bg-white">
                  <button
                    type="button"
                    onClick={() => handleFetchQR(true)}
                    disabled={qrLoading || loading}
                    className="wp-button-secondary text-xs"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${qrLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                    {qrLoading ? 'Refreshing QR...' : 'Refresh QR Code'}
                  </button>
                  <span className="text-xs text-slate-700">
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
                    <label htmlFor="wa-pairing-phone" className="font-bold text-slate-800 block mb-1">
                      WhatsApp Mobile Number *
                    </label>
                    <div className="flex space-x-2">
                      <input
                        id="wa-pairing-phone"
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
                        className="wp-button-primary whitespace-nowrap text-xs"
                      >
                        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Phone className="w-3.5 h-3.5" aria-hidden="true" />}
                        Get 8-Digit Code
                      </button>
                    </div>
                    <span className="text-xs text-slate-700 mt-1 block">
                      Apna country code (+91) ke saath WhatsApp mobile number dalein.
                    </span>
                  </div>
                </form>

                {/* PAIRING CODE DISPLAY */}
                {pairingCode && (
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg text-center space-y-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>WhatsApp Pairing Code:</span>
                      <span className="font-mono text-blue-800 font-bold">Expires in {pairingTimer}s</span>
                    </div>

                    <div className="text-3xl font-black font-mono tracking-widest text-blue-800 bg-white py-3 px-6 border-2 border-blue-300 rounded-lg inline-block shadow-sm">
                      {pairingCode}
                    </div>

                    <div className="text-left text-xs space-y-1.5 text-slate-700 bg-white p-3 border border-slate-200 rounded-md">
                      <p className="font-bold text-slate-900">Phone Instructions:</p>
                      <ol className="list-decimal pl-5 text-xs text-slate-700 space-y-1 leading-unitless">
                        <li>Apne phone ({phoneInput}) par <strong>WhatsApp</strong> kholein.</li>
                        <li><strong>Linked Devices</strong> → <strong>Link a Device</strong> par tap karein.</li>
                        <li>Neeche <strong>&quot;Link with phone number instead&quot;</strong> par click karein.</li>
                        <li>Upar diya gaya 8-digit code <strong className="text-blue-800">{pairingCode}</strong> enter karein.</li>
                      </ol>
                    </div>

                    <p className="text-xs text-emerald-800 font-semibold flex items-center justify-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping" aria-hidden="true"></span>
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
