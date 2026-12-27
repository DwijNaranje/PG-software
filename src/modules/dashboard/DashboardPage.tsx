import {
  BedDouble, Building2, CalendarClock, CircleAlert, Plus,
  ReceiptIndianRupee, Users, Wallet, ArrowUpRight, ArrowDownRight
} from "lucide-react";
import { Link } from "react-router-dom";

const metrics = [
  { label: "Properties", value: "—", note: "No property records yet", icon: Building2, tone: "blue" },
  { label: "Occupied beds", value: "—", note: "Calculated from active allocations", icon: BedDouble, tone: "violet" },
  { label: "Active residents", value: "—", note: "Registered resident records", icon: Users, tone: "green" },
  { label: "Rent collected", value: "—", note: "Confirmed manual payments", icon: Wallet, tone: "amber" }
];

export function DashboardPage() {
  return (
    <div className="dashboard-page">
      <div className="welcome-row">
        <div>
          <div className="eyebrow">GOKUL PG / OWNER WORKSPACE</div>
          <h1>Welcome to Gokul PG</h1>
          <p>Your properties, residents and rent management in one place.</p>
        </div>
        <Link className="primary-button" to="/residents"><Plus size={17} /> Add resident</Link>
      </div>

      <div className="setup-banner">
        <div className="setup-symbol"><CircleAlert size={19} /></div>
        <div className="setup-text">
          <strong>Your workspace is empty</strong>
          <span>Start by adding a property. Room, bed, resident and rent information will appear here after you enter your own records.</span>
        </div>
        <Link to="/properties" className="setup-link">Add property <ArrowUpRight size={15} /></Link>
      </div>

      <div className="metric-grid">
        {metrics.map(({ label, value, note, icon: Icon, tone }) => (
          <div className="metric-card" key={label}>
            <div className="metric-top"><span>{label}</span><div className={"metric-icon " + tone}><Icon size={18} /></div></div>
            <div className="metric-value">{value}</div><div className="metric-note">{note}</div>
          </div>
        ))}
      </div>

      <div className="dashboard-grid">
        <section className="panel occupancy-panel">
          <div className="panel-heading"><div><h2>Occupancy overview</h2><p>Bed utilization across your properties</p></div></div>
          <div className="empty-visual">
            <div className="empty-ring"><BedDouble size={27} /></div>
            <strong>No property records</strong>
            <span>Add a property, floors, rooms and beds to view occupancy.</span>
            <Link to="/properties" className="text-link">Add your first property <ArrowUpRight size={14} /></Link>
          </div>
        </section>

        <section className="panel actions-panel">
          <div className="panel-heading"><div><h2>Quick actions</h2><p>Start managing your PG</p></div></div>
          <div className="quick-action-list">
            <Link to="/properties" className="quick-action"><div className="action-icon action-blue"><Building2 size={18} /></div><div><strong>Add property</strong><span>Create a property record</span></div><ArrowUpRight size={16} /></Link>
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
