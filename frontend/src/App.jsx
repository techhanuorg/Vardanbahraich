import React, { Suspense, lazy, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import MobileBottomNav from './components/MobileBottomNav';
import PwaUpdateToast from './components/PwaUpdateToast';
import LoginPage from './pages/LoginPage';
import { canAccessPath, getDefaultHomePath } from './utils/rbac';

const DashboardHome = lazy(() => import('./pages/DashboardHome'));
const OpdPage = lazy(() => import('./pages/OpdPage'));
const IpdPage = lazy(() => import('./pages/IpdPage'));
const EpdPage = lazy(() => import('./pages/EpdPage'));
const PatientsPage = lazy(() => import('./pages/PatientsPage'));
const PatientProfilePage = lazy(() => import('./pages/PatientProfilePage'));
const DoctorsPage = lazy(() => import('./pages/DoctorsPage'));
const AppointmentsPage = lazy(() => import('./pages/AppointmentsPage'));
const FollowupsPage = lazy(() => import('./pages/FollowupsPage'));
const BedManagementPage = lazy(() => import('./pages/BedManagementPage'));
const EmergencyPage = lazy(() => import('./pages/EmergencyPage'));
const BillingPage = lazy(() => import('./pages/BillingPage'));
const LabRadiologyPage = lazy(() => import('./pages/LabRadiologyPage'));
const PharmacyPage = lazy(() => import('./pages/PharmacyPage'));
const ExpensesPage = lazy(() => import('./pages/ExpensesPage'));
const StaffPage = lazy(() => import('./pages/StaffPage'));
const ImportCenterPage = lazy(() => import('./pages/ImportCenterPage'));
const MessagesPage = lazy(() => import('./pages/MessagesPage'));
const CampaignsPage = lazy(() => import('./pages/CampaignsPage'));
const GoogleSheetsPage = lazy(() => import('./pages/GoogleSheetsPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const FaqsPage = lazy(() => import('./pages/FaqsPage'));
const HelpDeskPage = lazy(() => import('./pages/HelpDeskPage'));

function PageLoader() {
  return (
    <div className="p-8 text-center text-xs text-gray-700 font-semibold animate-pulse">
      Loading Vardan Hospital module...
    </div>
  );
}

function ProtectedRoute({ path, children }) {
  const { role } = useAuth();
  if (!canAccessPath(role, path)) {
    return <Navigate to={getDefaultHomePath(role)} replace />;
  }
  return children;
}

function DashboardLayout() {
  const { user, role } = useAuth();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  if (!user) return <LoginPage />;

  const fallbackHome = getDefaultHomePath(role);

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
        <main id="main-content" tabIndex={-1} className="p-3 sm:p-5 pb-24 md:pb-6 flex-1 overflow-y-auto focus:outline-none">
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<ProtectedRoute path="/"><DashboardHome /></ProtectedRoute>} />
              <Route path="/dashboard" element={<ProtectedRoute path="/dashboard"><DashboardHome /></ProtectedRoute>} />
              <Route path="/opd" element={<ProtectedRoute path="/opd"><OpdPage /></ProtectedRoute>} />
              <Route path="/ipd" element={<ProtectedRoute path="/ipd"><IpdPage /></ProtectedRoute>} />
              <Route path="/epd" element={<ProtectedRoute path="/epd"><EpdPage /></ProtectedRoute>} />
              <Route path="/patients" element={<ProtectedRoute path="/patients"><PatientsPage /></ProtectedRoute>} />
              <Route path="/patients/:id" element={<ProtectedRoute path="/patients"><PatientProfilePage /></ProtectedRoute>} />
              <Route path="/doctors" element={<ProtectedRoute path="/doctors"><DoctorsPage /></ProtectedRoute>} />
              <Route path="/appointments" element={<ProtectedRoute path="/appointments"><AppointmentsPage /></ProtectedRoute>} />
              <Route path="/followups" element={<ProtectedRoute path="/followups"><FollowupsPage /></ProtectedRoute>} />
              <Route path="/beds" element={<ProtectedRoute path="/beds"><BedManagementPage /></ProtectedRoute>} />
              <Route path="/emergency" element={<ProtectedRoute path="/emergency"><EmergencyPage /></ProtectedRoute>} />
              <Route path="/billing" element={<ProtectedRoute path="/billing"><BillingPage /></ProtectedRoute>} />
              <Route path="/lab-radiology" element={<ProtectedRoute path="/lab-radiology"><LabRadiologyPage /></ProtectedRoute>} />
              <Route path="/pharmacy" element={<ProtectedRoute path="/pharmacy"><PharmacyPage /></ProtectedRoute>} />
              <Route path="/expenses" element={<ProtectedRoute path="/expenses"><ExpensesPage /></ProtectedRoute>} />
              <Route path="/staff" element={<ProtectedRoute path="/staff"><StaffPage /></ProtectedRoute>} />
              <Route path="/imports" element={<ProtectedRoute path="/imports"><ImportCenterPage /></ProtectedRoute>} />
              <Route path="/messages" element={<ProtectedRoute path="/messages"><MessagesPage /></ProtectedRoute>} />
              <Route path="/campaigns" element={<ProtectedRoute path="/campaigns"><CampaignsPage /></ProtectedRoute>} />
              <Route path="/google-sheets" element={<ProtectedRoute path="/google-sheets"><GoogleSheetsPage /></ProtectedRoute>} />
              <Route path="/faqs" element={<ProtectedRoute path="/faqs"><FaqsPage /></ProtectedRoute>} />
              <Route path="/reports" element={<ProtectedRoute path="/reports"><ReportsPage /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute path="/settings"><SettingsPage /></ProtectedRoute>} />
              <Route path="/help-desk" element={<ProtectedRoute path="/help-desk"><HelpDeskPage /></ProtectedRoute>} />
              <Route path="*" element={<Navigate to={fallbackHome} replace />} />
            </Routes>
          </Suspense>
        </main>
        <MobileBottomNav />
        <PwaUpdateToast />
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
