import { NavLink, Outlet } from "react-router-dom";
import {
  Bell, Building2, ChevronDown, LayoutDashboard, LogOut, Menu,
  MessageCircle, ReceiptIndianRupee, Settings, Users, DoorOpen,
  CalendarClock, ChartNoAxesCombined, Search, CircleHelp
} from "lucide-react";
import { useState } from "react";
import { isSupabaseConfigured } from "../../lib/supabase";

const navigation = [
  { label: "Overview", to: "/", icon: LayoutDashboard },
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
  return (
    <div className="app-frame">
      {mobileOpen && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
      <aside className={"sidebar " + (mobileOpen ? "sidebar-open" : "")}>
        <div className="brand-lockup">
          <div className="brand-mark">G</div>
          <div><div className="brand-name">Gokul PG</div><div className="brand-caption">PROPERTY MANAGEMENT</div></div>
        </div>
        <div className="workspace-switch">
          <div className="workspace-avatar">GP</div>
          <div className="workspace-copy"><strong>Gokul PG</strong><span>Workspace</span></div>
          <ChevronDown size={16} className="muted-icon" />
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="side-nav">
          {navigation.map(({ label, to, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === "/"} onClick={() => setMobileOpen(false)}
              className={({ isActive }) => "nav-item " + (isActive ? "nav-item-active" : "")}>
              <Icon size={18} strokeWidth={1.9} /><span>{label}</span>
              {label === "Rent & payments" && <span className="nav-dot" />}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <NavLink to="/settings" className={({ isActive }) => "nav-item " + (isActive ? "nav-item-active" : "")}>
            <Settings size={18} /><span>Settings</span>
          </NavLink>
          <button className="nav-item nav-plain"><CircleHelp size={18} /><span>Help & support</span></button>
          <div className="sidebar-user">
            <div className="user-avatar">PG</div>
            <div className="workspace-copy"><strong>PG Owner</strong><span>Owner account</span></div>
            <LogOut size={16} className="muted-icon" />
          </div>
        </div>
      </aside>
      <main className="main-panel">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="breadcrumbs"><span>Gokul PG</span><span className="crumb-slash">/</span><strong>Management</strong></div>
          <div className="topbar-actions">
            <div className={"connection-pill " + (isSupabaseConfigured ? "connected" : "not-connected")}><span />{isSupabaseConfigured ? "Backend configured" : "Setup required"}</div>
            <button className="icon-button" aria-label="Search"><Search size={18} /></button>
            <button className="icon-button notification-button" aria-label="Notifications"><Bell size={18} /><i /></button>
            <div className="topbar-profile">PG</div>
          </div>
        </header>
        <div className="page-content"><Outlet /></div>
      </main>
    </div>
  );
}
