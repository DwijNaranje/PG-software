import { createContext, useContext, useEffect, useMemo, useState, useCallback, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

export type StaffRole = "super_admin" | "owner" | "manager";
type AuthState = {
  session: Session | null;
  user: User | null;
  role: StaffRole | null;
  organizationId: string | null;
  organizationName: string | null;
  loading: boolean;
  accessError: string | null;
  refreshOrganizationName: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

const SUPER_ADMIN_EMAIL = "dwijnaranjex12@gmail.com";

async function resolveAccess(user: User): Promise<{ role: StaffRole; organizationId: string | null }> {
  if (!supabase) throw new Error("Supabase is not configured. Add the project URL and publishable key.");

  // The platform administrator is explicitly allow-listed. This bootstrap does not
  // depend on a system_admins row or an unapplied database migration.
  if ((user.email || "").trim().toLowerCase() === SUPER_ADMIN_EMAIL) {
    return { role: "super_admin", organizationId: null };
  }

  const { data: membership, error: membershipError } = await supabase
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", user.id)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  if (membershipError) throw new Error("Unable to load your organization access. Please contact your system administrator.");
  if (!membership || (membership.role !== "owner" && membership.role !== "manager")) {
    throw new Error("Your account is authenticated, but no active Owner or Manager role is assigned. Ask the administrator to configure your access.");
  }
  return { role: membership.role, organizationId: membership.organization_id };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<StaffRole | null>(null);
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [organizationName, setOrganizationName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);

  const refreshOrganizationName = useCallback(async () => {
    if (!supabase || !organizationId) { setOrganizationName(null); return; }
    const { data, error } = await supabase.rpc("get_gokul_pg_property", { p_organization_id: organizationId });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    setOrganizationName(row?.name ? String(row.name).trim() : null);
  }, [organizationId]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      setAccessError("Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.");
      return;
    }

    let mounted = true;
    const load = async (nextSession: Session | null) => {
      if (!mounted) return;
      setSession(nextSession);
      setRole(null);
      setOrganizationId(null);
      setOrganizationName(null);
      setAccessError(null);
      if (!nextSession?.user) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const access = await resolveAccess(nextSession.user);
        if (mounted) {
          setRole(access.role);
          setOrganizationId(access.organizationId);
        }
        if (access.organizationId && supabase) {
          const { data: propertyData } = await supabase.rpc("get_gokul_pg_property", { p_organization_id: access.organizationId });
          const propertyRow = Array.isArray(propertyData) ? propertyData[0] : propertyData;
          if (mounted && propertyRow?.name) setOrganizationName(String(propertyRow.name));
        }
      } catch (error) {
        if (mounted) setAccessError(error instanceof Error ? error.message : "Unable to verify account access.");
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void supabase.auth.getSession().then(({ data }) => load(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void load(nextSession);
    });
    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthState>(() => ({
    session,
    user: session?.user ?? null,
    role,
    organizationId,
    organizationName,
    loading,
    accessError,
    refreshOrganizationName,
    signOut: async () => {
      if (!supabase) return;
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setRole(null);
      setOrganizationId(null);
      setOrganizationName(null);
      setAccessError(null);
    }
  }), [session, role, organizationId, organizationName, loading, accessError, refreshOrganizationName]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
