import { NavLink, Outlet } from "react-router-dom";
import {
  Building2, ChevronDown, LayoutDashboard, Menu,
  MessageCircle, ReceiptIndianRupee, Settings, Users, DoorOpen,
  CalendarClock, ChartNoAxesCombined
} from "lucide-react";
import { useState } from "react";
import { isSupabaseConfigured } from "../../lib/supabase";
import { useAuth } from "../../auth/AuthProvider";

const navigation = [
  { label: "Overview", to: "/dashboard", icon: LayoutDashboard },
  { label: "Properties", to: "/properties", icon: Building2 },
  { label: "Rooms & beds", to: "/rooms", icon: DoorOpen },
  { label: "Residents", to: "/residents", icon: Users },
  { label: "Rent & payments", to: "/rent", icon: ReceiptIndianRupee },
  { label: "Leaving notices", to: "/notices", icon: CalendarClock },
  { label: "WhatsApp center", to: "/whatsapp", icon: MessageCircle },
  { label: "Reports", to: "/reports", icon: ChartNoAxesCombined }
];

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, role, signOut, organizationName } = useAuth();\n  const visibleNavigation = role === "owner" ? navigation : navigation.filter(item => item.to !== "/dashboard" && item.to !== "/reports");
  const propertyName = organizationName?.trim() || "Your property";
  const roleLabel = role === "super_admin" ? "Super Admin" : role === "owner" ? "Owner" : "Manager";

  return (
    <div className="app-frame">
      {mobileOpen && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
      <aside className={"sidebar " + (mobileOpen ? "sidebar-open" : "")}>
        <div className="brand-lockup">
          <div className="brand-mark">I</div>
          <div><div className="brand-name">INTRAHELP</div><div className="brand-caption">PROPERTY MANAGEMENT</div></div>
        </div>
        <div className="workspace-switch" aria-label="Current workspace">
          <div className="workspace-avatar"><Building2 size={17} /></div>
          <div className="workspace-copy"><strong>{propertyName}</strong><span>Active property</span></div>
          <ChevronDown size={16} className="muted-icon" />
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="side-nav">
          {visibleNavigation.map(({ label, to, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === "/dashboard"} onClick={() => setMobileOpen(false)}
              className={({ isActive }) => "nav-item " + (isActive ? "nav-item-active" : "")}>
              <Icon size={18} strokeWidth={1.9} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-user"><div className="user-avatar">{(user?.email?.[0] || "U").toUpperCase()}</div><div className="sidebar-user-copy"><strong>{user?.email || "Staff account"}</strong><span>{roleLabel}</span></div></div>
          <NavLink to="/settings" className={({ isActive }) => "nav-item " + (isActive ? "nav-item-active" : "")}>
            <Settings size={18} /><span>Settings</span>
          </NavLink>
        </div>
      </aside>
      <main className="main-panel">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="breadcrumbs"><span>{propertyName}</span><span className="crumb-slash">/</span><strong>Management</strong></div>
          <div className="topbar-actions">
            <span className="staff-role-pill">{roleLabel}</span>
            <button className="sign-out-button" onClick={() => void signOut()} type="button">Sign out</button>
            <div className={"connection-pill " + (isSupabaseConfigured ? "connected" : "not-connected")}>
              <span />{isSupabaseConfigured ? "Supabase configured" : "Supabase setup required"}
            </div>
          </div>
        </header>
        <div className="page-content"><Outlet /></div>
      </main>
    </div>
  );
}
