import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

export type StaffRole = "super_admin" | "owner" | "manager";
type AuthState = {
  session: Session | null;
  user: User | null;
  role: StaffRole | null;
  organizationId: string | null;
  loading: boolean;
  accessError: string | null;
  signOut: () => Promise<void>;
  refreshAccess: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

async function resolveAccess(user: User): Promise<{ role: StaffRole; organizationId: string | null }> {
  if (!supabase) throw new Error("Supabase is not configured. Add the project URL and publishable key.");

  const { data: admin, error: adminError } = await supabase
    .from("system_admins").select("user_id").eq("user_id", user.id).eq("is_active", true).maybeSingle();
  if (adminError) throw new Error("Unable to verify your staff role. Apply the latest database migrations and try again.");
  if (admin) return { role: "super_admin", organizationId: null };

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
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);

  const refreshAccess = async () => {
    if (!session?.user) return;
    setLoading(true);
    setAccessError(null);
    try {
      const access = await resolveAccess(session.user);
      setRole(access.role);
      setOrganizationId(access.organizationId);
    } catch (error) {
      setRole(null);
      setOrganizationId(null);
      setAccessError(error instanceof Error ? error.message : "Unable to verify account access.");
    } finally {
      setLoading(false);
    }
  };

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
      } catch (error) {
        if (mounted) setAccessError(error instanceof Error ? error.message : "Unable to verify account access.");
      } finally {
        if (mounted) setLoading(false);
      }
    };

    supabase.auth.getSession().then(({ data }) => load(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void load(nextSession);
    });
    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthState>(() => ({
    session, user: session?.user ?? null, role, organizationId, loading, accessError,
    signOut: async () => {
      if (!supabase) return;
      await supabase.auth.signOut();
      setRole(null);
      setOrganizationId(null);
      setAccessError(null);
    },
    refreshAccess
  }), [session, role, organizationId, loading, accessError]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
