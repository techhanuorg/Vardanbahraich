import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, Search, Smartphone, Plus } from 'lucide-react';
import WhatsAppConnectModal from './WhatsAppConnectModal';

export default function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);

  const getPageTitle = () => {
    const path = location.pathname;
    if (path === '/' || path === '/dashboard') return 'Dashboard Overview';
    if (path.startsWith('/patients/')) return 'Patient Medical Record';
    if (path === '/patients') return 'Patient Directory';
    if (path === '/appointments') return 'OPD Appointments';
    if (path === '/beds') return 'Beds & IPD Management';
    if (path === '/emergency') return '24x7 Emergency Room';
    if (path === '/doctors') return 'Doctors & Clinical Staff';
    if (path === '/lab') return 'Pathology & Biochemistry Lab';
    if (path === '/radiology') return 'Digital X-Ray & Imaging';
    if (path === '/billing') return 'Invoices & Billing';
    if (path === '/expenses') return 'Hospital Operational Expenses';
    if (path === '/staff') return 'Staff & Employee Directory';
    if (path === '/followups') return 'Patient Follow-ups & Reminders';
    if (path === '/campaigns') return 'WhatsApp Broadcasts';
    if (path === '/faqs') return 'Hospital FAQs & Knowledgebase';
    if (path === '/imports') return 'Patient Records Import';
    if (path === '/reports') return 'Hospital Analytics & Reports';
    if (path === '/settings') return 'System Settings';
    if (path === '/super-admin') return 'System Health';
    return 'Vardan Hospital';
  };

  return (
    <>
      <header className="bg-white border-b border-[#e5e7eb] px-6 py-2.5 flex items-center justify-between sticky top-0 z-10 text-xs shadow-2xs">
        {/* Left Breadcrumb */}
        <div className="flex items-center gap-2 text-xs">
          <span className="font-bold text-gray-800">Vardan Hospital</span>
          <span className="text-gray-400">/</span>
          <span className="font-semibold text-blue-600">{getPageTitle()}</span>
          <span className="hidden lg:inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 ml-2">
            24x7 Emergency Services Active
          </span>
        </div>

        {/* Right Controls */}
        <div className="flex items-center space-x-3">
          {/* Quick Action: New Appointment */}
          <button 
            onClick={() => navigate('/appointments?action=new')}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-1.5 px-3 rounded-md flex items-center gap-1.5 text-xs transition-colors shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Appointment</span>
          </button>

          {/* WhatsApp Connect Button */}
          <button 
            onClick={() => setShowWhatsAppModal(true)}
            className="wp-button-primary py-1.5 px-3 text-xs flex items-center gap-1.5"
            title="Link WhatsApp Mobile Device"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden md:inline">WhatsApp Sync</span>
          </button>

          {/* Search */}
          <div className="relative hidden md:block">
            <input 
              type="text" 
              placeholder="Search patients, code..." 
              className="admin-input pl-8 py-1.5 text-xs w-44 lg:w-56"
            />
            <Search className="w-3.5 h-3.5 text-[#9ca3af] absolute left-2.5 top-1/2 -translate-y-1/2" />
          </div>

          {/* Notification Icon */}
          <button className="text-[#6b7280] hover:text-[#111827] relative p-1.5 rounded-md hover:bg-[#f3f4f6]" title="Notifications">
            <Bell className="w-4 h-4" />
            <span className="absolute top-1 right-1 w-2 h-2 bg-[#dc2626] rounded-full"></span>
          </button>

          {/* User Profile Avatar Widget */}
          <div className="flex items-center space-x-2 pl-2 border-l border-[#e5e7eb]">
            <div className="w-7 h-7 bg-[#2563eb] text-white font-bold rounded-full flex items-center justify-center text-xs shadow-2xs">
              V
            </div>
            <div className="text-left hidden lg:block">
              <p className="text-xs font-bold text-[#111827] leading-none">Admin Desk</p>
              <p className="text-[10px] text-[#6b7280] mt-0.5">Vardan Hospital Bahraich</p>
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
