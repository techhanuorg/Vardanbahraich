import React, { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, UserCheck, Calendar, Clock,
  Send, Upload, FileBarChart, Settings, HelpCircle, LifeBuoy,
  BedDouble, Activity, CreditCard, FlaskConical, Receipt, UserCog,
  Stethoscope, AlertTriangle, MessageSquare, ChevronDown
} from 'lucide-react';

export default function Sidebar() {
  const location = useLocation();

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
    { name: 'Settings', path: '/settings', icon: Settings },
    { name: 'Help Desk', path: '/help-desk', icon: LifeBuoy }
  ];

  const isPathInGroup = (items) =>
    items.some((item) =>
      item.path === '/'
        ? location.pathname === '/' || location.pathname === '/dashboard'
        : location.pathname === item.path || location.pathname.startsWith(`${item.path}/`)
    );

  const [openGroups, setOpenGroups] = useState(() => ({
    clinical: isPathInGroup(groupClinical),
    inpatient: isPathInGroup(groupInpatient),
    accounts: isPathInGroup(groupAccounts),
    operations: isPathInGroup(groupTools)
  }));

  useEffect(() => {
    setOpenGroups((prev) => ({
      ...prev,
      clinical: prev.clinical || isPathInGroup(groupClinical),
      inpatient: prev.inpatient || isPathInGroup(groupInpatient),
      accounts: prev.accounts || isPathInGroup(groupAccounts),
      operations: prev.operations || isPathInGroup(groupTools)
    }));
  }, [location.pathname]);

  const toggleGroup = (key) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderNavLink = (item, isCore = false) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.path}
        to={item.path}
        end={item.path === '/'}
        className={({ isActive }) =>
          `flex items-center space-x-2.5 px-3 py-2.5 rounded-md text-xs font-semibold no-underline transition-colors ${
            isActive
              ? 'bg-blue-50 text-blue-700 border-l-2 border-blue-700'
              : 'bg-white text-gray-700 hover:bg-gray-50 hover:text-gray-900'
          }`
        }
      >
        <Icon className={`w-4 h-4 shrink-0 ${isCore ? 'text-blue-700' : ''}`} aria-hidden="true" />
        <span className={isCore ? 'font-bold' : ''}>{item.name}</span>
      </NavLink>
    );
  };

  const collapsibleSections = [
    { key: 'clinical', title: 'Clinical Care', items: groupClinical },
    { key: 'inpatient', title: 'Inpatient & Diagnostics', items: groupInpatient },
    { key: 'accounts', title: 'Accounts & Staff', items: groupAccounts },
    { key: 'operations', title: 'Operations', items: groupTools }
  ];

  return (
    <aside className="w-60 bg-white border-r border-gray-200 flex flex-col h-screen sticky top-0 select-none z-20 shrink-0">
      {/* Sidebar Header */}
      <div className="p-4 border-b border-gray-200 shrink-0">
        <h1 className="font-bold text-blue-700 text-base tracking-tight leading-none">VARDAN HOSPITAL</h1>
        <p className="text-xs text-gray-600 mt-1 font-semibold">Bahraich, UP (24x7 Open)</p>
      </div>

      {/* Navigation List */}
      <nav aria-label="Hospital navigation" className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Core Hospital Departments (OPD, IPD, EPD) */}
        <div>
          <p className="text-xs font-bold text-blue-700 uppercase tracking-wider px-3 mb-1.5 flex items-center justify-between">
            <span>Hospital Departments</span>
            <span className="text-xs bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-bold">CORE</span>
          </p>
          <div className="space-y-1">
            {groupDepartments.map((item) => renderNavLink(item, true))}
          </div>
        </div>

        {collapsibleSections.map((section) => {
          const isOpen = openGroups[section.key];
          return (
            <React.Fragment key={section.key}>
              <hr className="border-t border-gray-200 my-2" />
              <div>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleGroup(section.key)}
                  className="w-full flex items-center justify-between text-xs font-bold text-gray-600 hover:text-gray-900 uppercase tracking-wider px-3 py-1 mb-1 rounded hover:bg-gray-50 transition-colors"
                >
                  <span>{section.title}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <div className="space-y-1">
                    {section.items.map((item) => renderNavLink(item))}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </nav>

      {/* Sidebar Footer User Info */}
      <div className="p-3 bg-white border-t border-gray-200 flex items-center justify-between shrink-0">
        <div className="flex items-center space-x-2.5 truncate">
          <div className="w-8 h-8 bg-blue-600 text-white font-bold rounded-full flex items-center justify-center text-xs shrink-0 shadow-sm">
            A
          </div>
          <div className="truncate">
            <p className="text-xs font-bold text-gray-900 leading-tight">Admin</p>
            <p className="text-xs text-gray-600 truncate">Hospital Staff</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
