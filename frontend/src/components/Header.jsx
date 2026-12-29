import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, BellRing, Search, Smartphone, Menu, Download, LogOut, Moon, Sun, X } from 'lucide-react';
import WhatsAppConnectModal from './WhatsAppConnectModal';
import InstallAppModal from './InstallAppModal';
import { usePwaInstall } from '../utils/usePwaInstall';
import { useAuth } from '../context/AuthContext';
import { getStoredTheme, toggleTheme } from '../utils/theme';
import { isPushSupported, getCurrentPushSubscription, subscribeDeviceToPush, unsubscribeDeviceFromPush } from '../utils/pushClient';
import api from '../services/api';

export default function Header({ onOpenSidebar }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, roleLabel, logout, canAction } = useAuth();
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [theme, setTheme] = useState(() => getStoredTheme());
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [pushMenuOpen, setPushMenuOpen] = useState(false);
  const [pushActive, setPushActive] = useState(false);
  const [pushStatusMsg, setPushStatusMsg] = useState('');

  const whatsappBtnRef = useRef(null);
  const installBtnRef = useRef(null);
  const searchBoxRef = useRef(null);
  const pushMenuRef = useRef(null);
  const { canPromptNative, isStandalone, platform, promptInstall } = usePwaInstall();

  useEffect(() => {
    const syncTheme = (e) => setTheme(e.detail || getStoredTheme());
    window.addEventListener('vardan-theme-change', syncTheme);
    if (isPushSupported()) {
      getCurrentPushSubscription().then((s) => setPushActive(Boolean(s))).catch(() => {});
    }
    return () => window.removeEventListener('vardan-theme-change', syncTheme);
  }, []);

  useEffect(() => {
    const onDocClick = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowSearchDropdown(false);
      }
      if (pushMenuRef.current && !pushMenuRef.current.contains(e.target)) {
        setPushMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      setShowSearchDropdown(false);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.get('/search', { params: { q } });
        setSearchResults(res.data?.data || {});
        setShowSearchDropdown(true);
      } catch (e) {
        setSearchResults(null);
      } finally {
        setSearching(false);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleInstallClick = async () => {
    if (canPromptNative) {
      const res = await promptInstall();
      if (res.outcome === 'manual') {
        setShowInstallModal(true);
      }
    } else {
      setShowInstallModal(true);
    }
  };

  const handleTogglePush = async () => {
    setPushStatusMsg('');
    try {
      if (pushActive) {
        await unsubscribeDeviceFromPush();
        setPushActive(false);
        setPushStatusMsg('Push alerts disabled on this device.');
      } else {
        await subscribeDeviceToPush();
        setPushActive(true);
        setPushStatusMsg('Live emergency & handoff alerts enabled!');
      }
    } catch (err) {
      setPushStatusMsg(err.message || 'Could not update push notifications.');
    }
  };

  const handleSendTestPush = async () => {
    try {
      const res = await api.post('/push/test');
      setPushStatusMsg(res.data?.message || 'Test push triggered!');
    } catch (err) {
      setPushStatusMsg(err.response?.data?.message || 'Test push failed');
    }
  };

  const goSearchTarget = (path) => {
    setShowSearchDropdown(false);
    setSearchQuery('');
    navigate(path);
  };

  const getPageTitle = () => {
    const path = location.pathname;
    if (path === '/' || path === '/dashboard') return 'Dashboard';
    if (path.startsWith('/patients/')) return 'Patient Profile';
    if (path === '/patients') return 'Patients';
    if (path === '/opd') return 'OPD & Rx';
    if (path === '/ipd') return 'IPD & Discharge';
    if (path === '/epd' || path === '/emergency') return 'Emergency / EPD';
    if (path === '/doctors') return 'Doctors';
    if (path === '/appointments') return 'Appointments';
    if (path === '/followups') return 'Follow-ups';
    if (path === '/beds') return 'Bed Management';
    if (path === '/billing') return 'Billing & Invoices';
    if (path === '/lab-radiology') return 'Lab & Radiology';
    if (path === '/pharmacy') return 'Pharmacy Store';
    if (path === '/expenses') return 'Hospital Expenses';
    if (path === '/staff') return 'Staff & Duty Roster';
    if (path === '/messages') return 'WhatsApp Inbox';
    if (path === '/campaigns') return 'Campaigns';
    if (path === '/imports') return 'Imports';
    if (path === '/reports') return 'Reports & Analytics';
    if (path === '/settings') return 'Settings';
    if (path === '/help-desk') return 'Help Desk';
    return 'Dashboard';
  };

  useEffect(() => {
    document.title = `${getPageTitle()} — Vardan Hospital Bahraich`;
  }, [location.pathname]);

  const totalMatches = searchResults
    ? (searchResults.patients?.length || 0) +
      (searchResults.appointments?.length || 0) +
      (searchResults.prescriptions?.length || 0) +
      (searchResults.bills?.length || 0) +
      (searchResults.emergency?.length || 0) +
      (searchResults.pharmacy?.length || 0)
    : 0;

  return (
    <>
      <header className="bg-white border-b border-gray-200 px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 sticky top-0 z-20 text-xs shadow-sm">
        {/* Left Breadcrumb + Mobile Menu Toggle */}
        <div className="flex items-center flex-wrap gap-2 text-xs min-w-0">
          {typeof onOpenSidebar === 'function' && (
            <button
              type="button"
              onClick={onOpenSidebar}
              aria-label="Open navigation menu"
              className="md:hidden p-1.5 rounded-md text-gray-700 hover:text-gray-900 hover:bg-gray-100 border border-gray-300"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <span className="font-bold text-gray-900 leading-unitless">Vardan Hospital</span>
          <span className="text-gray-700" aria-hidden="true">/</span>
          <span className="font-semibold text-blue-800 leading-unitless">{getPageTitle()}</span>
          <span className="hidden lg:inline-flex items-center px-2 py-0.5 rounded text-xs leading-unitless font-semibold bg-blue-50 text-blue-800 border border-blue-200 ml-1">
            Bahraich (24x7 Open)
          </span>
        </div>

        {/* Right Controls */}
        <div className="flex items-center flex-wrap gap-1.5 sm:gap-2.5 min-w-0 max-w-full">
          {/* Live Global Search */}
          <div ref={searchBoxRef} className="relative min-w-0 w-36 sm:w-52 md:w-60">
            <label htmlFor="header-global-search" className="sr-only">
              Search hospital records by name, phone, UHID, appointment or invoice code
            </label>
            <input
              id="header-global-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => {
                if (searchResults) setShowSearchDropdown(true);
              }}
              placeholder="Search name, phone, PAT/INV..."
              aria-label="Global search"
              className="admin-input pl-8 pr-6 py-1.5 text-xs w-full min-w-0"
            />
            <Search className="w-3.5 h-3.5 text-gray-700 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setShowSearchDropdown(false);
                }}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-600 hover:text-gray-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {showSearchDropdown && (
              <div className="absolute left-0 right-0 sm:right-auto sm:w-80 top-full mt-1 bg-white dark:bg-slate-900 border border-gray-200 rounded-lg shadow-xl z-50 max-h-96 overflow-y-auto p-2 text-xs">
                {searching && <p className="p-2 text-gray-700">Searching records...</p>}
                {!searching && totalMatches === 0 && (
                  <p className="p-2 text-gray-700">No matching patient, invoice, Rx, or appointment found.</p>
                )}

                {searchResults?.patients?.length > 0 && (
                  <div className="mb-2">
                    <p className="px-2 py-1 text-[11px] font-bold uppercase text-blue-800">Patients</p>
                    {searchResults.patients.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => goSearchTarget(`/patients/${p.id}`)}
                        className="w-full text-left px-2 py-1.5 rounded hover:bg-blue-50 flex justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-semibold text-gray-900 truncate">{p.name}</span>
                        <span className="text-gray-700 shrink-0">{p.patient_code || p.phone}</span>
                      </button>
                    ))}
                  </div>
                )}

                {searchResults?.appointments?.length > 0 && (
                  <div className="mb-2">
                    <p className="px-2 py-1 text-[11px] font-bold uppercase text-emerald-700">OPD / Appointments</p>
                    {searchResults.appointments.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => goSearchTarget('/opd')}
                        className="w-full text-left px-2 py-1.5 rounded hover:bg-blue-50 flex justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-semibold text-gray-900 truncate">{a.patient_name || a.appointment_code}</span>
                        <span className="text-gray-700 shrink-0">{a.appointment_code} • {a.appointment_date}</span>
                      </button>
                    ))}
                  </div>
                )}

                {searchResults?.prescriptions?.length > 0 && (
                  <div className="mb-2">
                    <p className="px-2 py-1 text-[11px] font-bold uppercase text-purple-700">Digital Prescriptions (Rx)</p>
                    {searchResults.prescriptions.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => goSearchTarget('/opd')}
                        className="w-full text-left px-2 py-1.5 rounded hover:bg-blue-50 flex justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-semibold text-gray-900 truncate">{r.rx_code} • {r.patient_name}</span>
                        <span className="text-gray-700 shrink-0">{r.diagnosis || 'Rx'}</span>
                      </button>
                    ))}
                  </div>
                )}

                {searchResults?.bills?.length > 0 && (
                  <div className="mb-2">
                    <p className="px-2 py-1 text-[11px] font-bold uppercase text-amber-700">Invoices &amp; Billing</p>
                    {searchResults.bills.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => goSearchTarget('/billing')}
                        className="w-full text-left px-2 py-1.5 rounded hover:bg-blue-50 flex justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-semibold text-gray-900 truncate">{b.bill_no} • {b.patient_name}</span>
                        <span className="text-gray-700 shrink-0">₹{b.total_amount}</span>
                      </button>
                    ))}
                  </div>
                )}

                {searchResults?.pharmacy?.length > 0 && (
                  <div>
                    <p className="px-2 py-1 text-[11px] font-bold uppercase text-teal-700">Pharmacy Inventory</p>
                    {searchResults.pharmacy.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => goSearchTarget('/pharmacy')}
                        className="w-full text-left px-2 py-1.5 rounded hover:bg-blue-50 flex justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-semibold text-gray-900 truncate">{m.name}</span>
                        <span className="text-gray-700 shrink-0">Qty: {m.stock_qty} • ₹{m.sale_price}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* PWA Install App Button */}
          {!isStandalone && (
            <button
              ref={installBtnRef}
              type="button"
              onClick={handleInstallClick}
              className="btn-secondary py-1.5 px-2.5 text-xs shrink-0"
              title="Install Vardan Hospital App on Desktop or Phone"
              aria-label="Install App"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">Install App</span>
            </button>
          )}

          {/* WhatsApp Connect Button (Admin / Receptionist) */}
          {canAction('manage_users') || user?.role === 'RECEPTIONIST' ? (
            <button
              ref={whatsappBtnRef}
              type="button"
              onClick={() => setShowWhatsAppModal(true)}
              className="btn-primary py-1.5 px-2.5 text-xs shrink-0"
              title="Link WhatsApp Mobile Device"
              aria-label="WhatsApp Connect"
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">WhatsApp Connect</span>
            </button>
          ) : null}

          {/* Night Duty Dark Mode Toggle */}
          <button
            type="button"
            onClick={() => setTheme(toggleTheme())}
            className="text-gray-700 hover:text-gray-900 p-1.5 rounded-md border border-gray-300 hover:bg-gray-100 shrink-0 cursor-pointer"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Night Duty Dark Mode'}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Night Duty Dark Mode'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Web Push Notification Control */}
          <div ref={pushMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setPushMenuOpen((v) => !v)}
              className="text-gray-700 hover:text-gray-900 relative p-1.5 rounded-md border border-gray-300 hover:bg-gray-100 shrink-0 cursor-pointer"
              title="Live Push Alerts"
              aria-label="Push Notifications"
            >
              {pushActive ? <BellRing className="w-4 h-4 text-emerald-700" /> : <Bell className="w-4 h-4" />}
              <span className={`absolute top-1 right-1 w-2 h-2 rounded-full ${pushActive ? 'bg-emerald-600' : 'bg-rose-700'}`} aria-hidden="true"></span>
            </button>

            {pushMenuOpen && (
              <div className="absolute right-0 top-full mt-1 w-72 bg-white dark:bg-slate-900 border border-gray-200 rounded-lg shadow-xl p-3 z-50 text-xs space-y-2">
                <p className="font-bold text-gray-900">PWA Push Alerts (Phone &amp; Desktop)</p>
                <p className="text-gray-700">
                  Receive instant alerts for Emergency cases (EPD), WhatsApp human handoff, or gateway disconnects.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTogglePush}
                    className={`flex-1 py-1.5 px-2.5 rounded font-semibold cursor-pointer ${
                      pushActive ? 'bg-rose-50 text-rose-800 border border-rose-200' : 'btn-primary justify-center'
                    }`}
                  >
                    {pushActive ? 'Disable Push' : 'Enable Push Alerts'}
                  </button>
                  {pushActive && (
                    <button
                      type="button"
                      onClick={handleSendTestPush}
                      className="btn-secondary py-1.5 px-2.5 text-xs"
                    >
                      Test Alert
                    </button>
                  )}
                </div>
                {pushStatusMsg && <p className="text-blue-800 font-medium">{pushStatusMsg}</p>}
              </div>
            )}
          </div>

          {/* User Profile & Visible Logout (Mobile & Desktop) */}
          <div className="flex items-center space-x-2 pl-2 border-l border-gray-200">
            <div className="hidden md:flex items-center space-x-2">
              <div className="w-8 h-8 bg-blue-700 text-white font-bold rounded-full flex items-center justify-center text-xs shadow-sm uppercase">
                {(user?.name || user?.email || 'V')[0]}
              </div>
              <div className="text-left">
                <p className="text-xs font-bold text-gray-900 leading-unitless">{user?.email || 'vardan'}</p>
                <p className="text-xs text-gray-700 leading-unitless">{roleLabel}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 font-semibold text-xs cursor-pointer shrink-0"
              title="Log out"
              aria-label="Log out"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <WhatsAppConnectModal
        isOpen={showWhatsAppModal}
        onClose={() => setShowWhatsAppModal(false)}
        returnFocusRef={whatsappBtnRef}
      />

      <InstallAppModal
        isOpen={showInstallModal}
        onClose={() => setShowInstallModal(false)}
        platform={platform}
        returnFocusRef={installBtnRef}
      />
    </>
  );
}
