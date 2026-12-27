import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Method not allowed." }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return response({ error: "Server configuration is incomplete. Configure the Supabase Edge Function secrets." }, 500);
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return response({ error: "Authentication required." }, 401);

  const adminClient = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: authData, error: authError } = await adminClient.auth.getUser(token);
  if (authError || !authData.user) return response({ error: "Your session is invalid. Sign in again." }, 401);
  const { data: adminRole, error: roleError } = await adminClient.from("system_admins")
    .select("user_id").eq("user_id", authData.user.id).eq("is_active", true).maybeSingle();
  if (roleError || !adminRole) return response({ error: "Only an active Super Admin can assign staff roles." }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return response({ error: "Invalid request body." }, 400); }

  if (body.action === "list_assignable_users") {
    const [usersResult, membershipsResult, adminsResult, organizationsResult] = await Promise.all([
      adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      adminClient.from("organization_members").select("user_id").in("status", ["active", "invited"]),
      adminClient.from("system_admins").select("user_id"),
      adminClient.from("organizations").select("id,name,slug").eq("status", "active").order("name")
    ]);
    if (usersResult.error) return response({ error: usersResult.error.message }, 400);
    if (membershipsResult.error) return response({ error: membershipsResult.error.message }, 400);
    if (adminsResult.error) return response({ error: adminsResult.error.message }, 400);
    if (organizationsResult.error) return response({ error: organizationsResult.error.message }, 400);
    const assigned = new Set([
      ...(membershipsResult.data || []).map((row) => row.user_id),
      ...(adminsResult.data || []).map((row) => row.user_id)
    ]);
    const users = (usersResult.data.users || [])
      .filter((user) => !assigned.has(user.id))
      .map((user) => ({
        id: user.id,
        email: user.email || "",
        fullName: String(user.user_metadata?.full_name || user.user_metadata?.name || "")
      }))
      .filter((user) => user.email);
    return response({ users, organizations: organizationsResult.data || [] });
  }

  if (body.action !== "assign_role") return response({ error: "Unsupported administrator action." }, 400);
  const userId = typeof body.userId === "string" ? body.userId : "";
  const organizationId = typeof body.organizationId === "string" ? body.organizationId : "";
  const role = body.role;
  if (!userId || !organizationId || (role !== "owner" && role !== "manager")) {
    return response({ error: "Select a registered user, an organization and either Owner or Manager." }, 400);
  }
  if (userId === authData.user.id) return response({ error: "A Super Admin cannot assign a staff role to their own account." }, 400);

  const { data: existingAdmin, error: existingAdminError } = await adminClient.from("system_admins")
    .select("user_id").eq("user_id", userId).maybeSingle();
  if (existingAdminError) return response({ error: existingAdminError.message }, 400);
  if (existingAdmin) return response({ error: "This account is a platform administrator and cannot be assigned as staff." }, 400);

  const { data: targetUser, error: targetError } = await adminClient.auth.admin.getUserById(userId);
  if (targetError || !targetUser.user) return response({ error: "Selected Auth user was not found." }, 404);
  const { data: org, error: orgError } = await adminClient.from("organizations")
    .select("id").eq("id", organizationId).eq("status", "active").maybeSingle();
  if (orgError || !org) return response({ error: "Selected organization was not found or is inactive." }, 400);

  const { data: priorMemberships, error: priorError } = await adminClient.from("organization_members")
    .select("id,status").eq("user_id", userId).in("status", ["active", "invited"]);
  if (priorError) return response({ error: priorError.message }, 400);
  if (priorMemberships && priorMemberships.length > 0) {
    return response({ error: "This user already has a staff role assigned. Revoke their existing membership before assigning another role." }, 409);
  }

  const fullName = String(targetUser.user.user_metadata?.full_name || targetUser.user.user_metadata?.name || "");
  const { error: profileError } = await adminClient.from("profiles")
    .upsert({ id: userId, full_name: fullName || null }, { onConflict: "id" });
  if (profileError) return response({ error: profileError.message }, 400);

  const { error: membershipError } = await adminClient.from("organization_members").insert({
    organization_id: organizationId, user_id: userId, role, status: "active", joined_at: new Date().toISOString()
  });
  if (membershipError) return response({ error: membershipError.message }, 400);

  return response({
    success: true,
    message: (targetUser.user.email || "Selected user") + " is now assigned as " + role + " for the selected organization.",
    userId, organizationId, role
  });
});
