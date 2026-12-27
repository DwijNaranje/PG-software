import { useCallback, useEffect, useState, type FormEvent } from "react";
import { LogOut, ShieldCheck, UserCheck, RefreshCw, Building2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";

type AuthUser = { id: string; email: string; fullName: string; assignedRole?: string; organizationId?: string; organizationName?: string; hasMultipleMemberships?: boolean };
type Organization = { id: string; name: string; slug: string };
type StaffRole = "owner" | "manager";

export function AdminConsolePage() {
  const { user, signOut } = useAuth();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedUser, setSelectedUser] = useState("");
  const [selectedRole, setSelectedRole] = useState<StaffRole>("owner");
  const [organizationId, setOrganizationId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const callAdmin = useCallback(async (action: string, payload: Record<string, string> = {}) => {
    if (!supabase) throw new Error("Supabase is not configured.");
    const { data, error: invokeError } = await supabase.functions.invoke("admin-provision-staff", { body: { action, ...payload } });
    if (invokeError) {
      const context = (invokeError as { context?: { json?: () => Promise<{ error?: string }> } }).context;
      let detail = "";
      try { detail = (await context?.json?.())?.error || ""; } catch { /* use SDK message */ }
      throw new Error(detail || invokeError.message || "Unable to contact the staff role service. Deploy the latest Supabase Edge Function.");
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const data = await callAdmin("list_assignable_users");
      setUsers(data.users || []);
      setOrganizations(data.organizations || []);
      setError("");
      setSelectedUser((current: string) => data.users?.some((item: AuthUser) => item.id === current) ? current : (data.users?.[0]?.id || ""));
      setOrganizationId((current: string) => data.organizations?.some((item: Organization) => item.id === current) ? current : (data.organizations?.[0]?.id || ""));
    } catch (e) {
      setUsers([]); setOrganizations([]);
      setError(e instanceof Error ? e.message : "Unable to load Auth users and organizations.");
    } finally { setLoading(false); }
  }, [callAdmin]);

  useEffect(() => { void loadData(); }, [loadData]);

  async function handleAssign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    try {
      const result = await callAdmin("assign_role", { userId: selectedUser, organizationId, role: selectedRole });
      setMessage(result.message || "Staff role assigned successfully.");
      setSelectedUser("");
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to assign this staff role.");
    } finally { setSaving(false); }
  }

  const chosenUser = users.find((item) => item.id === selectedUser);

  return (
    <main className="admin-console">
      <header className="admin-console-header">
        <div className="admin-console-brand"><span className="admin-console-mark">G</span><div><strong>Gokul PG</strong><small>PLATFORM ADMINISTRATION</small></div></div>
        <div className="admin-console-account"><span>{user?.email}</span><button onClick={() => void signOut()}><LogOut size={16}/> Sign out</button></div>
      </header>
      <section className="admin-console-content">
        <div className="admin-console-heading"><span><ShieldCheck size={15}/> RESTRICTED ADMINISTRATOR ACCESS</span><h1>Assign staff roles</h1><p>Choose an existing Supabase Auth user, assign Owner or Manager, and link them to an organization. User details and passwords are managed in Supabase Authentication, not entered again here.</p></div>
        <div className="admin-console-card">
          <div className="admin-console-card-title"><div className="admin-console-icon"><UserCheck size={20}/></div><div><h2>Assign an existing user</h2><p>Users are fetched from Auth, including accounts that already have a staff role.</p></div><button type="button" className="admin-refresh-button" onClick={() => void loadData()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
          {loading ? <div className="admin-console-hint">Loading users from Supabase Authentication…</div> : (
            <form onSubmit={handleAssign} className="admin-console-form">
              <label htmlFor="auth-user">Registered Auth user</label>
              <select id="auth-user" value={selectedUser} onChange={e=>setSelectedUser(e.target.value)} required disabled={users.length===0}>
                <option value="">Select a registered user</option>
                {users.map(item=><option key={item.id} value={item.id}>{item.fullName ? item.fullName + " — " : ""}{item.email}{item.assignedRole ? " · Current: " + item.assignedRole + (item.organizationName ? " (" + item.organizationName + ")" : "") : " · Unassigned"}</option>)}
              </select>
              {chosenUser && <p className="admin-console-hint">Selected from Authentication: {chosenUser.email}{chosenUser.assignedRole ? " · Currently assigned: " + chosenUser.assignedRole + (chosenUser.organizationName ? " · " + chosenUser.organizationName : "") : " · No staff role assigned"}{chosenUser.hasMultipleMemberships ? " · Warning: duplicate memberships need cleanup" : ""}</p>}
              <label htmlFor="staff-role">Assign role</label>
              <select id="staff-role" value={selectedRole} onChange={e=>setSelectedRole(e.target.value as StaffRole)}>
                <option value="owner">Owner</option><option value="manager">Manager</option>
              </select>
              <label htmlFor="org-select">Assign organization</label>
              <select id="org-select" value={organizationId} onChange={e=>setOrganizationId(e.target.value)} required disabled={organizations.length===0}>
                <option value="">Select organization</option>
                {organizations.map(org=><option key={org.id} value={org.id}>{org.name}</option>)}
              </select>
              {!error && users.length===0 && <p className="admin-console-hint">No registered Auth users were returned. Check that this deployment uses the same Supabase project where you created the accounts.</p>}
              {!error && organizations.length===0 && <p className="admin-console-hint">No active organization exists yet. Assign the first Owner without selecting an organization; the system will initialize the default Gokul PG organization. Managers can be assigned after that.</p>}
              {error && <div className="login-alert" role="alert">{error}</div>}
              {message && <div className="admin-console-success">{message}</div>}
              <button className="admin-console-submit" type="submit" disabled={saving || !selectedUser || users.length===0 || (selectedRole === "manager" && (!organizationId || organizations.length===0))}><UserCheck size={17}/>{saving ? "Assigning role…" : "Assign " + selectedRole}</button>
            </form>
          )}
          {!loading && error && <div className="login-alert" role="alert">{error}</div>}
          {!loading && message && <div className="admin-console-success">{message}</div>}
        </div>
        <p className="admin-console-note"><Building2 size={15}/> Once assigned, the user can sign in through the standard staff login page. An account can have only one active staff role.</p>
      </section>
      <footer className="admin-console-footer">© {new Date().getFullYear()} Gokul PG · Restricted platform administrator portal</footer>
    </main>
  );
}
