import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import LoginPage from './pages/LoginPage';

import DashboardHome from './pages/DashboardHome';
import OpdPage from './pages/OpdPage';
import IpdPage from './pages/IpdPage';
import EpdPage from './pages/EpdPage';
import PatientsPage from './pages/PatientsPage';
import PatientProfilePage from './pages/PatientProfilePage';
import DoctorsPage from './pages/DoctorsPage';
import AppointmentsPage from './pages/AppointmentsPage';
import FollowupsPage from './pages/FollowupsPage';
import BedManagementPage from './pages/BedManagementPage';
import EmergencyPage from './pages/EmergencyPage';
import BillingPage from './pages/BillingPage';
import LabRadiologyPage from './pages/LabRadiologyPage';
import ExpensesPage from './pages/ExpensesPage';
import StaffPage from './pages/StaffPage';
import ImportCenterPage from './pages/ImportCenterPage';
import MessagesPage from './pages/MessagesPage';
import CampaignsPage from './pages/CampaignsPage';
import GoogleSheetsPage from './pages/GoogleSheetsPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import FaqsPage from './pages/FaqsPage';
import HelpDeskPage from './pages/HelpDeskPage';

function DashboardLayout() {
  const { user } = useAuth();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  if (!user) return <LoginPage />;

  return (
    <div className="flex min-h-screen bg-[#f8fafc] overflow-x-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-white focus:text-blue-800 focus:px-3 focus:py-2 focus:rounded focus:border focus:border-blue-800 focus:font-semibold focus:text-xs"
      >
        Skip to main content
      </a>
      <Sidebar
        mobileOpen={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <Header onOpenSidebar={() => setMobileSidebarOpen(true)} />
        <main id="main-content" tabIndex={-1} className="p-3 sm:p-5 flex-1 overflow-y-auto focus:outline-none">
          <Routes>
            <Route path="/" element={<DashboardHome />} />
            <Route path="/dashboard" element={<DashboardHome />} />
            <Route path="/opd" element={<OpdPage />} />
            <Route path="/ipd" element={<IpdPage />} />
            <Route path="/epd" element={<EpdPage />} />
            <Route path="/patients" element={<PatientsPage />} />
            <Route path="/patients/:id" element={<PatientProfilePage />} />
            <Route path="/doctors" element={<DoctorsPage />} />
            <Route path="/appointments" element={<AppointmentsPage />} />
            <Route path="/followups" element={<FollowupsPage />} />
            <Route path="/beds" element={<BedManagementPage />} />
            <Route path="/emergency" element={<EmergencyPage />} />
            <Route path="/billing" element={<BillingPage />} />
            <Route path="/lab-radiology" element={<LabRadiologyPage />} />
            <Route path="/expenses" element={<ExpensesPage />} />
            <Route path="/staff" element={<StaffPage />} />
            <Route path="/imports" element={<ImportCenterPage />} />
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/campaigns" element={<CampaignsPage />} />
            <Route path="/google-sheets" element={<GoogleSheetsPage />} />
            <Route path="/faqs" element={<FaqsPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/help-desk" element={<HelpDeskPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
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
