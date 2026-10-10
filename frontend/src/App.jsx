import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Sidebar from './components/Sidebar';
import Header from './components/Header';

import DashboardHome from './pages/DashboardHome';
import PatientsPage from './pages/PatientsPage';
import PatientProfilePage from './pages/PatientProfilePage';
import DoctorsPage from './pages/DoctorsPage';
import AppointmentsPage from './pages/AppointmentsPage';
import BedsPage from './pages/BedsPage';
import EmergencyPage from './pages/EmergencyPage';
import LabPage from './pages/LabPage';
import RadiologyPage from './pages/RadiologyPage';
import BillingPage from './pages/BillingPage';
import ExpensesPage from './pages/ExpensesPage';
import StaffPage from './pages/StaffPage';
import FollowupsPage from './pages/FollowupsPage';
import ImportCenterPage from './pages/ImportCenterPage';
import CampaignsPage from './pages/CampaignsPage';
import GoogleSheetsPage from './pages/GoogleSheetsPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import FaqsPage from './pages/FaqsPage';
import SuperAdminPage from './pages/SuperAdminPage';

function DashboardLayout() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/" replace />;

  return (
    <div className="flex min-h-screen bg-[#f8fafc]">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <main className="p-5 flex-1 overflow-y-auto">
          <Routes>
            <Route path="/" element={<DashboardHome />} />
            <Route path="/dashboard" element={<DashboardHome />} />
            <Route path="/patients" element={<PatientsPage />} />
            <Route path="/patients/:id" element={<PatientProfilePage />} />
            <Route path="/doctors" element={<DoctorsPage />} />
            <Route path="/appointments" element={<AppointmentsPage />} />
            <Route path="/beds" element={<BedsPage />} />
            <Route path="/emergency" element={<EmergencyPage />} />
            <Route path="/lab" element={<LabPage />} />
            <Route path="/radiology" element={<RadiologyPage />} />
            <Route path="/billing" element={<BillingPage />} />
            <Route path="/expenses" element={<ExpensesPage />} />
            <Route path="/staff" element={<StaffPage />} />
            <Route path="/followups" element={<FollowupsPage />} />
            <Route path="/imports" element={<ImportCenterPage />} />
            <Route path="/campaigns" element={<CampaignsPage />} />
            <Route path="/google-sheets" element={<GoogleSheetsPage />} />
            <Route path="/faqs" element={<FaqsPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/super-admin" element={<SuperAdminPage />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <DashboardLayout />
      </AuthProvider>
    </BrowserRouter>
  );
}
