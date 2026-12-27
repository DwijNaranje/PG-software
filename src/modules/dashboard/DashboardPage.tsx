import {
  BedDouble, CalendarClock, CircleAlert, ReceiptIndianRupee,
  Users, Wallet, ArrowUpRight, ArrowDownRight
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";

const metrics = [
  { label: "Active property", value: "1", note: "Single property workspace", icon: BedDouble, tone: "blue" },
  { label: "Occupied beds", value: "—", note: "Calculated from active allocations", icon: BedDouble, tone: "violet" },
  { label: "Active residents", value: "—", note: "Registered resident records", icon: Users, tone: "green" },
  { label: "Rent collected", value: "—", note: "Confirmed manual payments", icon: Wallet, tone: "amber" }
];

export function DashboardPage() {
  const { organizationName } = useAuth();
  const propertyName = organizationName?.trim() || "Your property";
  return (
    <div className="dashboard-page">
      <div className="welcome-row">
        <div>
          <div className="eyebrow">{propertyName.toUpperCase()} / OWNER WORKSPACE</div>
          <h1>Welcome to {propertyName}</h1>
          <p>Your property, residents and rent management in one place.</p>
        </div>
        <Link className="primary-button" to="/residents"><Users size={17} /> Residents</Link>
      </div>

      <div className="setup-banner">
        <div className="setup-symbol"><CircleAlert size={19} /></div>
        <div className="setup-text">
          <strong>{propertyName} workspace</strong>
          <span>Your single property is configured. Continue by setting up rooms, beds and resident records.</span>
        </div>
        <Link to="/properties" className="setup-link">View property <ArrowUpRight size={15} /></Link>
      </div>

      <div className="metric-grid">
        {metrics.map(({ label, value, note, icon: Icon, tone }) => (
          <div className="metric-card" key={label}>
            <div className="metric-top"><span>{label}</span><div className={"metric-icon " + tone}><Icon size={18} /></div></div>
            <div className="metric-value">{value}</div><div className="metric-note">{label === "Active property" ? `${propertyName} workspace` : note}</div>
          </div>
        ))}
      </div>

      <div className="dashboard-grid">
        <section className="panel occupancy-panel">
          <div className="panel-heading"><div><h2>Occupancy overview</h2><p>Bed utilization at {propertyName}</p></div></div>
          <div className="empty-visual">
            <div className="empty-ring"><BedDouble size={27} /></div>
            <strong>Room and bed setup pending</strong>
            <span>Add floors, rooms and beds under your {propertyName} property to view occupancy.</span>
            <Link to="/rooms" className="text-link">Set up rooms and beds <ArrowUpRight size={14} /></Link>
          </div>
        </section>

        <section className="panel actions-panel">
          <div className="panel-heading"><div><h2>Quick actions</h2><p>Start managing your PG</p></div></div>
          <div className="quick-action-list">
            <Link to="/rooms" className="quick-action"><div className="action-icon action-violet"><BedDouble size={18} /></div><div><strong>Set up rooms and beds</strong><span>Configure your room inventory</span></div><ArrowUpRight size={16} /></Link>
            <Link to="/residents" className="quick-action"><div className="action-icon action-green"><Users size={18} /></div><div><strong>Register resident</strong><span>Add a resident profile</span></div><ArrowUpRight size={16} /></Link>
            <Link to="/rent" className="quick-action"><div className="action-icon action-amber"><ReceiptIndianRupee size={18} /></div><div><strong>Record rent payment</strong><span>Record a manual collection</span></div><ArrowUpRight size={16} /></Link>
          </div>
        </section>
      </div>

      <section className="panel activity-panel">
        <div className="panel-heading"><div><h2>Upcoming and pending</h2><p>Items that need your attention</p></div><CalendarClock size={18} className="muted-icon" /></div>
        <div className="activity-empty">
          <div className="activity-empty-icon"><ArrowDownRight size={18} /></div>
          <span>No upcoming items. Rent due dates, leaving notices and resident activity will appear here when records are added.</span>
        </div>
      </section>
      <div className="dashboard-footnote">No demo residents, properties, payments or occupancy figures are preloaded.</div>
    </div>
  );
}
