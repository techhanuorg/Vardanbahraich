import React from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, Users, UserCheck, Calendar, Clock, 
  Send, Upload, FileBarChart, Settings, Lock, HelpCircle,
  BedDouble, Activity, CreditCard, FlaskConical, Receipt, UserCog,
  Stethoscope, AlertTriangle, MessageSquare
} from 'lucide-react';

export default function Sidebar() {
  // Hospital Core Departments (OPD, IPD, EPD)
  const groupDepartments = [
    { name: 'OPD (Outpatient)', path: '/opd', icon: Stethoscope },
    { name: 'IPD (Inpatient)', path: '/ipd', icon: BedDouble },
    { name: 'EPD (Emergency)', path: '/epd', icon: AlertTriangle }
  ];

  // Main Clinical & Patient Flow
  const groupClinical = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
    { name: 'Patients', path: '/patients', icon: Users },
    { name: 'Doctors', path: '/doctors', icon: UserCheck },
    { name: 'Appointments', path: '/appointments', icon: Calendar },
    { name: 'Follow-ups', path: '/followups', icon: Clock }
  ];

  // Inpatient, Casualty & Diagnostics
  const groupInpatient = [
    { name: 'Bed Management', path: '/beds', icon: BedDouble },
    { name: 'Emergency / Casualty', path: '/emergency', icon: Activity },
    { name: 'Lab & Radiology', path: '/lab-radiology', icon: FlaskConical }
  ];

  // Billing, Accounts & Staff
  const groupAccounts = [
    { name: 'Billing & Invoices', path: '/billing', icon: CreditCard },
    { name: 'Hospital Expenses', path: '/expenses', icon: Receipt },
    { name: 'Staff & Roster', path: '/staff', icon: UserCog }
  ];

  // Marketing, Tools & System
  const groupTools = [
    { name: 'WhatsApp Inbox', path: '/messages', icon: MessageSquare },
    { name: 'Campaigns', path: '/campaigns', icon: Send },
    { name: 'Hospital FAQs', path: '/faqs', icon: HelpCircle },
    { name: 'Imports', path: '/imports', icon: Upload },
    { name: 'Reports', path: '/reports', icon: FileBarChart },
    { name: 'Settings', path: '/settings', icon: Settings }
  ];

  return (
    <aside className="w-60 bg-white border-r border-[#e5e7eb] flex flex-col h-screen sticky top-0 select-none z-20 shrink-0">
      {/* Sidebar Header */}
      <div className="p-4 border-b border-[#e5e7eb]">
        <h1 className="font-bold text-[#111827] text-base tracking-tight leading-none text-blue-700">VARDAN HOSPITAL</h1>
        <p className="text-xs text-[#4b5563] mt-1 font-semibold">Bahraich, UP (24x7 Open)</p>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Core Hospital Departments (OPD, IPD, EPD) */}
        <div>
          <p className="text-[10px] font-bold text-blue-700 uppercase tracking-wider px-3 mb-1 flex items-center justify-between">
            <span>Hospital Departments</span>
            <span className="text-[9px] bg-blue-100 text-blue-800 px-1.5 py-0.2 rounded font-extrabold">CORE</span>
          </p>
          <div className="space-y-0.5">
            {groupDepartments.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center space-x-2.5 px-3 py-2 rounded-md text-xs font-semibold no-underline transition-colors ${
                      isActive
                        ? 'bg-[#eff6ff] text-[#2563eb] border-l-2 border-[#2563eb]'
                        : 'text-[#374151] hover:bg-[#f9fafb] hover:text-[#111827]'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0 text-blue-600" />
                  <span className="font-bold">{item.name}</span>
                </NavLink>
              );
            })}
          </div>
        </div>

        <hr className="border-t border-[#e5e7eb] my-2" />

        {/* Clinical Section */}
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-3 mb-1">Clinical Care</p>
          <div className="space-y-0.5">
            {groupClinical.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  className={({ isActive }) =>
                    `flex items-center space-x-2.5 px-3 py-2 rounded-md text-xs font-semibold no-underline transition-colors ${
                      isActive
                        ? 'bg-[#eff6ff] text-[#2563eb] border-l-2 border-[#2563eb]'
                        : 'text-[#374151] hover:bg-[#f9fafb] hover:text-[#111827]'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </div>
        </div>

        <hr className="border-t border-[#e5e7eb] my-2" />

        {/* Inpatient & Diagnostics */}
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-3 mb-1">Inpatient & Diagnostics</p>
          <div className="space-y-0.5">
            {groupInpatient.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center space-x-2.5 px-3 py-2 rounded-md text-xs font-semibold no-underline transition-colors ${
                      isActive
                        ? 'bg-[#eff6ff] text-[#2563eb] border-l-2 border-[#2563eb]'
                        : 'text-[#374151] hover:bg-[#f9fafb] hover:text-[#111827]'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </div>
        </div>

        <hr className="border-t border-[#e5e7eb] my-2" />

        {/* Billing & Administration */}
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-3 mb-1">Accounts & Staff</p>
          <div className="space-y-0.5">
            {groupAccounts.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center space-x-2.5 px-3 py-2 rounded-md text-xs font-semibold no-underline transition-colors ${
                      isActive
                        ? 'bg-[#eff6ff] text-[#2563eb] border-l-2 border-[#2563eb]'
                        : 'text-[#374151] hover:bg-[#f9fafb] hover:text-[#111827]'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </div>
        </div>

        <hr className="border-t border-[#e5e7eb] my-2" />

        {/* Tools & Settings */}
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-3 mb-1">Operations</p>
          <div className="space-y-0.5">
            {groupTools.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center space-x-2.5 px-3 py-2 rounded-md text-xs font-semibold no-underline transition-colors ${
                      isActive
                        ? 'bg-[#eff6ff] text-[#2563eb] border-l-2 border-[#2563eb]'
                        : 'text-[#374151] hover:bg-[#f9fafb] hover:text-[#111827]'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Sidebar Footer User Info & Private Super Admin Access */}
      <div className="p-3 bg-white border-t border-[#e5e7eb] flex items-center justify-between">
        <div className="flex items-center space-x-2.5 truncate">
          <div className="w-8 h-8 bg-[#2563eb] text-white font-bold rounded-full flex items-center justify-center text-xs shrink-0 shadow-2xs">
            A
          </div>
          <div className="truncate">
            <p className="text-xs font-bold text-[#111827] leading-tight">Admin</p>
            <p className="text-[11px] text-[#6b7280] truncate">Hospital Staff</p>
          </div>
        </div>

        {/* Private Super Admin Dedicated Portal Icon */}
        <NavLink 
          to="/super-admin" 
          className="text-gray-400 hover:text-blue-700 p-1 rounded hover:bg-gray-100 transition-colors"
          title="Private Super Admin Security WebApp"
        >
          <Lock className="w-4 h-4" />
        </NavLink>
      </div>
    </aside>
  );
}
