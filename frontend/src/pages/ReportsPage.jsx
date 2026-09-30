import React from 'react';
import { Calendar, Users, Clock, MessageSquare, Download } from 'lucide-react';

export default function ReportsPage() {
  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Reports</h2>
          <p className="text-xs text-slate-500">Hospital operational analytics and monthly summary reports.</p>
        </div>

        <button className="wp-button-secondary mt-2 sm:mt-0">
          <Download className="w-3.5 h-3.5" /> Export Summary PDF
        </button>
      </div>

      {/* 4 Simple Report Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="wp-card">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Appointments Report</p>
          <h3 className="text-xl font-bold text-slate-800 mt-1">1,240</h3>
          <p className="text-[11px] text-emerald-700 font-medium">94% Fulfillment Rate</p>
        </div>

        <div className="wp-card">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Patients Report</p>
          <h3 className="text-xl font-bold text-slate-800 mt-1">1,284</h3>
          <p className="text-[11px] text-blue-700 font-medium">+142 New Patients this month</p>
        </div>

        <div className="wp-card">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Follow-ups Report</p>
          <h3 className="text-xl font-bold text-slate-800 mt-1">450</h3>
          <p className="text-[11px] text-emerald-700 font-medium">88% Reminder response rate</p>
        </div>

        <div className="wp-card">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Messages Report</p>
          <h3 className="text-xl font-bold text-slate-800 mt-1">8,920</h3>
          <p className="text-[11px] text-slate-600 font-medium">WhatsApp Delivery Rate 99.2%</p>
        </div>
      </div>

      {/* 2 Simple Visual Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Chart 1: Appointments by Department */}
        <div className="wp-card space-y-3">
          <h3 className="font-bold text-slate-800 text-xs border-b border-slate-200 pb-2">Monthly Appointments by Department</h3>
          <div className="space-y-2 text-xs pt-1">
            {[
              { dept: 'Cardiology', count: 420, percent: 85 },
              { dept: 'General Medicine', count: 350, percent: 70 },
              { dept: 'Gynecology', count: 240, percent: 50 },
              { dept: 'Pediatrics', count: 180, percent: 38 },
              { dept: 'Neurology', count: 120, percent: 25 }
            ].map((d, i) => (
              <div key={i} className="flex items-center space-x-3">
                <span className="w-28 text-slate-600 font-semibold truncate">{d.dept}</span>
                <div className="flex-1 bg-slate-100 rounded-sm h-3 overflow-hidden border border-slate-200">
                  <div className="bg-[#2563eb] h-full" style={{ width: `${d.percent}%` }}></div>
                </div>
                <span className="font-mono text-[11px] text-slate-500 w-10 text-right">{d.count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Chart 2: Monthly Patient Registration Trend */}
        <div className="wp-card space-y-3">
          <h3 className="font-bold text-slate-800 text-xs border-b border-slate-200 pb-2">Monthly Patient Registration Trend</h3>
          <div className="flex items-end justify-between h-40 pt-4 px-2 border-b border-slate-200">
            {[
              { month: 'May', val: 65 },
              { month: 'Jun', val: 80 },
              { month: 'Jul', val: 95 },
              { month: 'Aug', val: 120 },
              { month: 'Sep', val: 142 }
            ].map((m, i) => (
              <div key={i} className="flex flex-col items-center flex-1 space-y-1">
                <span className="text-[10px] font-mono font-bold text-slate-600">{m.val}</span>
                <div className="w-8 bg-[#2563eb] rounded-t-sm" style={{ height: `${m.val * 0.8}px` }}></div>
                <span className="text-[10px] font-semibold text-slate-500">{m.month}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
