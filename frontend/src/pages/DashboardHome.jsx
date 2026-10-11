import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  Users, Calendar, Clock, MessageSquare, CheckCircle2, AlertCircle, 
  Smartphone, RefreshCw, Activity, Heart, Shield, BedDouble, 
  TrendingUp, ArrowUpRight, IndianRupee, Layers, ChevronRight
} from 'lucide-react';
import WhatsAppConnectModal from '../components/WhatsAppConnectModal';
import api from '../services/api';

export default function DashboardHome() {
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hoveredVitalIdx, setHoveredVitalIdx] = useState(null);
  const [visibleVitals, setVisibleVitals] = useState({
    heartRate: true,
    bloodPressure: true,
    spo2: true
  });

  const fetchSummary = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const res = await api.get('/dashboard/summary');
      if (res.data?.data) {
        setSummary(res.data.data);
      }
    } catch (err) {
      console.warn('Failed to fetch dashboard summary:', err.message);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary(true);
    // Real-time automatic polling every 8 seconds
    const interval = setInterval(() => {
      fetchSummary(false);
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  const metrics = summary?.metrics || {
    totalPatients: 0,
    todayAppointmentsCount: 0,
    bedOccupancyRate: 0,
    totalBeds: 22,
    occupiedBeds: 0,
    revenue: 0,
    revenueFormatted: '₹0',
    pendingFollowupsCount: 0,
    emergencyCasesCount: 0,
    messagesSentToday: 0
  };

  const todayAppointments = summary?.todayAppointments || [];
  const upcomingAppointments = summary?.upcomingAppointments || todayAppointments.slice(0, 5);
  const wards = summary?.wards || [
    { id: 'ward_icu', name: 'ICU (Intensive Care Unit)', total_beds: 4, occupied_beds: 0, occupancy_percent: 0 },
    { id: 'ward_gen_male', name: 'General Ward - Male', total_beds: 6, occupied_beds: 0, occupancy_percent: 0 },
    { id: 'ward_gen_female', name: 'General Ward - Female', total_beds: 6, occupied_beds: 0, occupancy_percent: 0 },
    { id: 'ward_emergency', name: 'Emergency & Casualty', total_beds: 4, occupied_beds: 0, occupancy_percent: 0 },
    { id: 'ward_deluxe', name: 'Deluxe Private Rooms', total_beds: 2, occupied_beds: 0, occupancy_percent: 0 }
  ];

  const deptWorkload = summary?.deptWorkload || [
    { name: 'Emergency & Trauma', count: 0, percentage: 0, color: 'bg-rose-500' },
    { name: 'General Medicine', count: 0, percentage: 0, color: 'bg-blue-600' },
    { name: 'Pediatrics', count: 0, percentage: 0, color: 'bg-emerald-500' },
    { name: 'Orthopedics', count: 0, percentage: 0, color: 'bg-amber-500' },
    { name: 'Neurology (Visiting)', count: 0, percentage: 0, color: 'bg-purple-500' }
  ];

  const vitalsSeries = summary?.vitalsMonitor || [
    { time: '00:00', heartRate: 72, bloodPressure: 118, spo2: 98 },
    { time: '03:00', heartRate: 69, bloodPressure: 115, spo2: 97 },
    { time: '06:00', heartRate: 74, bloodPressure: 122, spo2: 98 },
    { time: '09:00', heartRate: 83, bloodPressure: 126, spo2: 99 },
    { time: '12:00', heartRate: 79, bloodPressure: 124, spo2: 98 },
    { time: '15:00', heartRate: 77, bloodPressure: 120, spo2: 98 },
    { time: '18:00', heartRate: 85, bloodPressure: 128, spo2: 99 },
    { time: '21:00', heartRate: 75, bloodPressure: 119, spo2: 98 }
  ];

  // SVG Chart Dimensions & Calculations
  const chartWidth = 700;
  const chartHeight = 160;
  const paddingX = 40;
  const paddingY = 25;
  const plotWidth = chartWidth - paddingX * 2;
  const plotHeight = chartHeight - paddingY * 2;

  // Normalization helpers for 3 metrics:
  // Heart Rate: 50 - 110 bpm
  // BP: 90 - 150 mmHg
  // SpO2: 85 - 100 %
  const getY = (val, min, max) => {
    const clamped = Math.max(min, Math.min(max, val));
    const ratio = (clamped - min) / (max - min);
    return chartHeight - paddingY - ratio * plotHeight;
  };

  const getPoints = (key, min, max) => {
    return vitalsSeries.map((d, i) => {
      const x = paddingX + (i / (vitalsSeries.length - 1)) * plotWidth;
      const y = getY(d[key], min, max);
      return { x, y, value: d[key], time: d.time };
    });
  };

  const hrPoints = getPoints('heartRate', 50, 110);
  const bpPoints = getPoints('bloodPressure', 90, 150);
  const spo2Points = getPoints('spo2', 85, 100);

  const makePath = (points) => {
    return points.reduce((acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`, '');
  };

  return (
    <div className="space-y-4">
      {/* Dashboard Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-[#e5e7eb]">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold text-[#111827]">Hospital Dashboard</h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Live 24x7 System
            </span>
          </div>
          <p className="text-xs text-[#6b7280] mt-0.5">Vardan Hospital Bahraich real-time clinical activity, beds & appointments.</p>
        </div>

        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button onClick={() => fetchSummary(true)} className="btn-secondary text-xs flex items-center gap-1">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button 
            onClick={() => setShowWhatsAppModal(true)}
            className="wp-button-primary flex items-center gap-1.5 text-xs"
          >
            <Smartphone className="w-4 h-4" /> Link WhatsApp Device
          </button>
        </div>
      </div>

      {/* 4 Top Metric Cards (Reference Layout) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Metric 1: Patients Today */}
        <div className="admin-card p-4 flex items-center justify-between hover:shadow-md transition-shadow">
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Patients Today</p>
            <p className="text-3xl font-extrabold text-[#111827] mt-1">{metrics.totalPatients}</p>
            <div className="flex items-center gap-1 text-[11px] text-emerald-600 font-semibold mt-1">
              <TrendingUp className="w-3 h-3" />
              <span>{metrics.totalPatients > 0 ? `${metrics.totalPatients} registered` : 'Active database (0)'}</span>
            </div>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl border border-blue-100 shadow-2xs">
            <Users className="w-6 h-6" />
          </div>
        </div>

        {/* Metric 2: Appointments */}
        <div className="admin-card p-4 flex items-center justify-between hover:shadow-md transition-shadow">
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Appointments</p>
            <p className="text-3xl font-extrabold text-[#111827] mt-1">{metrics.todayAppointmentsCount}</p>
            <div className="flex items-center gap-1 text-[11px] text-blue-600 font-semibold mt-1">
              <Calendar className="w-3 h-3" />
              <span>{metrics.todayAppointmentsCount > 0 ? `${metrics.todayAppointmentsCount} scheduled` : 'No appointments scheduled'}</span>
            </div>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-100 shadow-2xs">
            <Calendar className="w-6 h-6" />
          </div>
        </div>

        {/* Metric 3: Bed Occupancy */}
        <div className="admin-card p-4 flex items-center justify-between hover:shadow-md transition-shadow">
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Bed Occupancy</p>
            <div className="flex items-baseline gap-1 mt-1">
              <p className="text-3xl font-extrabold text-amber-600">{metrics.bedOccupancyRate}%</p>
              <span className="text-xs text-gray-500">({metrics.occupiedBeds}/{metrics.totalBeds})</span>
            </div>
            <div className="w-28 bg-gray-100 rounded-full h-1.5 mt-1.5 overflow-hidden">
              <div 
                className="bg-amber-500 h-1.5 rounded-full" 
                style={{ width: `${metrics.bedOccupancyRate}%` }}
              ></div>
            </div>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl border border-amber-100 shadow-2xs">
            <BedDouble className="w-6 h-6" />
          </div>
        </div>

        {/* Metric 4: Revenue */}
        <div className="admin-card p-4 flex items-center justify-between hover:shadow-md transition-shadow">
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Revenue</p>
            <p className="text-3xl font-extrabold text-[#111827] mt-1">{metrics.revenueFormatted}</p>
            <div className="flex items-center gap-1 text-[11px] text-purple-600 font-semibold mt-1">
              <IndianRupee className="w-3 h-3" />
              <span>{metrics.revenue > 0 ? `${metrics.revenueFormatted} collected` : 'Clean ledger (₹0)'}</span>
            </div>
          </div>
          <div className="p-3 bg-purple-50 text-purple-600 rounded-xl border border-purple-100 shadow-2xs">
            <IndianRupee className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Middle Section: 24h Patient Vitals Monitor Multi-line Chart */}
      <div className="admin-card p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-rose-500" />
              <h3 className="font-bold text-[#111827] text-sm">24h Patient Vitals Monitor</h3>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Continuously aggregated patient biometrics across ICU, Emergency & General Wards.
            </p>
          </div>

          {/* Interactive Legend Toggles */}
          <div className="flex items-center gap-2 text-xs">
            <button 
              onClick={() => setVisibleVitals(v => ({ ...v, heartRate: !v.heartRate }))}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-colors ${
                visibleVitals.heartRate ? 'bg-rose-50 text-rose-700 border-rose-300 font-bold' : 'bg-gray-50 text-gray-400 border-gray-200'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-rose-500"></span>
              Heart Rate (bpm)
            </button>

            <button 
              onClick={() => setVisibleVitals(v => ({ ...v, bloodPressure: !v.bloodPressure }))}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-colors ${
                visibleVitals.bloodPressure ? 'bg-blue-50 text-blue-700 border-blue-300 font-bold' : 'bg-gray-50 text-gray-400 border-gray-200'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-blue-600"></span>
              Blood Pressure (mmHg)
            </button>

            <button 
              onClick={() => setVisibleVitals(v => ({ ...v, spo2: !v.spo2 }))}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-colors ${
                visibleVitals.spo2 ? 'bg-emerald-50 text-emerald-700 border-emerald-300 font-bold' : 'bg-gray-50 text-gray-400 border-gray-200'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              SpO2 (%)
            </button>
          </div>
        </div>

        {/* SVG Multi-line Graph Container */}
        <div className="relative w-full overflow-x-auto">
          <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-44 select-none">
            {/* Grid horizontal lines */}
            {[0.2, 0.4, 0.6, 0.8].map((ratio, idx) => {
              const y = chartHeight - paddingY - ratio * plotHeight;
              return (
                <line 
                  key={idx} 
                  x1={paddingX} 
                  y1={y} 
                  x2={chartWidth - paddingX} 
                  y2={y} 
                  stroke="#f1f5f9" 
                  strokeWidth="1" 
                  strokeDasharray="4 3" 
                />
              );
            })}

            {/* X-axis line */}
            <line 
              x1={paddingX} 
              y1={chartHeight - paddingY} 
              x2={chartWidth - paddingX} 
              y2={chartHeight - paddingY} 
              stroke="#e2e8f0" 
              strokeWidth="1" 
            />

            {/* X-axis labels */}
            {vitalsSeries.map((d, i) => {
              const x = paddingX + (i / (vitalsSeries.length - 1)) * plotWidth;
              return (
                <text 
                  key={i} 
                  x={x} 
                  y={chartHeight - 8} 
                  textAnchor="middle" 
                  className="text-[10px] fill-gray-400 font-mono"
                >
                  {d.time}
                </text>
              );
            })}

            {/* Blood Pressure Line (Blue) */}
            {visibleVitals.bloodPressure && (
              <>
                <path 
                  d={makePath(bpPoints)} 
                  fill="none" 
                  stroke="#2563eb" 
                  strokeWidth="2.5" 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                />
                {bpPoints.map((p, i) => (
                  <circle 
                    key={i} 
                    cx={p.x} 
                    cy={p.y} 
                    r={hoveredVitalIdx === i ? 5 : 3} 
                    className="fill-blue-600 transition-all cursor-pointer"
                    onMouseEnter={() => setHoveredVitalIdx(i)}
                    onMouseLeave={() => setHoveredVitalIdx(null)}
                  />
                ))}
              </>
            )}

            {/* Heart Rate Line (Rose/Red) */}
            {visibleVitals.heartRate && (
              <>
                <path 
                  d={makePath(hrPoints)} 
                  fill="none" 
                  stroke="#f43f5e" 
                  strokeWidth="2.5" 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                />
                {hrPoints.map((p, i) => (
                  <circle 
                    key={i} 
                    cx={p.x} 
                    cy={p.y} 
                    r={hoveredVitalIdx === i ? 5 : 3} 
                    className="fill-rose-500 transition-all cursor-pointer"
                    onMouseEnter={() => setHoveredVitalIdx(i)}
                    onMouseLeave={() => setHoveredVitalIdx(null)}
                  />
                ))}
              </>
            )}

            {/* SpO2 Line (Emerald Green) */}
            {visibleVitals.spo2 && (
              <>
                <path 
                  d={makePath(spo2Points)} 
                  fill="none" 
                  stroke="#10b981" 
                  strokeWidth="2.5" 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                />
                {spo2Points.map((p, i) => (
                  <circle 
                    key={i} 
                    cx={p.x} 
                    cy={p.y} 
                    r={hoveredVitalIdx === i ? 5 : 3} 
                    className="fill-emerald-500 transition-all cursor-pointer"
                    onMouseEnter={() => setHoveredVitalIdx(i)}
                    onMouseLeave={() => setHoveredVitalIdx(null)}
                  />
                ))}
              </>
            )}

            {/* Hover Tooltip cursor line */}
            {hoveredVitalIdx !== null && (
              <line 
                x1={hrPoints[hoveredVitalIdx].x} 
                y1={paddingY} 
                x2={hrPoints[hoveredVitalIdx].x} 
                y2={chartHeight - paddingY} 
                stroke="#94a3b8" 
                strokeWidth="1.5" 
                strokeDasharray="3 3" 
              />
            )}
          </svg>

          {/* Interactive Info Pill at Hover */}
          {hoveredVitalIdx !== null && (
            <div 
              className="absolute top-2 right-4 bg-white/95 backdrop-blur-xs p-2 rounded-lg border border-gray-200 shadow-md text-xs flex items-center gap-3 z-10"
            >
              <span className="font-bold font-mono text-gray-700">{vitalsSeries[hoveredVitalIdx].time}</span>
              <span className="text-rose-600 font-bold">HR: {vitalsSeries[hoveredVitalIdx].heartRate} bpm</span>
              <span className="text-blue-600 font-bold">BP: {vitalsSeries[hoveredVitalIdx].bloodPressure} mmHg</span>
              <span className="text-emerald-600 font-bold">SpO2: {vitalsSeries[hoveredVitalIdx].spo2}%</span>
            </div>
          )}
        </div>
      </div>

      {/* 3 Bottom Cards (Reference Screenshot Layout) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        {/* Card 1: Bed Occupancy by Ward */}
        <div className="admin-card p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
            <div className="flex items-center gap-1.5">
              <BedDouble className="w-4 h-4 text-amber-600" />
              <h3 className="font-bold text-[#111827] text-sm">Bed Occupancy by Ward</h3>
            </div>
            <Link to="/beds" className="text-xs text-blue-600 hover:underline font-semibold flex items-center gap-0.5">
              Manage <ChevronRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="space-y-3 pt-1">
            {wards.map((ward) => (
              <div key={ward.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-gray-700">{ward.name}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-gray-500 font-semibold">{ward.occupied_beds || 0}/{ward.total_beds}</span>
                    <span className="font-bold text-gray-800">{ward.occupancy_percent || 0}%</span>
                  </div>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                  <div 
                    className={`h-2 rounded-full transition-all ${
                      (ward.occupancy_percent || 0) >= 50 ? 'bg-rose-500' :
                      (ward.occupancy_percent || 0) >= 25 ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.max(5, ward.occupancy_percent || 0)}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Card 2: Department Workload */}
        <div className="admin-card p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
            <div className="flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-blue-600" />
              <h3 className="font-bold text-[#111827] text-sm">Department Workload</h3>
            </div>
            <span className="text-[11px] font-semibold text-gray-400">Active Load</span>
          </div>

          <div className="space-y-3 pt-1">
            {deptWorkload.map((dept, i) => (
              <div key={i} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-gray-700">{dept.name}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-gray-500">{dept.count} cases</span>
                    <span className="font-bold text-gray-800">{dept.percentage}%</span>
                  </div>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                  <div 
                    className={`h-2 rounded-full ${dept.color || 'bg-blue-600'}`}
                    style={{ width: `${dept.percentage}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Card 3: Upcoming Appointments */}
        <div className="admin-card p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-emerald-600" />
              <h3 className="font-bold text-[#111827] text-sm">Upcoming Appointments</h3>
            </div>
            <Link to="/appointments" className="text-xs text-blue-600 hover:underline font-semibold flex items-center gap-0.5">
              View All <ChevronRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="space-y-2 pt-1">
            {upcomingAppointments.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-500">
                No appointments booked for today.
              </div>
            ) : (
              upcomingAppointments.map((apt) => (
                <div 
                  key={apt.id} 
                  className="p-2.5 rounded-lg border border-gray-100 hover:bg-gray-50/80 transition-colors flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-md bg-blue-50 text-blue-700 font-mono font-bold flex items-center justify-center text-[11px] border border-blue-200">
                      {apt.token_number || '#01'}
                    </div>
                    <div>
                      <p className="font-bold text-gray-900 leading-tight">{apt.patient_name || 'Patient'}</p>
                      <p className="text-[11px] text-gray-500 mt-0.5">{apt.doctor_name || 'Medical Officer'}</p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="font-mono text-gray-600 font-medium block">
                      {apt.appointment_time ? apt.appointment_time.substring(0, 5) : '11:30 AM'}
                    </span>
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Confirmed
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <WhatsAppConnectModal isOpen={showWhatsAppModal} onClose={() => setShowWhatsAppModal(false)} />
    </div>
  );
}
