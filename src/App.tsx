import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthProvider";
import { RequireAuth } from "./components/auth/RequireAuth";
import { AppShell } from "./components/layout/AppShell";
import { DashboardPage } from "./modules/dashboard/DashboardPage";
import { PropertiesPage } from "./modules/properties/PropertiesPage";
import { RoomsPage } from "./modules/rooms/RoomsPage";
import { ResidentsPage } from "./modules/residents/ResidentsPage";
import { RentPaymentsPage } from "./modules/rent/RentPaymentsPage";
import { LeavingNoticesPage } from "./modules/leaving/LeavingNoticesPage";
import { ReportsPage } from "./modules/reports/ReportsPage";
import { PlaceholderPage } from "./components/common/PlaceholderPage";
import { LoginPage } from "./pages/LoginPage";
import { PublicHomePage } from "./pages/PublicHomePage";
import { AdminConsolePage } from "./pages/AdminConsolePage";
import { RequireSuperAdmin } from "./components/auth/RequireSuperAdmin";\nimport { RequireOwner } from "./components/auth/RequireOwner";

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
            <Route element={<RequireOwner />}>\n              <Route path="/dashboard" element={<DashboardPage />} />\n              </Route>
            <Route path="/properties" element={<PropertiesPage />} />
            <Route path="/rooms" element={<RoomsPage />} />
            <Route path="/residents" element={<ResidentsPage />} />
            <Route path="/rent" element={<RentPaymentsPage />} />
            <Route path="/notices" element={<LeavingNoticesPage />} />
            <Route path="/whatsapp" element={<PlaceholderPage title="WhatsApp center" description="Configure Cloud API messaging, templates and delivery tracking." />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/settings" element={<PlaceholderPage title="Settings" description="Organization profile, branding, team access and rent rules." />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
