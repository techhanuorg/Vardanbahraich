import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  Users, Calendar, Clock, 
  RefreshCw, Activity, BedDouble, 
  TrendingUp, TrendingDown, IndianRupee, Layers, ChevronRight,
  Wallet, Check, Star, AlertTriangle, Phone
} from 'lucide-react';
import api from '../services/api';
import { getISTDateString } from '../utils/istDate';
import { useAuth } from '../context/AuthContext';
import LazySection from '../components/LazySection';

export default function DashboardHome() {
  const { canAction } = useAuth();
  const showFinancialProfit = canAction('view_profit');
  const [summary, setSummary] = useState(null);
  const [feedbackAlerts, setFeedbackAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hoveredVitalIdx, setHoveredVitalIdx] = useState(null);
  const [visibleVitals, setVisibleVitals] = useState({
    heartRate: true,
    bloodPressure: true,
    spo2: true
  });

  const [selectedDateFilter, setSelectedDateFilter] = useState('today'); // 'today' | 'yesterday' | 'custom'
  const [customDate, setCustomDate] = useState(() => getISTDateString(0));

  const fetchSummary = async (showLoading = false, filterMode = null, specificDate = null) => {
    if (showLoading) setLoading(true);
    const mode = filterMode !== null ? filterMode : selectedDateFilter;
    const dateVal = specificDate !== null ? specificDate : customDate;
    
    let url = '/dashboard/summary';
    if (mode === 'yesterday') {
      url += `?date=${getISTDateString(-1)}`;
    } else if (mode === 'custom' && dateVal) {
      url += `?date=${dateVal}`;
    }

    try {
      const [res, fbRes] = await Promise.all([
        api.get(url),
        api.get('/feedback?status=pending_callback').catch(() => ({ data: { data: [] } }))
      ]);
      if (res.data?.data) {
        setSummary(res.data.data);
      }
      if (Array.isArray(fbRes.data?.data)) {
        setFeedbackAlerts(fbRes.data.data);
      }
    } catch (err) {
      console.warn('Failed to fetch dashboard summary:', err.message);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const handleSelectDateFilter = (mode) => {
    setSelectedDateFilter(mode);
    fetchSummary(true, mode, customDate);
  };

  const handleCustomDateChange = (val) => {
    setCustomDate(val);
    setSelectedDateFilter('custom');
    fetchSummary(true, 'custom', val);
  };

  const handleResolveFeedback = async (id) => {
    try {
      await api.put(`/feedback/${id}/resolve`);
      setFeedbackAlerts((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      alert(err.response?.data?.message || 'Could not resolve feedback alert');
    }
  };

  useEffect(() => {
    fetchSummary(true);
    // Real-time automatic polling every 12 seconds
    const interval = setInterval(() => {
      fetchSummary(false);
    }, 12000);
    return () => clearInterval(interval);
  }, []);

  const metrics = summary?.metrics || {
    totalPatients: 0,
    newPatientsCount: 0,
    todayAppointmentsCount: 0,
    bedOccupancyRate: 0,
    totalBeds: 22,
    occupiedBeds: 0,
    revenue: 0,
    revenueFormatted: '₹0',
    expense: 0,
    expenseFormatted: '₹0',
    netProfit: 0,
    netProfitFormatted: '₹0',
    totalBilled: 0,
    totalOutstanding: 0,
    selectedDate: 'Today',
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
  const chartHeight = 172;
  const paddingX = 54;
  const paddingY = 24;
  const plotWidth = chartWidth - paddingX * 2;
  const plotHeight = chartHeight - paddingY * 2;

  const activeMetricConfigs = [
    visibleVitals.heartRate && { key: 'heartRate', min: 50, max: 110, unit: 'bpm' },
    visibleVitals.bloodPressure && { key: 'bloodPressure', min: 90, max: 150, unit: 'mmHg' },
    visibleVitals.spo2 && { key: 'spo2', min: 85, max: 100, unit: '%' }
  ].filter(Boolean);
  const singleMetric = activeMetricConfigs.length === 1 ? activeMetricConfigs[0] : null;
  const yAxisTicks = [0, 0.25, 0.5, 0.75, 1];
  const formatYAxisTick = (ratio) => {
    if (singleMetric) {
      const val = Math.round(singleMetric.min + ratio * (singleMetric.max - singleMetric.min));
      return `${val}${singleMetric.unit === '%' ? '%' : ''}`;
    }
    return `${Math.round(ratio * 100)}%`;
  };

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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 leading-unitless">Hospital Overview</h2>
            <span className="badge badge-success text-xs">Live 24x7</span>
          </div>
          <p className="text-xs text-slate-600 mt-1 leading-unitless">Daily patient flow, ward occupancy, and clinic collections.</p>
        </div>

        <div className="flex items-center space-x-2">
          <button type="button" onClick={() => fetchSummary(true)} disabled={loading} className="btn-secondary text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Inline Date Filter Toolbar (No unnecessary box wrapper) */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="w-4 h-4 text-[#0f4c81]" aria-hidden="true" />
          <span className="text-xs font-semibold text-slate-700">Activity Date:</span>
          <span className="text-xs font-bold text-[#0f4c81] bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded">
            {metrics.selectedDate || 'Today'}
          </span>
          <span className="text-xs text-slate-600 hidden md:inline">
            • Persistent local ledger
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md bg-slate-100 p-0.5 border border-slate-200" role="group" aria-label="Quick date filters">
            <button
              type="button"
              onClick={() => handleSelectDateFilter('today')}
              className={`px-3 py-1 text-xs font-semibold rounded transition-colors ${
                selectedDateFilter === 'today'
                  ? 'bg-white text-[#0f4c81] shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => handleSelectDateFilter('yesterday')}
              className={`px-3 py-1 text-xs font-semibold rounded transition-colors ${
                selectedDateFilter === 'yesterday'
                  ? 'bg-white text-[#0f4c81] shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Yesterday
            </button>
          </div>
          <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
            <label htmlFor="dashboard-custom-date" className="text-xs text-slate-700 font-medium">Custom:</label>
            <input
              id="dashboard-custom-date"
              type="date"
              value={customDate}
              onChange={(e) => handleCustomDateChange(e.target.value)}
              className="admin-input w-auto py-1 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Unified Clinical & Financial Stat Strip (Avoids 6 separate card boxes) */}
      <div className="stat-strip grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 uppercase tracking-wider">
            <span>Patients</span>
            <Users className="w-4 h-4 text-[#0f4c81]" aria-hidden="true" />
          </div>
          <div className="mt-2">
            <p className="text-xl font-bold text-slate-900">{metrics.totalPatients}</p>
            <p className="text-xs text-[#0f766e] font-medium mt-1">
              {metrics.totalPatients > 0 ? `${metrics.totalPatients} registered` : 'Patient directory'}
            </p>
          </div>
        </div>

        <div className="p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 uppercase tracking-wider">
            <span>OPD Tokens</span>
            <Calendar className="w-4 h-4 text-[#0f766e]" aria-hidden="true" />
          </div>
          <div className="mt-2">
            <p className="text-xl font-bold text-slate-900">{metrics.todayAppointmentsCount}</p>
            <p className="text-xs text-slate-600 font-medium mt-1">
              {metrics.todayAppointmentsCount > 0 ? `${metrics.selectedDate || 'Today'}` : 'None scheduled'}
            </p>
          </div>
        </div>

        <div className="p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 uppercase tracking-wider">
            <span>Bed Occupancy</span>
            <BedDouble className="w-4 h-4 text-amber-700" aria-hidden="true" />
          </div>
          <div className="mt-2">
            <div className="flex items-baseline gap-1.5">
              <p className="text-xl font-bold text-slate-900">{metrics.bedOccupancyRate}%</p>
              <span className="text-xs text-slate-600">({metrics.occupiedBeds}/{metrics.totalBeds})</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
              <div className="bg-[#0f4c81] h-1.5 rounded-full" style={{ width: `${metrics.bedOccupancyRate}%` }} />
            </div>
          </div>
        </div>

        <div className="p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 uppercase tracking-wider">
            <span>Revenue</span>
            <IndianRupee className="w-4 h-4 text-[#0f4c81]" aria-hidden="true" />
          </div>
          <div className="mt-2">
            <p className="text-xl font-bold text-slate-900">{metrics.revenueFormatted}</p>
            <p className="text-xs text-slate-600 font-medium mt-1">
              {metrics.revenue > 0 ? 'Realized collections' : 'No collections'}
            </p>
          </div>
        </div>

        {showFinancialProfit && (
          <>
            <div className="p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <span>Expenses</span>
                <Wallet className="w-4 h-4 text-rose-700" aria-hidden="true" />
              </div>
              <div className="mt-2">
                <p className="text-xl font-bold text-rose-800">{metrics.expenseFormatted}</p>
                <p className="text-xs text-slate-600 font-medium mt-1">
                  {metrics.expense > 0 ? 'Operational outflow' : 'Zero outflow'}
                </p>
              </div>
            </div>

            <div className="p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <span>Net Balance</span>
                {metrics.netProfit >= 0 ? (
                  <TrendingUp className="w-4 h-4 text-[#0f766e]" aria-hidden="true" />
                ) : (
                  <TrendingDown className="w-4 h-4 text-rose-700" aria-hidden="true" />
                )}
              </div>
              <div className="mt-2">
                <p className={`text-xl font-bold ${metrics.netProfit >= 0 ? 'text-[#0f766e]' : 'text-rose-800'}`}>
                  {metrics.netProfitFormatted}
                </p>
                <p className="text-xs text-slate-600 font-medium mt-1">Revenue minus Expenses</p>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Middle Section: 24h Patient Vitals Monitor Multi-line Chart */}
      <div className="admin-card p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-rose-800" aria-hidden="true" />
              <h3 className="font-bold text-gray-900 text-sm">24h Patient Vitals Monitor</h3>
            </div>
            <p className="text-xs text-gray-700 mt-0.5 leading-unitless">
              {singleMetric
                ? `Showing ${singleMetric.key === 'heartRate' ? 'Heart Rate' : singleMetric.key === 'bloodPressure' ? 'Blood Pressure' : 'SpO2'} (${singleMetric.min}–${singleMetric.max} ${singleMetric.unit}) across `
                : 'Normalized 0–100% scale (HR: 50–110 bpm, BP: 90–150 mmHg, SpO2: 85–100%) across '}
              <abbr title="Intensive Care Unit" className="no-underline">ICU</abbr>, Emergency &amp; General Wards.
            </p>
          </div>

          {/* Interactive Legend Toggles (checkbox-style indicators, non-CTA styling) */}
          <div className="flex flex-wrap items-center gap-2 text-xs" role="group" aria-label="Toggle vitals series">
            <button
              type="button"
              aria-pressed={visibleVitals.heartRate}
              onClick={() => setVisibleVitals(v => ({ ...v, heartRate: !v.heartRate }))}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded transition-colors hover:bg-gray-100 ${
                visibleVitals.heartRate ? 'text-gray-900 font-semibold' : 'text-gray-600 opacity-60 line-through'
              }`}
            >
              <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${
                visibleVitals.heartRate ? 'bg-rose-600 border-rose-600 text-white' : 'bg-white border-gray-400'
              }`} aria-hidden="true">
                {visibleVitals.heartRate && <Check className="w-2.5 h-2.5" />}
              </span>
              Heart Rate (bpm)
            </button>

            <button
              type="button"
              aria-pressed={visibleVitals.bloodPressure}
              onClick={() => setVisibleVitals(v => ({ ...v, bloodPressure: !v.bloodPressure }))}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded transition-colors hover:bg-gray-100 ${
                visibleVitals.bloodPressure ? 'text-gray-900 font-semibold' : 'text-gray-600 opacity-60 line-through'
              }`}
            >
              <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${
                visibleVitals.bloodPressure ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-gray-400'
              }`} aria-hidden="true">
                {visibleVitals.bloodPressure && <Check className="w-2.5 h-2.5" />}
              </span>
              Blood Pressure (mmHg)
            </button>

            <button
              type="button"
              aria-pressed={visibleVitals.spo2}
              onClick={() => setVisibleVitals(v => ({ ...v, spo2: !v.spo2 }))}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded transition-colors hover:bg-gray-100 ${
                visibleVitals.spo2 ? 'text-gray-900 font-semibold' : 'text-gray-600 opacity-60 line-through'
              }`}
            >
              <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${
                visibleVitals.spo2 ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-gray-400'
              }`} aria-hidden="true">
                {visibleVitals.spo2 && <Check className="w-2.5 h-2.5" />}
              </span>
              SpO2 (%)
            </button>
          </div>
        </div>

        {/* SVG Multi-line Graph Container */}
        <div className="relative w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full h-48 select-none bg-white"
            role="img"
            aria-label="24-hour patient vitals monitor chart"
          >
            <rect x="0" y="0" width={chartWidth} height={chartHeight} fill="#ffffff" />
            {/* Grid horizontal lines & Y-axis labels */}
            {yAxisTicks.map((ratio, idx) => {
              const y = chartHeight - paddingY - ratio * plotHeight;
              return (
                <g key={idx}>
                  <line
                    x1={paddingX}
                    y1={y}
                    x2={chartWidth - paddingX}
                    y2={y}
                    stroke={ratio === 0 ? '#cbd5e1' : '#f1f5f9'}
                    strokeWidth="1"
                    strokeDasharray={ratio === 0 ? undefined : '4 3'}
                  />
                  <text
                    x={paddingX - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="#374151"
                    className="text-xs font-mono"
                  >
                    {formatYAxisTick(ratio)}
                  </text>
                </g>
              );
            })}

            {/* Y-axis line */}
            <line
              x1={paddingX}
              y1={paddingY}
              x2={paddingX}
              y2={chartHeight - paddingY}
              stroke="#cbd5e1"
              strokeWidth="1"
            />

            {/* X-axis labels */}
            {vitalsSeries.map((d, i) => {
              const x = paddingX + (i / (vitalsSeries.length - 1)) * plotWidth;
              return (
                <text
                  key={i}
                  x={x}
                  y={chartHeight - 6}
                  textAnchor="middle"
                  fill="#374151"
                  className="text-xs font-mono"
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
              className="absolute top-2 right-4 bg-white/95 p-2 rounded-lg border border-gray-200 shadow-md text-xs flex items-center gap-3 z-10"
            >
              <span className="font-bold font-mono text-gray-700">{vitalsSeries[hoveredVitalIdx].time}</span>
              <span className="text-rose-700 font-bold">HR: {vitalsSeries[hoveredVitalIdx].heartRate} bpm</span>
              <span className="text-blue-700 font-bold">BP: {vitalsSeries[hoveredVitalIdx].bloodPressure} mmHg</span>
              <span className="text-emerald-700 font-bold">SpO2: {vitalsSeries[hoveredVitalIdx].spo2}%</span>
            </div>
          )}
        </div>
      </div>

      {/* Below-the-fold Ward Occupancy, Department Workload & Upcoming Appointments */}
      <LazySection minHeight={260}>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Bed Occupancy by Ward */}
        <div className="admin-card p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
            <div className="flex items-center gap-1.5">
              <BedDouble className="w-4 h-4 text-amber-800" aria-hidden="true" />
              <h3 className="font-bold text-gray-900 text-sm">Bed Occupancy by Ward</h3>
            </div>
            <Link to="/beds" className="text-xs text-blue-800 hover:underline font-semibold flex items-center gap-0.5">
              Manage <span className="sr-only">bed occupancy by ward</span> <ChevronRight className="w-3 h-3" aria-hidden="true" />
            </Link>
          </div>

          <div className="space-y-3 pt-1">
            {wards.map((ward) => (
              <div key={ward.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-gray-700">{ward.name}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-gray-700 font-semibold">{ward.occupied_beds || 0}/{ward.total_beds}</span>
                    <span className="font-bold text-gray-900">{ward.occupancy_percent || 0}%</span>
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
              <Layers className="w-4 h-4 text-blue-800" aria-hidden="true" />
              <h3 className="font-bold text-gray-900 text-sm">Department Workload</h3>
            </div>
            <span className="text-xs font-semibold text-gray-700">Active Load</span>
          </div>

          <div className="space-y-3 pt-1">
            {deptWorkload.map((dept, i) => (
              <div key={i} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-gray-700">{dept.name}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-gray-700">{dept.count} cases</span>
                    <span className="font-bold text-gray-900">{dept.percentage}%</span>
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
              <Calendar className="w-4 h-4 text-emerald-800" aria-hidden="true" />
              <h3 className="font-bold text-gray-900 text-sm">Upcoming Appointments</h3>
            </div>
            <Link to="/appointments" className="text-xs text-blue-800 hover:underline font-semibold flex items-center gap-0.5">
              View All <span className="sr-only">upcoming appointments</span> <ChevronRight className="w-3 h-3" aria-hidden="true" />
            </Link>
          </div>

          <div className="space-y-2 pt-1">
            {upcomingAppointments.length === 0 ? (
              <div className="py-4 text-left text-xs text-slate-600">
                No appointments scheduled for today.
              </div>
            ) : (
              upcomingAppointments.map((apt) => (
                <div 
                  key={apt.id} 
                  className="p-2.5 rounded-lg border border-gray-100 hover:bg-gray-50 transition-colors flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-md bg-blue-50 text-blue-800 font-mono font-bold flex items-center justify-center text-xs border border-blue-200">
                      {apt.token_number || '#01'}
                    </div>
                    <div>
                      <p className="font-bold text-gray-900 leading-unitless">{apt.patient_name || 'Patient'}</p>
                      <p className="text-xs text-gray-700 mt-0.5">{apt.doctor_name || 'Medical Officer'}</p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="font-mono text-gray-700 font-medium block">
                      {apt.appointment_time ? apt.appointment_time.substring(0, 5) : '11:30 AM'}
                    </span>
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      Confirmed
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Patient Feedback Alerts (Review Shield 1-3 Low Ratings) */}
      <div className="admin-card p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-rose-700" aria-hidden="true" />
            <h3 className="font-bold text-gray-900 text-sm">Patient Feedback Alerts (Callback Needed)</h3>
          </div>
          <span className="badge badge-danger">{feedbackAlerts.length} Pending</span>
        </div>

        {feedbackAlerts.length === 0 ? (
          <p className="text-xs text-slate-600 text-left">
            No unresolved low-rating (1–3 star) patient feedback alerts at this moment.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 text-xs">
            {feedbackAlerts.map((fb) => (
              <div key={fb.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5 text-left">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{fb.patient_name || 'Patient'}</span>
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 font-bold">
                      <Star className="w-3 h-3 fill-rose-600 text-rose-600" /> {fb.rating}/5
                    </span>
                    {fb.doctor_name && <span className="text-slate-600">• {fb.doctor_name}</span>}
                  </div>
                  <p className="text-slate-600 flex items-center gap-1.5">
                    <Phone className="w-3 h-3 text-[#0f4c81]" />
                    <span className="font-mono font-semibold">{fb.phone}</span>
                    {fb.comment && <span>• &quot;{fb.comment}&quot;</span>}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleResolveFeedback(fb.id)}
                  className="btn-secondary py-1 px-2.5 text-xs text-[#0f766e]"
                >
                  <Check className="w-3.5 h-3.5" /> Mark Resolved
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      </LazySection>
    </div>
  );
}
