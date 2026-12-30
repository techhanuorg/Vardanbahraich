import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Stethoscope, Users, BedDouble, MessageSquare, FlaskConical, Pill, CreditCard, LifeBuoy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { canAccessPath, ROLES } from '../utils/rbac';

export default function MobileBottomNav() {
  const { role } = useAuth();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // Hide mobile bottom bar while typing inside mobile forms so submit/save buttons remain clear above keyboard
  useEffect(() => {
    const isInput = (el) =>
      el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
    const onFocusIn = (e) => {
      if (typeof window !== 'undefined' && window.innerWidth < 768 && isInput(e.target)) {
        setKeyboardOpen(true);
      }
    };
    const onFocusOut = () => {
      setTimeout(() => {
        if (typeof document !== 'undefined' && !isInput(document.activeElement)) {
          setKeyboardOpen(false);
        }
      }, 120);
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  if (keyboardOpen) return null;

  let tabs = [
    { name: 'Home', path: '/', icon: LayoutDashboard },
    { name: 'OPD', path: '/opd', icon: Stethoscope },
    { name: 'Patients', path: '/patients', icon: Users },
    { name: 'IPD', path: '/ipd', icon: BedDouble },
    { name: 'Inbox', path: '/messages', icon: MessageSquare }
  ];

  if (role === ROLES.LAB_TECH) {
    tabs = [
      { name: 'Lab & X-Ray', path: '/lab-radiology', icon: FlaskConical },
      { name: 'Help Desk', path: '/help-desk', icon: LifeBuoy }
    ];
  } else if (role === ROLES.PHARMACIST) {
    tabs = [
      { name: 'Pharmacy', path: '/pharmacy', icon: Pill },
      { name: 'Billing', path: '/billing', icon: CreditCard },
      { name: 'OPD Rx', path: '/opd', icon: Stethoscope },
      { name: 'Patients', path: '/patients', icon: Users },
      { name: 'Home', path: '/', icon: LayoutDashboard }
    ];
  } else {
    tabs = tabs.filter((t) => canAccessPath(role, t.path));
    if (tabs.length < 4 && canAccessPath(role, '/lab-radiology')) {
      tabs.push({ name: 'Lab', path: '/lab-radiology', icon: FlaskConical });
    }
  }

  return (
    <nav
      aria-label="Mobile bottom quick navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-slate-900 border-t border-slate-200 flex items-center justify-around px-2 py-1.5 shadow-[0_-2px_8px_rgba(15,23,42,0.06)]"
    >
      {tabs.slice(0, 5).map((tab) => {
        const Icon = tab.icon;
        return (
          <NavLink
            key={tab.path}
            to={tab.path}
            end={tab.path === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center py-1 px-2 rounded-md min-w-[54px] text-[11px] font-semibold leading-tight transition-all duration-150 active:scale-95 ${
                isActive
                  ? 'text-[#0f4c81] bg-slate-100 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`
            }
          >
            <Icon className="w-4 h-4 mb-0.5" aria-hidden="true" />
            <span>{tab.name}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
