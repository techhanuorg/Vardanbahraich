import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, Users, UserCheck, Calendar, Clock, 
  Send, Upload, FileBarChart, Settings, HelpCircle,
  BedDouble, AlertTriangle, Receipt, Wallet, UserCog, TestTube2, Activity
} from 'lucide-react';

export default function Sidebar() {
  const clinicalNav = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
    { name: 'Patients', path: '/patients', icon: Users },
    { name: 'Appointments', path: '/appointments', icon: Calendar },
    { name: 'Beds & IPD', path: '/beds', icon: BedDouble },
    { name: 'Emergency (24x7)', path: '/emergency', icon: AlertTriangle },
    { name: 'Doctors & OPD', path: '/doctors', icon: UserCheck },
    { name: 'Pathology Lab', path: '/lab', icon: TestTube2 },
    { name: 'Radiology & X-Ray', path: '/radiology', icon: Activity },
    { name: 'Follow-ups', path: '/followups', icon: Clock }
  ];

  const adminNav = [
    { name: 'Billing & Invoices', path: '/billing', icon: Receipt },
    { name: 'Hospital Expenses', path: '/expenses', icon: Wallet },
    { name: 'Staff Directory', path: '/staff', icon: UserCog },
    { name: 'Reports & Analytics', path: '/reports', icon: FileBarChart },
    { name: 'Hospital FAQs', path: '/faqs', icon: HelpCircle },
    { name: 'WhatsApp Campaigns', path: '/campaigns', icon: Send },
    { name: 'Data Imports', path: '/imports', icon: Upload },
    { name: 'Settings', path: '/settings', icon: Settings }
  ];

  return (
    <aside className="w-64 bg-white border-r border-[#e5e7eb] flex flex-col h-screen sticky top-0 select-none z-20 shrink-0">
      {/* Sidebar Header */}
      <div className="p-4 border-b border-[#e5e7eb] bg-[#f8fafc]">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold text-sm shadow-xs">
            V
          </div>
          <div>
            <h1 className="font-bold text-[#111827] text-sm tracking-tight leading-none text-blue-700">VARDAN HOSPITAL</h1>
            <p className="text-[11px] text-[#4b5563] mt-1 font-semibold">Bahraich, UP (24x7 Open)</p>
          </div>
        </div>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* Clinical Section */}
        <div>
          <p className="px-3 text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Clinical & Patient Care</p>
          <div className="space-y-0.5">
            {clinicalNav.map((item) => {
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
                  <Icon className="w-4 h-4 shrink-0 text-gray-500" />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </div>
        </div>

        {/* Administration & Finance Section */}
        <div>
          <p className="px-3 text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Management & Billing</p>
          <div className="space-y-0.5">
            {adminNav.map((item) => {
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
                  <Icon className="w-4 h-4 shrink-0 text-gray-500" />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-[#e5e7eb] bg-[#f9fafb] flex items-center justify-between text-[11px] text-[#6b7280]">
        <div className="flex items-center space-x-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="font-semibold text-gray-700">24x7 Emergency Desk</span>
        </div>
        <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded font-mono font-medium">v2.5</span>
      </div>
    </aside>
  );
}
