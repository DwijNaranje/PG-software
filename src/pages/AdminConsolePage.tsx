import { useCallback, useEffect, useState, type FormEvent } from "react";
import { LogOut, ShieldCheck, UserCheck, RefreshCw, Building2, UserMinus } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";

type AuthUser = { id: string; email: string; fullName: string; assignedRole?: string; organizationId?: string; organizationName?: string; hasMultipleMemberships?: boolean };
type StaffRole = "owner" | "manager";

export function AdminConsolePage() {
  const { user, signOut } = useAuth();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [selectedUser, setSelectedUser] = useState("");
  const [selectedRole, setSelectedRole] = useState<StaffRole>("owner");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removingUser, setRemovingUser] = useState("");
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
      setError("");
      setSelectedUser((current: string) => data.users?.some((item: AuthUser) => item.id === current) ? current : (data.users?.[0]?.id || ""));
    } catch (e) {
      setUsers([]);
      setError(e instanceof Error ? e.message : "Unable to load Auth users and organizations.");
    } finally { setLoading(false); }
  }, [callAdmin]);

  useEffect(() => { void loadData(); }, [loadData]);

  async function handleAssign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    try {
      const result = await callAdmin("assign_role", { userId: selectedUser, role: selectedRole });
      setMessage(result.message || "Staff role assigned successfully.");
      setSelectedUser("");
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to assign this staff role.");
    } finally { setSaving(false); }
  }

  async function handleRemove(item: AuthUser) {
    const role = item.assignedRole;
    if (!role || !window.confirm(`Remove ${item.email} from the ${role} role? They will lose staff dashboard access immediately.`)) return;
    setRemovingUser(item.id); setError(""); setMessage("");
    try {
      const result = await callAdmin("remove_role", { userId: item.id });
      setMessage(result.message || `${item.email} no longer has a staff role.`);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to remove this staff role.");
    } finally { setRemovingUser(""); }
  }

  const chosenUser = users.find((item) => item.id === selectedUser);
  const owners = users.filter((item) => item.assignedRole === "owner");
  const managers = users.filter((item) => item.assignedRole === "manager");

  return (
    <main className="admin-console">
      <header className="admin-console-header">
        <div className="admin-console-brand"><span className="admin-console-mark">I</span><div><strong>INTRAHELP</strong><small>PROPERTY MANAGEMENT</small></div></div>
        <div className="admin-console-account"><span>{user?.email}</span><button onClick={() => void signOut()}><LogOut size={16}/> Sign out</button></div>
      </header>
      <section className="admin-console-content">
        <div className="admin-console-heading"><span><ShieldCheck size={15}/> RESTRICTED ADMINISTRATOR ACCESS</span><h1>Assign staff roles</h1><p>Choose an existing Supabase Auth user and assign Owner or Manager in the single property organization. User details and passwords are managed in Supabase Authentication.</p></div>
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
              <div className="admin-console-fixed-org"><Building2 size={16}/><span>Organization</span><strong>Gokul PG</strong><small>All Owners and Managers belong to this organization.</small></div>
              {!error && users.length===0 && <p className="admin-console-hint">No registered Auth users were returned. Check that this deployment uses the same Supabase project where you created the accounts.</p>}
              {error && <div className="login-alert" role="alert">{error}</div>}
              {message && <div className="admin-console-success">{message}</div>}
              <button className="admin-console-submit" type="submit" disabled={saving || !selectedUser || users.length===0}><UserCheck size={17}/>{saving ? "Assigning role…" : "Assign " + selectedRole}</button>
            </form>
          )}
        </div>
        <section className="admin-staff-directory" aria-label="Assigned staff">
          <div className="admin-staff-directory-heading">
            <div><h2>Assigned staff</h2><p>See which accounts currently have access to the property.</p></div>
            <span>{owners.length + managers.length} assigned</span>
          </div>
          <div className="admin-staff-groups">
            <div className="admin-staff-group">
              <div className="admin-staff-group-title"><strong>Owners</strong><span>{owners.length}</span></div>
              {owners.length ? owners.map((item) => <div className="admin-staff-user" key={item.id}><span className="admin-staff-avatar">O</span><div><strong>{item.fullName || item.email}</strong>{item.fullName && <small>{item.email}</small>}</div><span className="admin-staff-role">Owner</span><button type="button" className="admin-staff-remove" onClick={() => void handleRemove(item)} disabled={!!removingUser} aria-label={`Remove ${item.email} as Owner`}>{removingUser === item.id ? "Removing…" : <><UserMinus size={13}/> Remove</>}</button></div>) : <p className="admin-staff-empty">No owners assigned yet.</p>}
            </div>
            <div className="admin-staff-group">
              <div className="admin-staff-group-title"><strong>Managers</strong><span>{managers.length}</span></div>
              {managers.length ? managers.map((item) => <div className="admin-staff-user" key={item.id}><span className="admin-staff-avatar manager">M</span><div><strong>{item.fullName || item.email}</strong>{item.fullName && <small>{item.email}</small>}</div><span className="admin-staff-role manager">Manager</span><button type="button" className="admin-staff-remove" onClick={() => void handleRemove(item)} disabled={!!removingUser} aria-label={`Remove ${item.email} as Manager`}>{removingUser === item.id ? "Removing…" : <><UserMinus size={13}/> Remove</>}</button></div>) : <p className="admin-staff-empty">No managers assigned yet.</p>}
            </div>
          </div>
          {error && <div className="login-alert" role="alert">{error}</div>}
          {message && <div className="admin-console-success">{message}</div>}
        </section>
        <p className="admin-console-note"><Building2 size={15}/> You can assign any number of different registered users as Owners or Managers. Each individual account can hold one active staff role at a time.</p>
      </section>
      <footer className="admin-console-footer">© {new Date().getFullYear()} INTRAHELP · Restricted platform administrator portal</footer>
    </main>
  );
}
