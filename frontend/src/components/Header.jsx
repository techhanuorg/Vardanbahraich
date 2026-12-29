import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Bell, Search, Smartphone, Menu, Download, LogOut } from 'lucide-react';
import WhatsAppConnectModal from './WhatsAppConnectModal';
import InstallAppModal from './InstallAppModal';
import { usePwaInstall } from '../utils/usePwaInstall';
import { useAuth } from '../context/AuthContext';

export default function Header({ onOpenSidebar }) {
  const location = useLocation();
  const { user, logout } = useAuth();
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const whatsappBtnRef = useRef(null);
  const installBtnRef = useRef(null);
  const { canPromptNative, isStandalone, platform, promptInstall } = usePwaInstall();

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

  const getPageTitle = () => {
    const path = location.pathname;
    if (path === '/' || path === '/dashboard') return 'Dashboard';
    if (path.startsWith('/patients/')) return 'Patient Profile';
    if (path === '/patients') return 'Patients';
    if (path === '/doctors') return 'Doctors';
    if (path === '/appointments') return 'Appointments';
    if (path === '/followups') return 'Follow-ups';
    if (path === '/beds') return 'Bed Management';
    if (path === '/emergency') return 'Emergency / Casualty';
    if (path === '/billing') return 'Billing & Invoices';
    if (path === '/lab-radiology') return 'Lab & Radiology';
    if (path === '/expenses') return 'Hospital Expenses';
    if (path === '/staff') return 'Staff & Duty Roster';
    if (path === '/campaigns') return 'Campaigns';
    if (path === '/imports') return 'Imports';
    if (path === '/reports') return 'Reports';
    if (path === '/settings') return 'Settings';
    if (path === '/help-desk') return 'Help Desk';
    return 'Dashboard';
  };

  useEffect(() => {
    document.title = `${getPageTitle()} — Vardan Hospital Bahraich`;
  }, [location.pathname]);

  return (
    <>
      <header className="bg-white border-b border-gray-200 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 sticky top-0 z-10 text-xs shadow-sm">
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
          <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded text-xs leading-unitless font-semibold bg-blue-50 text-blue-800 border border-blue-200 ml-2">
            Bahraich (24x7 Open)
          </span>
        </div>

        {/* Right Controls */}
        <div className="flex items-center flex-wrap gap-2 sm:gap-3 min-w-0 max-w-full">
          {/* PWA Install App Button (Desktop, Laptop & Phone) */}
          {!isStandalone && (
            <button
              ref={installBtnRef}
              type="button"
              onClick={handleInstallClick}
              className="btn-secondary py-1.5 px-2.5 sm:px-3 text-xs shrink-0"
              title="Install Vardan Hospital App on Desktop or Phone"
              aria-label="Install App"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Install App</span>
            </button>
          )}

          {/* WhatsApp Connect Button */}
          <button
            ref={whatsappBtnRef}
            type="button"
            onClick={() => setShowWhatsAppModal(true)}
            className="btn-primary py-1.5 px-2.5 sm:px-3 text-xs shrink-0"
            title="Link WhatsApp Mobile Device"
            aria-label="WhatsApp Connect"
          >
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">WhatsApp Connect</span>
          </button>

          {/* Search */}
          <div className="relative min-w-0 w-28 sm:w-44">
            <label htmlFor="header-global-search" className="sr-only">
              Search hospital records
            </label>
            <input
              id="header-global-search"
              type="text"
              placeholder="Search..."
              aria-label="Global search"
              className="admin-input pl-8 py-1.5 text-xs w-full min-w-0"
            />
            <Search className="w-3.5 h-3.5 text-gray-700 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          </div>

          {/* Notification Icon */}
          <button
            type="button"
            className="text-gray-700 hover:text-gray-900 relative p-1.5 rounded-md hover:bg-gray-100 shrink-0"
            title="Notifications"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            <span className="absolute top-1 right-1 w-2 h-2 bg-rose-700 rounded-full" aria-hidden="true"></span>
          </button>

          {/* User Profile Avatar Widget & Logout */}
          <div className="flex items-center space-x-2 pl-2 border-l border-gray-200">
            <div className="hidden sm:flex items-center space-x-2.5">
              <div className="w-8 h-8 bg-blue-700 text-white font-bold rounded-full flex items-center justify-center text-xs shadow-sm uppercase">
                {(user?.email || 'V')[0]}
              </div>
              <div className="text-left">
                <p className="text-xs font-bold text-gray-900 leading-unitless">{user?.email || 'vardan'}</p>
                <p className="text-xs text-gray-700 leading-unitless">Hospital Administrator</p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="text-gray-700 hover:text-rose-800 p-1.5 rounded-md hover:bg-gray-100"
              title="Log out"
              aria-label="Log out"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* WhatsApp Connect Modal */}
      <WhatsAppConnectModal
        isOpen={showWhatsAppModal}
        onClose={() => setShowWhatsAppModal(false)}
        returnFocusRef={whatsappBtnRef}
      />

      {/* PWA Install Instructions Modal (iOS / Fallback Desktop/Mobile) */}
      <InstallAppModal
        isOpen={showInstallModal}
        onClose={() => setShowInstallModal(false)}
        platform={platform}
        returnFocusRef={installBtnRef}
      />
    </>
  );
}
