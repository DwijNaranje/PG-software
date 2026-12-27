import {
  BedDouble, Building2, CalendarClock, CircleAlert, Plus,
  ReceiptIndianRupee, Users, Wallet, ArrowUpRight, ArrowDownRight
} from "lucide-react";
import { Link } from "react-router-dom";

const metrics = [
  { label: "Total properties", value: "—", note: "Add your first PG property", icon: Building2, tone: "blue" },
  { label: "Occupied beds", value: "—", note: "Occupancy appears after setup", icon: BedDouble, tone: "violet" },
  { label: "Active residents", value: "—", note: "Resident records", icon: Users, tone: "green" },
  { label: "Rent collected", value: "—", note: "This month", icon: Wallet, tone: "amber" }
];

export function DashboardPage() {
  return (
    <div className="dashboard-page">
      <div className="welcome-row">
        <div><div className="eyebrow">GOKUL PG / OWNER WORKSPACE</div><h1>Welcome to Gokul PG</h1><p>Your PG operations, residents and rent in one place.</p></div>
        <Link className="primary-button" to="/residents"><Plus size={17} /> Add resident</Link>
      </div>
      <div className="setup-banner">
        <div className="setup-symbol"><CircleAlert size={19} /></div>
        <div className="setup-text"><strong>Your workspace is being set up</strong><span>Connect Supabase and add your first property to start managing residents, rooms and rent.</span></div>
        <Link to="/settings" className="setup-link">Complete setup <ArrowUpRight size={15} /></Link>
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
          <div className="panel-heading"><div><h2>Occupancy overview</h2><p>Bed utilization across your properties</p></div><span className="subtle-tag">Live data</span></div>
          <div className="empty-visual"><div className="empty-ring"><BedDouble size={27} /></div><strong>No property data yet</strong><span>Create a property, then add floors, rooms and beds.</span><Link to="/properties" className="text-link">Set up properties <ArrowUpRight size={14} /></Link></div>
        </section>
        <section className="panel actions-panel">
          <div className="panel-heading"><div><h2>Quick actions</h2><p>Common management tasks</p></div></div>
          <div className="quick-action-list">
            <Link to="/properties" className="quick-action"><div className="action-icon action-blue"><Building2 size={18} /></div><div><strong>Add property</strong><span>Set up a PG building</span></div><ArrowUpRight size={16} /></Link>
            <Link to="/rooms" className="quick-action"><div className="action-icon action-violet"><BedDouble size={18} /></div><div><strong>Configure rooms</strong><span>Create rooms and beds</span></div><ArrowUpRight size={16} /></Link>
            <Link to="/residents" className="quick-action"><div className="action-icon action-green"><Users size={18} /></div><div><strong>Add resident</strong><span>Register a new resident</span></div><ArrowUpRight size={16} /></Link>
            <Link to="/rent" className="quick-action"><div className="action-icon action-amber"><ReceiptIndianRupee size={18} /></div><div><strong>Record payment</strong><span>Collect rent manually</span></div><ArrowUpRight size={16} /></Link>
          </div>
        </section>
      </div>
      <section className="panel activity-panel">
        <div className="panel-heading"><div><h2>Upcoming and pending</h2><p>Items that need your attention</p></div><CalendarClock size={18} className="muted-icon" /></div>
        <div className="activity-empty"><div className="activity-empty-icon"><ArrowDownRight size={18} /></div><span>Upcoming rent, leaving notices and resident activity will appear here once your data is connected.</span></div>
      </section>
      <div className="dashboard-footnote">Dashboard figures will be calculated from Supabase records. No example values are presented as real business data.</div>
    </div>
  );
}
