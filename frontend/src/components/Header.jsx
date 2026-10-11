import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Bell, Search, Smartphone } from 'lucide-react';
import WhatsAppConnectModal from './WhatsAppConnectModal';

export default function Header() {
  const location = useLocation();
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);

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
    if (path === '/super-admin') return 'System Status';
    return 'Dashboard';
  };

  return (
    <>
      <header className="bg-white border-b border-[#e5e7eb] px-6 py-3 flex items-center justify-between sticky top-0 z-10 text-xs shadow-2xs">
        {/* Left Breadcrumb */}
        <div className="flex items-center gap-2 text-xs">
          <span className="font-bold text-gray-800">Vardan Hospital</span>
          <span className="text-gray-400">/</span>
          <span className="font-semibold text-blue-600">{getPageTitle()}</span>
          <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-800 border border-blue-200 ml-2">
            Bahraich (24x7 Open)
          </span>
        </div>

        {/* Right Controls */}
        <div className="flex items-center space-x-3">
          {/* WhatsApp Connect Button */}
          <button 
            onClick={() => setShowWhatsAppModal(true)}
            className="wp-button-primary py-1.5 px-3 text-xs flex items-center gap-1.5"
            title="Link WhatsApp Mobile Device"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">WhatsApp Connect</span>
          </button>

          {/* Search */}
          <div className="relative">
            <input 
              type="text" 
              placeholder="Search..." 
              className="admin-input pl-8 py-1.5 text-xs w-36 sm:w-44"
            />
            <Search className="w-3.5 h-3.5 text-[#9ca3af] absolute left-2.5 top-1/2 -translate-y-1/2" />
          </div>

          {/* Notification Icon */}
          <button className="text-[#6b7280] hover:text-[#111827] relative p-1.5 rounded-md hover:bg-[#f3f4f6]" title="Notifications">
            <Bell className="w-4 h-4" />
            <span className="absolute top-1 right-1 w-2 h-2 bg-[#dc2626] rounded-full"></span>
          </button>

          {/* User Profile Avatar Widget */}
          <div className="flex items-center space-x-2.5 pl-2 border-l border-[#e5e7eb]">
            <div className="w-8 h-8 bg-[#2563eb] text-white font-bold rounded-full flex items-center justify-center text-xs shadow-2xs">
              A
            </div>
            <div className="text-left hidden sm:block">
              <p className="text-xs font-bold text-[#111827] leading-none">Admin</p>
              <p className="text-[11px] text-[#6b7280] mt-0.5">Hospital Administrator</p>
            </div>
          </div>
        </div>
      </header>

      {/* WhatsApp Connect Modal */}
      <WhatsAppConnectModal 
        isOpen={showWhatsAppModal} 
        onClose={() => setShowWhatsAppModal(false)} 
      />
    </>
  );
}
