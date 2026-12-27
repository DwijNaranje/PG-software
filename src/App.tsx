import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthProvider";
import { RequireAuth } from "./components/auth/RequireAuth";
import { AppShell } from "./components/layout/AppShell";
import { DashboardPage } from "./modules/dashboard/DashboardPage";
import { PlaceholderPage } from "./components/common/PlaceholderPage";
import { LoginPage } from "./pages/LoginPage";
import { PublicHomePage } from "./pages/PublicHomePage";
import { AdminConsolePage } from "./pages/AdminConsolePage";
import { RequireSuperAdmin } from "./components/auth/RequireSuperAdmin";

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<PublicHomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/admin" element={<LoginPage adminOnly />} />
        <Route element={<RequireSuperAdmin />}>
          <Route path="/admin/console" element={<AdminConsolePage />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/properties" element={<PlaceholderPage title="Properties" description="Manage all PG properties under your organization." />} />
            <Route path="/rooms" element={<PlaceholderPage title="Rooms & beds" description="Manage floors, rooms, bed inventory and availability." />} />
            <Route path="/residents" element={<PlaceholderPage title="Residents" description="Resident profiles, onboarding, documents and stay history." />} />
            <Route path="/rent" element={<PlaceholderPage title="Rent & payments" description="Monthly invoices, manual collections and payment history." />} />
            <Route path="/notices" element={<PlaceholderPage title="Leaving notices" description="Track notice dates, expected vacancies and resident checkouts." />} />
            <Route path="/whatsapp" element={<PlaceholderPage title="WhatsApp center" description="Configure Cloud API messaging, templates and delivery tracking." />} />
            <Route path="/reports" element={<PlaceholderPage title="Reports" description="Occupancy, rent collection, deposits and operating expenses." />} />
            <Route path="/settings" element={<PlaceholderPage title="Settings" description="Organization profile, branding, team access and rent rules." />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
