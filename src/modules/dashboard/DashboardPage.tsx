import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BedDouble, CalendarClock, CircleAlert, ReceiptIndianRupee,
  Users, Wallet, ArrowUpRight, ArrowDownRight, RefreshCw
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";
import { supabase } from "../../lib/supabase";

type Property = { id: string; name: string };
type Bed = { id: string; operational_status: string };
type Allocation = { id: string; resident_id: string; bed_id: string; status: string };
type Resident = { id: string; full_name: string; status: string };
type Payment = { id: string; amount: number; payment_date: string; status: string };
type Notice = { id: string; resident_id: string; informed_date: string; expected_leaving_date: string; notice_status: string };

const monthStart = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
};
const money = (amount: number) => "₹" + amount.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function DashboardPage() {
  const { organizationId, organizationName } = useAuth();
  const [property, setProperty] = useState<Property | null>(null);
  const [beds, setBeds] = useState<Bed[]>([]);
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    if (!supabase || !organizationId) {
      setError("Your account is not connected to a property. Please sign in again or contact your administrator.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    const propertyResult = await supabase.from("properties")
      .select("id,name")
      .eq("organization_id", organizationId)
      .eq("status", "active")
      .limit(1)
      .maybeSingle();
    if (propertyResult.error) {
      setError("Unable to load your property: " + propertyResult.error.message);
      setLoading(false);
      return;
    }
    if (!propertyResult.data) {
      setProperty(null);
      setBeds([]); setAllocations([]); setResidents([]); setPayments([]); setNotices([]);
      setError("No active property is linked to this workspace. Open Properties and check its status.");
      setLoading(false);
      return;
    }

    const propertyData = propertyResult.data as Property;
    const [bedResult, allocationResult, residentResult, paymentResult, noticeResult] = await Promise.all([
      supabase.from("beds").select("id,operational_status")
        .eq("organization_id", organizationId).eq("property_id", propertyData.id),
      supabase.from("resident_allocations").select("id,resident_id,bed_id,status")
        .eq("organization_id", organizationId).eq("property_id", propertyData.id),
      supabase.from("residents").select("id,full_name,status")
        .eq("organization_id", organizationId).eq("property_id", propertyData.id),
      supabase.from("payments").select("id,amount,payment_date,status")
        .eq("organization_id", organizationId).eq("status", "confirmed")
        .gte("payment_date", monthStart()).order("payment_date", { ascending: false }),
      supabase.from("leaving_notices").select("id,resident_id,informed_date,expected_leaving_date,notice_status")
        .eq("organization_id", organizationId).in("notice_status", ["submitted", "approved"])
        .order("expected_leaving_date", { ascending: true }).limit(5)
    ]);
    const failed = [bedResult, allocationResult, residentResult, paymentResult, noticeResult].find(result => result.error);
    if (failed?.error) {
      setError("Some dashboard data could not be loaded: " + failed.error.message);
      setLoading(false);
      return;
    }
    setProperty(propertyData);
    setBeds((bedResult.data || []) as Bed[]);
    setAllocations((allocationResult.data || []) as Allocation[]);
    setResidents((residentResult.data || []) as Resident[]);
    setPayments((paymentResult.data || []) as Payment[]);
    setNotices((noticeResult.data || []) as Notice[]);
    setLoading(false);
  }, [organizationId]);

  useEffect(() => { void loadDashboard(); }, [loadDashboard]);

  const propertyName = property?.name?.trim() || organizationName?.trim() || "Your property";
  const activeAllocations = useMemo(() => allocations.filter(item => item.status === "active"), [allocations]);
  const occupiedBedIds = useMemo(() => new Set(activeAllocations.map(item => item.bed_id)), [activeAllocations]);
  const activeResidents = useMemo(() => residents.filter(item => item.status === "active" || item.status === "notice_period"), [residents]);
  const rentCollected = useMemo(() => payments.reduce((sum, item) => sum + Number(item.amount || 0), 0), [payments]);
  const occupancy = beds.length ? Math.round((occupiedBedIds.size / beds.length) * 100) : 0;

  const metrics = [
    { label: "Active property", value: property ? "1" : "0", note: propertyName + " workspace", icon: BedDouble, tone: "blue" },
    { label: "Occupied beds", value: loading ? "…" : occupiedBedIds.size + " / " + beds.length, note: occupancy + "% occupancy", icon: BedDouble, tone: "violet" },
    { label: "Active residents", value: loading ? "…" : String(activeResidents.length), note: "Active and notice-period residents", icon: Users, tone: "green" },
    { label: "Rent collected", value: loading ? "…" : money(rentCollected), note: "Confirmed payments this month", icon: Wallet, tone: "amber" }
  ];

  return (
    <div className="dashboard-page">
      <div className="welcome-row">
        <div>
          <div className="eyebrow">{propertyName.toUpperCase()} / OWNER WORKSPACE</div>
          <h1>Welcome to {propertyName}</h1>
          <p>Your property, residents and rent management in one place.</p>
        </div>
        <div className="reports-heading-actions">
          <button className="secondary-button" onClick={() => void loadDashboard()} disabled={loading}><RefreshCw size={14} /> Refresh</button>
          <Link className="primary-button" to="/residents"><Users size={17} /> Residents</Link>
        </div>
      </div>

      <div className="setup-banner">
        <div className="setup-symbol"><CircleAlert size={19} /></div>
        <div className="setup-text">
          <strong>{propertyName} workspace</strong>
          <span>{beds.length ? "Your live property data is shown below." : "Your property is configured. Add floors, rooms and beds to start tracking occupancy."}</span>
        </div>
        <Link to="/properties" className="setup-link">View property <ArrowUpRight size={15} /></Link>
      </div>

      {error && <div className="module-alert" role="alert">{error}</div>}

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
          <div className="panel-heading"><div><h2>Occupancy overview</h2><p>Bed utilization at {propertyName}</p></div></div>
          {loading ? <div className="empty-visual"><span>Loading property data…</span></div> : beds.length ? (
            <div className="empty-visual">
              <div className="empty-ring"><BedDouble size={27} /></div>
              <strong>{occupiedBedIds.size} of {beds.length} beds occupied</strong>
              <span>{beds.length - occupiedBedIds.size} beds available · {occupancy}% occupancy</span>
              <div className="occupancy-progress" role="progressbar" aria-valuenow={occupancy} aria-valuemin={0} aria-valuemax={100}><span style={{ width: occupancy + "%" }} /></div>
              <Link to="/rooms" className="text-link">Manage rooms and beds <ArrowUpRight size={14} /></Link>
            </div>
          ) : (
            <div className="empty-visual">
              <div className="empty-ring"><BedDouble size={27} /></div>
              <strong>Room and bed setup pending</strong>
              <span>Add floors, rooms and beds under your {propertyName} property to view occupancy.</span>
              <Link to="/rooms" className="text-link">Set up rooms and beds <ArrowUpRight size={14} /></Link>
            </div>
          )}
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
        {loading ? <div className="activity-empty"><span>Loading notices…</span></div> : notices.length ? (
          <div className="quick-action-list">
            {notices.map(notice => {
              const resident = residents.find(item => item.id === notice.resident_id);
              return <Link className="quick-action" to="/leaving" key={notice.id}>
                <div className="action-icon action-amber"><CalendarClock size={18} /></div>
                <div><strong>{resident?.full_name || "Resident notice"}</strong><span>Planned leaving: {new Date(notice.expected_leaving_date + "T00:00:00").toLocaleDateString("en-IN")}</span></div>
                <ArrowUpRight size={16} />
              </Link>;
            })}
          </div>
        ) : (
          <div className="activity-empty">
            <div className="activity-empty-icon"><ArrowDownRight size={18} /></div>
            <span>No pending leaving notices. New resident activity will appear here when records are added.</span>
          </div>
        )}
      </section>
      <div className="dashboard-footnote">Live figures are loaded from your property records and confirmed rent payments for the current month. Security deposits are not included in rent collections.</div>
    </div>
  );
}
