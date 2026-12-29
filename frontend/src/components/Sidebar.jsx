import React, { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, UserCheck, Calendar, Clock,
  Send, Upload, FileBarChart, Settings, HelpCircle, LifeBuoy,
  BedDouble, Activity, CreditCard, FlaskConical, Receipt, UserCog,
  Stethoscope, AlertTriangle, MessageSquare, ChevronDown, X, Pill, LogOut
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { canAccessPath } from '../utils/rbac';

export default function Sidebar({ mobileOpen = false, onClose }) {
  const location = useLocation();
  const { user, role, roleLabel, logout } = useAuth();

  const groupDepartments = [
    {
      name: 'OPD (Outpatient)',
      label: (
        <>
          <abbr title="Outpatient Department" className="no-underline">OPD</abbr> (Outpatient &amp; Rx)
        </>
      ),
      path: '/opd',
      icon: Stethoscope
    },
    {
      name: 'IPD (Inpatient)',
      label: (
        <>
          <abbr title="Inpatient Department" className="no-underline">IPD</abbr> (Inpatient)
        </>
      ),
      path: '/ipd',
      icon: BedDouble
    },
    {
      name: 'EPD (Emergency)',
      label: (
        <>
          <abbr title="Emergency and Trauma Department" className="no-underline">EPD</abbr> (Emergency)
        </>
      ),
      path: '/epd',
      icon: AlertTriangle
    }
  ].filter((item) => canAccessPath(role, item.path));

  const groupClinical = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
    { name: 'Patients', path: '/patients', icon: Users },
    { name: 'Doctors', path: '/doctors', icon: UserCheck },
    { name: 'Appointments', path: '/appointments', icon: Calendar },
    { name: 'Follow-ups', path: '/followups', icon: Clock }
  ].filter((item) => canAccessPath(role, item.path));

  const groupInpatient = [
    { name: 'Bed Management', path: '/beds', icon: BedDouble },
    { name: 'Emergency / Casualty', path: '/emergency', icon: Activity },
    { name: 'Lab & Radiology', path: '/lab-radiology', icon: FlaskConical },
    { name: 'Pharmacy & Store', path: '/pharmacy', icon: Pill }
  ].filter((item) => canAccessPath(role, item.path));

  const groupAccounts = [
    { name: 'Billing & Invoices', path: '/billing', icon: CreditCard },
    { name: 'Hospital Expenses', path: '/expenses', icon: Receipt },
    { name: 'Staff & Roster', path: '/staff', icon: UserCog }
  ].filter((item) => canAccessPath(role, item.path));

  const groupTools = [
    { name: 'WhatsApp Inbox', path: '/messages', icon: MessageSquare },
    { name: 'Campaigns', path: '/campaigns', icon: Send },
    {
      name: 'Hospital FAQs',
      label: (
        <>
          Hospital <abbr title="Frequently Asked Questions" className="no-underline">FAQs</abbr>
        </>
      ),
      path: '/faqs',
      icon: HelpCircle
    },
    { name: 'Imports', path: '/imports', icon: Upload },
    { name: 'Reports & DPDP', path: '/reports', icon: FileBarChart },
    { name: 'Settings & Backups', path: '/settings', icon: Settings },
    { name: 'Help Desk', path: '/help-desk', icon: LifeBuoy }
  ].filter((item) => canAccessPath(role, item.path));

  const isPathInGroup = (items) =>
    items.some((item) =>
      item.path === '/'
        ? location.pathname === '/' || location.pathname === '/dashboard'
        : location.pathname === item.path || location.pathname.startsWith(`${item.path}/`)
    );

  const [openGroups, setOpenGroups] = useState(() => ({
    clinical: isPathInGroup(groupClinical) || role === 'DOCTOR',
    inpatient: isPathInGroup(groupInpatient) || role === 'LAB_TECH' || role === 'PHARMACIST',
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
    if (mobileOpen && typeof onClose === 'function') {
      onClose();
    }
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
        onClick={() => {
          if (mobileOpen && typeof onClose === 'function') onClose();
        }}
        className={({ isActive }) =>
          `flex items-center space-x-2.5 px-3 py-2.5 rounded-md text-xs leading-unitless font-semibold no-underline transition-colors ${
            isActive
              ? 'bg-blue-50 text-blue-800 border-l-2 border-blue-800'
              : 'bg-white text-gray-700 hover:bg-gray-50 hover:text-gray-900'
          }`
        }
      >
        <Icon className={`w-4 h-4 shrink-0 ${isCore ? 'text-blue-800' : ''}`} aria-hidden="true" />
        <span className={`leading-unitless ${isCore ? 'font-bold' : ''}`}>
          {item.label || item.name}
        </span>
      </NavLink>
    );
  };

  const collapsibleSections = [
    { key: 'clinical', title: 'Clinical Care', items: groupClinical },
    { key: 'inpatient', title: 'Inpatient, Lab & Pharmacy', items: groupInpatient },
    { key: 'accounts', title: 'Accounts & Staff', items: groupAccounts },
    { key: 'operations', title: 'Operations & Compliance', items: groupTools }
  ].filter((sec) => sec.items.length > 0);

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-gray-900/50 z-30 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`${
          mobileOpen ? 'fixed inset-y-0 left-0 flex z-40 shadow-xl' : 'hidden md:flex sticky top-0 z-20'
        } w-60 bg-white border-r border-gray-200 flex-col h-screen select-none shrink-0`}
      >
        {/* Sidebar Header */}
        <div className="p-4 border-b border-gray-200 shrink-0 flex items-start justify-between gap-2">
          <div>
            <h1 className="font-bold text-blue-800 text-base tracking-tight leading-unitless">VARDAN HOSPITAL</h1>
            <p className="text-xs text-gray-700 mt-1 font-semibold leading-unitless">
              Bahraich, <abbr title="Uttar Pradesh" className="no-underline">UP</abbr> (24x7 Open)
            </p>
          </div>
          {mobileOpen && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation menu"
              className="md:hidden p-1 rounded text-gray-700 hover:text-gray-900 hover:bg-gray-100"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Navigation List */}
        <nav aria-label="Hospital navigation" className="flex-1 overflow-y-auto p-3 space-y-3">
          {groupDepartments.length > 0 && (
            <div>
              <p className="text-xs leading-unitless font-bold text-blue-800 uppercase tracking-wider px-3 mb-1.5 flex items-center justify-between gap-1">
                <span>Hospital Departments</span>
                <abbr
                  title="Core Hospital Departments"
                  className="no-underline text-xs leading-unitless bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded font-bold"
                >
                  CORE
                </abbr>
              </p>
              <div className="space-y-1">
                {groupDepartments.map((item) => renderNavLink(item, true))}
              </div>
            </div>
          )}

          {collapsibleSections.map((section, idx) => {
            const isOpen = openGroups[section.key];
            return (
              <React.Fragment key={section.key}>
                {(idx > 0 || groupDepartments.length > 0) && <hr className="border-t border-gray-200 my-2" />}
                <div>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleGroup(section.key)}
                    className="w-full flex items-center justify-between text-xs leading-unitless font-bold text-gray-700 hover:text-gray-900 uppercase tracking-wider px-3 py-1 mb-1 rounded hover:bg-gray-50 transition-colors text-left"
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

        {/* Sidebar Footer User Info & Quick Logout */}
        <div className="p-3 bg-white border-t border-gray-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-8 h-8 bg-blue-700 text-white font-bold rounded-full flex items-center justify-center text-xs shrink-0 shadow-sm uppercase">
              {(user?.name || user?.email || 'V')[0]}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-gray-900 leading-unitless truncate">{user?.name || user?.email || 'Admin'}</p>
              <p className="text-xs text-gray-700 leading-unitless truncate">{roleLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Log out"
            aria-label="Log out"
            className="p-1.5 rounded text-rose-700 hover:bg-rose-50 border border-rose-200 shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </aside>
    </>
  );
}
