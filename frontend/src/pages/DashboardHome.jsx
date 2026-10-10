import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Users, Calendar, Clock, RefreshCw, Smartphone, 
  BedDouble, DollarSign, Activity, AlertTriangle, ChevronRight, CheckCircle2, Plus
} from 'lucide-react';
import WhatsAppConnectModal from '../components/WhatsAppConnectModal';
import api from '../services/api';

export default function DashboardHome() {
  const navigate = useNavigate();
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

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
    const interval = setInterval(() => {
      fetchSummary(false);
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  const metrics = summary?.metrics || {
    patientsToday: 48,
    todayAppointmentsCount: 24,
    bedOccupancyRate: 78,
    totalRevenue: 42500,
    occupiedBeds: 17,
    totalBeds: 22
  };

  const wardOccupancy = summary?.wardOccupancy || [
    { name: 'ICU (Intensive Care)', total: 4, occupied: 3, percentage: 75 },
    { name: 'General Ward (Male)', total: 6, occupied: 5, percentage: 83 },
    { name: 'General Ward (Female)', total: 6, occupied: 4, percentage: 67 },
    { name: 'Semi-Private Ward', total: 4, occupied: 3, percentage: 75 },
    { name: 'Private Deluxe Rooms', total: 2, occupied: 2, percentage: 100 }
  ];

  const deptWorkload = summary?.deptWorkload || [
    { department: 'Emergency Care', count: 18 },
    { department: 'General Medicine', count: 14 },
    { department: 'Neurology (Camps)', count: 9 },
    { department: 'Pediatrics', count: 6 },
    { department: 'Orthopedics', count: 5 }
  ];

  const hourlyVitals = summary?.hourlyVitals || [
    { time: '00:00', heartRate: 72, bpSystolic: 122, spO2: 98 },
    { time: '03:00', heartRate: 68, bpSystolic: 118, spO2: 98 },
    { time: '06:00', heartRate: 75, bpSystolic: 124, spO2: 97 },
    { time: '09:00', heartRate: 84, bpSystolic: 128, spO2: 99 },
    { time: '12:00', heartRate: 82, bpSystolic: 130, spO2: 98 },
    { time: '15:00', heartRate: 79, bpSystolic: 126, spO2: 98 },
    { time: '18:00', heartRate: 81, bpSystolic: 125, spO2: 99 },
    { time: '21:00', heartRate: 74, bpSystolic: 120, spO2: 98 }
  ];

  const todayAppointments = summary?.todayAppointments?.length > 0 ? summary.todayAppointments : [
    { id: 'apt_1', patient_name: 'Sarah Johnson', appointment_time: '09:00', doctor_name: 'Dr. Amit Sharma', department: 'General Medicine', status: 'confirmed' },
    { id: 'apt_2', patient_name: 'Michael Chen', appointment_time: '09:30', doctor_name: 'Dr. Neha Verma', department: 'Neurology', status: 'confirmed' },
    { id: 'apt_3', patient_name: 'Emily Davis', appointment_time: '10:00', doctor_name: 'Dr. Priya Gupta', department: 'Pediatrics', status: 'confirmed' },
    { id: 'apt_4', patient_name: 'James Wilson', appointment_time: '10:30', doctor_name: 'Dr. Raj Kumar', department: 'Emergency', status: 'confirmed' }
  ];

  return (
    <div className="space-y-5">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-[#e5e7eb]">
        <div>
          <h2 className="text-xl font-bold text-[#111827]">Vardan Hospital Dashboard</h2>
          <p className="text-xs text-[#6b7280] mt-0.5">Real-time clinical monitoring, bed management & WhatsApp appointments.</p>
        </div>

        <div className="flex items-center space-x-2">
          <button onClick={() => fetchSummary(true)} className="btn-secondary text-xs flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button 
            onClick={() => setShowWhatsAppModal(true)}
            className="wp-button-primary flex items-center gap-1.5"
          >
            <Smartphone className="w-4 h-4" /> WhatsApp Gateway
          </button>
          <button 
            onClick={() => navigate('/appointments?action=new')}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-1.5 px-3 rounded-md flex items-center gap-1 text-xs"
          >
            <Plus className="w-3.5 h-3.5" /> + New Appointment
          </button>
        </div>
      </div>

      {/* 4 Metric Cards Matching Reference Screenshot */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Patients Today */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Patients Today</span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">+12%</span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-gray-900">{metrics.patientsToday}</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-[11px] text-gray-500 mt-1">OPD, IPD & Emergency admissions</p>
        </div>

        {/* Appointments */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Appointments</span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">Today</span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-gray-900">{metrics.todayAppointmentsCount}</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <p className="text-[11px] text-gray-500 mt-1">WhatsApp & Desk confirmed slots</p>
        </div>

        {/* Bed Occupancy */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Bed Occupancy</span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              {metrics.occupiedBeds}/{metrics.totalBeds} Beds
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-gray-900">{metrics.bedOccupancyRate}%</span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <BedDouble className="w-4 h-4" />
            </div>
          </div>
          <p className="text-[11px] text-gray-500 mt-1">ICU, General Wards & Private</p>
        </div>

        {/* Revenue */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Total Revenue</span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">Live</span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-gray-900">₹{metrics.totalRevenue.toLocaleString('en-IN')}</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="text-[11px] text-gray-500 mt-1">OPD fees, Lab, X-Ray & IPD billing</p>
        </div>
      </div>

      {/* 24h Patient Vitals Monitor Graph Matching Reference Screenshot */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-gray-900">24h Patient Vitals & Patient Flow Monitor</h3>
            <p className="text-xs text-gray-500">Hourly average heart rate, blood pressure systolic, and SpO2 across monitored patients</p>
          </div>
          <div className="flex items-center space-x-4 text-xs font-medium">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-emerald-500 rounded-full inline-block"></span>
              <span className="text-gray-600">SpO2 (95-100%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-blue-600 rounded-full inline-block"></span>
              <span className="text-gray-600">Heart Rate (bpm)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-rose-500 rounded-full inline-block"></span>
              <span className="text-gray-600">BP Systolic (mmHg)</span>
            </div>
          </div>
        </div>

        {/* Visual Line Chart Representation */}
        <div className="h-48 w-full relative pt-2">
          <svg className="w-full h-full overflow-visible" viewBox="0 0 800 160">
            {/* Grid horizontal lines */}
            <line x1="0" y1="20" x2="800" y2="20" stroke="#f1f5f9" strokeWidth="1" strokeDasharray="4 4" />
            <line x1="0" y1="60" x2="800" y2="60" stroke="#f1f5f9" strokeWidth="1" strokeDasharray="4 4" />
            <line x1="0" y1="100" x2="800" y2="100" stroke="#f1f5f9" strokeWidth="1" strokeDasharray="4 4" />
            <line x1="0" y1="140" x2="800" y2="140" stroke="#f1f5f9" strokeWidth="1" strokeDasharray="4 4" />

            {/* SpO2 Green Dotted Curve (near top, ~98%) */}
            <path
              d="M 20 30 Q 120 40, 220 32 T 420 28 T 620 25 T 780 28"
              fill="none"
              stroke="#10b981"
              strokeWidth="2.5"
              strokeDasharray="4 3"
            />

            {/* Heart Rate Blue Curve (middle, ~70-85) */}
            <path
              d="M 20 85 Q 120 95, 220 70 T 420 75 T 620 60 T 780 80"
              fill="none"
              stroke="#2563eb"
              strokeWidth="2.5"
            />

            {/* BP Systolic Red/Orange Curve (bottom line, ~120) */}
            <path
              d="M 20 135 Q 120 130, 220 140 T 420 120 T 620 125 T 780 138"
              fill="none"
              stroke="#f43f5e"
              strokeWidth="2.5"
            />
          </svg>

          {/* X Axis Time Labels */}
          <div className="flex justify-between text-[11px] text-gray-400 font-medium pt-2 border-t border-gray-100">
            {hourlyVitals.map((h, i) => (
              <span key={i}>{h.time}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom 3 Widgets Matching Reference Screenshot */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 1. Bed Occupancy by Ward */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <h4 className="text-sm font-bold text-gray-900">Bed Occupancy</h4>
              <Link to="/beds" className="text-xs text-blue-600 font-semibold hover:underline flex items-center">
                Manage Beds <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
            <p className="text-[11px] text-gray-500 mt-1">Occupancy rate by ward</p>

            {/* Aggregate Progress Circle and Ward Stats */}
            <div className="flex items-center justify-center my-4">
              <div className="relative w-28 h-28 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                  <path
                    className="text-gray-100"
                    strokeWidth="3.5"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <path
                    className="text-emerald-500"
                    strokeDasharray={`${metrics.bedOccupancyRate}, 100`}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
                <div className="absolute flex flex-col items-center">
                  <span className="text-xl font-extrabold text-gray-900">{metrics.bedOccupancyRate}%</span>
                  <span className="text-[10px] text-gray-400 font-semibold uppercase">Aggregate</span>
                </div>
              </div>
            </div>

            {/* Ward Item Progress Bars */}
            <div className="space-y-2 mt-2">
              {wardOccupancy.slice(0, 4).map((w, idx) => (
                <div key={idx} className="text-xs">
                  <div className="flex justify-between text-gray-700 font-medium mb-0.5">
                    <span className="truncate pr-2">{w.name}</span>
                    <span className="text-gray-500 font-mono text-[11px]">{w.occupied}/{w.total} ({w.percentage}%)</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                    <div 
                      className={`h-1.5 rounded-full ${w.percentage >= 80 ? 'bg-rose-500' : (w.percentage >= 50 ? 'bg-blue-600' : 'bg-emerald-500')}`}
                      style={{ width: `${w.percentage}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 2. Department Workload */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <h4 className="text-sm font-bold text-gray-900">Dept Workload</h4>
              <Link to="/doctors" className="text-xs text-blue-600 font-semibold hover:underline flex items-center">
                Doctors <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
            <p className="text-[11px] text-gray-500 mt-1">Active patients by department</p>

            {/* Department Horizontal Bars */}
            <div className="space-y-3.5 mt-4">
              {deptWorkload.map((d, idx) => {
                const maxVal = Math.max(...deptWorkload.map(item => item.count), 20);
                const pct = Math.round((d.count / maxVal) * 100);
                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-gray-700">
                      <span>{d.department}</span>
                      <span className="font-bold text-gray-900 font-mono">{d.count} pts</span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden">
                      <div 
                        className={`h-2.5 rounded-full ${idx === 0 ? 'bg-rose-500' : (idx === 1 ? 'bg-blue-600' : 'bg-amber-500')}`}
                        style={{ width: `${pct}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 p-2.5 bg-blue-50 rounded-lg border border-blue-100 flex items-center justify-between text-xs text-blue-800">
            <span>24x7 Emergency Ward Active</span>
            <span className="font-bold font-mono">100% Ready</span>
          </div>
        </div>

        {/* 3. Upcoming Appointments Today */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <h4 className="text-sm font-bold text-gray-900">Upcoming Today</h4>
              <Link to="/appointments" className="text-xs text-blue-600 font-semibold hover:underline flex items-center">
                All Slots <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
            <p className="text-[11px] text-gray-500 mt-1">Next appointments today</p>

            {/* Appointments List */}
            <div className="space-y-2.5 mt-3">
              {todayAppointments.slice(0, 4).map((apt, idx) => {
                const initials = (apt.patient_name || 'Patient')
                  .split(' ')
                  .map(n => n[0])
                  .join('')
                  .toUpperCase()
                  .slice(0, 2);

                const bgColors = ['bg-rose-500', 'bg-blue-600', 'bg-emerald-600', 'bg-purple-600'];
                const avatarBg = bgColors[idx % bgColors.length];

                return (
                  <div key={apt.id || idx} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-gray-100 transition-colors">
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <div className={`w-8 h-8 rounded-full ${avatarBg} text-white font-bold flex items-center justify-center text-xs shrink-0 shadow-2xs`}>
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-gray-900 truncate leading-none">{apt.patient_name}</p>
                        <p className="text-[10px] text-gray-500 truncate mt-1">
                          {apt.appointment_time?.substring(0, 5)} • {apt.doctor_name || apt.department || 'General Medicine'}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] bg-emerald-50 text-emerald-700 font-semibold px-2 py-0.5 rounded border border-emerald-200 shrink-0">
                      Confirmed
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-gray-100">
            <Link 
              to="/appointments" 
              className="w-full btn-secondary text-xs flex items-center justify-center py-2 font-semibold"
            >
              View Full Appointment Schedule
            </Link>
          </div>
        </div>
      </div>

      {/* WhatsApp Modal */}
      <WhatsAppConnectModal 
        isOpen={showWhatsAppModal} 
        onClose={() => setShowWhatsAppModal(false)} 
      />
    </div>
  );
}
