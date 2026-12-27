import { useCallback, useEffect, useState, type FormEvent } from "react";
import { KeyRound, LogOut, ShieldCheck, UserPlus, Building2, Users } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";

type Organization = { id: string; name: string; slug: string };
type StaffRole = "owner" | "manager";

export function AdminConsolePage() {
  const { user, signOut } = useAuth();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [role, setRole] = useState<StaffRole>("owner");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function callAdmin(action: string, payload: Record<string, string> = {}) {
    if (!supabase) throw new Error("Supabase is not configured.");
    const { data, error: invokeError } = await supabase.functions.invoke("admin-provision-staff", { body: { action, ...payload } });
    if (invokeError) throw new Error(invokeError.message || "Unable to complete administrator action.");
    if (data?.error) throw new Error(data.error);
    return data;
  }

  const loadOrganizations = useCallback(async () => {
    setLoading(true);
    try {
      const data = await callAdmin("list_organizations");
      setOrganizations(data.organizations || []);
      if (!organizationId && data.organizations?.[0]?.id) setOrganizationId(data.organizations[0].id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load organizations.");
    } finally { setLoading(false); }
  }, [organizationId]);

  useEffect(() => { void loadOrganizations(); }, [loadOrganizations]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    try {
      const payload: Record<string, string> = { fullName: fullName.trim(), email: email.trim().toLowerCase(), password, role };
      if (role === "owner") payload.organizationName = organizationName.trim();
      else payload.organizationId = organizationId;
      const result = await callAdmin("create_staff", payload);
      setMessage(result.message || (role === "owner" ? "Owner and organization created." : "Manager account created."));
      setFullName(""); setEmail(""); setPassword(""); setOrganizationName("");
      await loadOrganizations();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to create staff account.");
    } finally { setSaving(false); }
  }

  return (
    <main className="admin-console">
      <header className="admin-console-header">
        <div className="admin-console-brand"><span className="admin-console-mark">G</span><div><strong>Gokul PG</strong><small>PLATFORM ADMINISTRATION</small></div></div>
        <div className="admin-console-account"><span>{user?.email}</span><button onClick={() => void signOut()}><LogOut size={16}/> Sign out</button></div>
      </header>
      <section className="admin-console-content">
        <div className="admin-console-heading"><span><ShieldCheck size={15}/> RESTRICTED ADMINISTRATOR ACCESS</span><h1>Staff access management</h1><p>Create Owner and Manager accounts. No property operations, resident records, financial data or other dashboard tools are available in this portal.</p></div>
        <div className="admin-console-card">
          <div className="admin-console-card-title"><div className="admin-console-icon"><UserPlus size={20}/></div><div><h2>Add staff account</h2><p>Accounts are created as active staff users without email verification.</p></div></div>
          <form onSubmit={handleSubmit} className="admin-console-form">
            <label>Assign role</label>
            <div className="admin-role-options">
              <button type="button" className={role === "owner" ? "selected" : ""} onClick={() => {setRole("owner");setError("");}}><Building2 size={17}/> Owner</button>
              <button type="button" className={role === "manager" ? "selected" : ""} onClick={() => {setRole("manager");setError("");}}><Users size={17}/> Manager</button>
            </div>
            <label htmlFor="staff-name">Full name</label><input id="staff-name" value={fullName} onChange={e=>setFullName(e.target.value)} placeholder="Enter full name" required />
            <label htmlFor="staff-email">Email address</label><input id="staff-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com" required />
            <label htmlFor="staff-password">Temporary password</label><input id="staff-password" type="password" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters" required />
            {role === "owner" ? <><label htmlFor="org-name">PG / organization name</label><input id="org-name" value={organizationName} onChange={e=>setOrganizationName(e.target.value)} placeholder="Enter PG or business name" required /></> :
              <><label htmlFor="org-select">Assign to organization</label><select id="org-select" value={organizationId} onChange={e=>setOrganizationId(e.target.value)} required disabled={loading || organizations.length===0}><option value="">Select organization</option>{organizations.map(org=><option key={org.id} value={org.id}>{org.name}</option>)}</select>{!loading && organizations.length===0 && <p className="admin-console-hint">Create an Owner account first. Its organization will appear here.</p>}</>}
            {error && <div className="login-alert" role="alert">{error}</div>}
            {message && <div className="admin-console-success">{message}</div>}
            <button className="admin-console-submit" type="submit" disabled={saving || (role==="manager" && (!organizationId || organizations.length===0))}><UserPlus size={17}/>{saving ? "Creating account…" : "Create " + role}</button>
          </form>
        </div>
        <p className="admin-console-note"><KeyRound size={15}/> Share the login email and temporary password securely with the staff member. They can sign in through the standard staff login page.</p>
      </section>
      <footer className="admin-console-footer">© {new Date().getFullYear()} Gokul PG · Restricted platform administrator portal</footer>
    </main>
  );
}
