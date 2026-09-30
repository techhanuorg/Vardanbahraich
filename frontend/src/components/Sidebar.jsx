import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, Users, UserCheck, Calendar, Clock, 
  MessageSquare, Send, Upload, FileBarChart, Settings, ShieldCheck, Lock, HelpCircle
} from 'lucide-react';

export default function Sidebar() {
  const group1 = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
    { name: 'Patients', path: '/patients', icon: Users },
    { name: 'Doctors', path: '/doctors', icon: UserCheck },
    { name: 'Appointments', path: '/appointments', icon: Calendar },
    { name: 'Follow-ups', path: '/followups', icon: Clock }
  ];

  const group2 = [
    { name: 'Messages', path: '/messages', icon: MessageSquare },
    { name: 'Campaigns', path: '/campaigns', icon: Send },
    { name: 'Hospital FAQs', path: '/faqs', icon: HelpCircle }
  ];

  const group3 = [
    { name: 'Imports', path: '/imports', icon: Upload },
    { name: 'Reports', path: '/reports', icon: FileBarChart }
  ];

  const group4 = [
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
        {/* Group 1 */}
        <div className="space-y-0.5">
          {group1.map((item) => {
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

        <hr className="border-t border-[#e5e7eb] my-2" />

        {/* Group 2 */}
        <div className="space-y-0.5">
          {group2.map((item) => {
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

        <hr className="border-t border-[#e5e7eb] my-2" />

        {/* Group 3 */}
        <div className="space-y-0.5">
          {group3.map((item) => {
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

        <hr className="border-t border-[#e5e7eb] my-2" />

        {/* Group 4 */}
        <div className="space-y-0.5">
          {group4.map((item) => {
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
