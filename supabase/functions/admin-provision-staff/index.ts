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
  if (!url || !serviceKey) return response({ error: "Supabase Edge Function secrets are missing: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured." }, 500);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return response({ error: "Authentication required. Sign in again." }, 401);
  const adminClient = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: authData, error: authError } = await adminClient.auth.getUser(token);
  if (authError || !authData.user) return response({ error: "Your session is invalid. Sign out and sign in again." }, 401);

  const { data: adminRole, error: roleError } = await adminClient.from("system_admins")
    .select("user_id").eq("user_id", authData.user.id).eq("is_active", true).maybeSingle();
  if (roleError || !adminRole) return response({ error: "This Supabase project does not recognize your account as an active Super Admin. Check the app's Supabase project URL and system_admins record." }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return response({ error: "Invalid request body." }, 400); }

  if (body.action === "list_assignable_users") {
    const [usersResult, membershipsResult, adminsResult, organizationsResult] = await Promise.all([
      adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      adminClient.from("organization_members").select("id,user_id,organization_id,role,status").in("status", ["active", "invited"]),
      adminClient.from("system_admins").select("user_id"),
      adminClient.from("organizations").select("id,name,slug").eq("status", "active").order("name")
    ]);
    if (usersResult.error) return response({ error: "Could not read Supabase Auth users: " + usersResult.error.message }, 400);
    if (membershipsResult.error) return response({ error: "Could not read organization memberships: " + membershipsResult.error.message }, 400);
    if (adminsResult.error) return response({ error: "Could not read administrator assignments: " + adminsResult.error.message }, 400);
    if (organizationsResult.error) return response({ error: "Could not read organizations: " + organizationsResult.error.message }, 400);

    const platformAdmins = new Set((adminsResult.data || []).map((row) => row.user_id));
    const membershipsByUser = new Map<string, typeof membershipsResult.data>();
    for (const membership of membershipsResult.data || []) {
      const existing = membershipsByUser.get(membership.user_id) || [];
      existing.push(membership);
      membershipsByUser.set(membership.user_id, existing);
    }
    const organizationNames = new Map((organizationsResult.data || []).map((org) => [org.id, org.name]));
    const users = (usersResult.data.users || [])
      .filter((user) => !platformAdmins.has(user.id))
      .map((user) => {
        const memberships = membershipsByUser.get(user.id) || [];
        const current = memberships[0];
        return {
          id: user.id,
          email: user.email || "",
          fullName: String(user.user_metadata?.full_name || user.user_metadata?.name || ""),
          assignedRole: current?.role || "",
          organizationId: current?.organization_id || "",
          organizationName: current ? organizationNames.get(current.organization_id) || "" : "",
          hasMultipleMemberships: memberships.length > 1
        };
      })
      .filter((user) => user.email);
    return response({ users, organizations: organizationsResult.data || [] });
  }

  if (body.action !== "assign_role") return response({ error: "Unsupported administrator action." }, 400);
  const userId = typeof body.userId === "string" ? body.userId : "";
  let organizationId = typeof body.organizationId === "string" ? body.organizationId : "";
  const role = body.role;
  if (!userId || (role !== "owner" && role !== "manager") || (role === "manager" && !organizationId)) {
    return response({ error: "Select a registered user and a role. Managers must also be assigned to an existing organization." }, 400);
  }
  if (userId === authData.user.id) return response({ error: "A Super Admin cannot assign a staff role to their own account." }, 400);

  const { data: existingAdmin, error: existingAdminError } = await adminClient.from("system_admins")
    .select("user_id").eq("user_id", userId).maybeSingle();
  if (existingAdminError) return response({ error: existingAdminError.message }, 400);
  if (existingAdmin) return response({ error: "This account is a platform administrator and cannot be assigned as staff." }, 400);

  const { data: targetUser, error: targetError } = await adminClient.auth.admin.getUserById(userId);
  if (targetError || !targetUser.user) return response({ error: "Selected Auth user was not found." }, 404);
  const { data: priorMemberships, error: priorError } = await adminClient.from("organization_members")
    .select("id,status").eq("user_id", userId).in("status", ["active", "invited"]);
  if (priorError) return response({ error: priorError.message }, 400);
  if (priorMemberships && priorMemberships.length > 1) {
    return response({ error: "This user has multiple active or invited memberships. Clean up duplicate memberships before assigning a single role." }, 409);
  }

  let createdOrganizationId: string | null = null;
  if (role === "owner" && !organizationId) {
    const { data: existingOrganizations, error: listOrgError } = await adminClient.from("organizations")
      .select("id,name").eq("status", "active").order("created_at").limit(1);
    if (listOrgError) return response({ error: "Could not check existing organizations: " + listOrgError.message }, 400);
    if (existingOrganizations?.[0]) {
      organizationId = existingOrganizations[0].id;
    } else {
      const { data: organization, error: createOrgError } = await adminClient.from("organizations")
        .insert({ name: "Gokul PG", slug: "gokul-pg" }).select("id").single();
      if (createOrgError || !organization) return response({ error: "Could not initialize the first organization: " + (createOrgError?.message || "unknown database error") }, 400);
      organizationId = organization.id;
      createdOrganizationId = organization.id;
      const { error: settingsError } = await adminClient.from("organization_settings").insert({ organization_id: organizationId });
      if (settingsError) {
        await adminClient.from("organizations").delete().eq("id", organizationId);
        return response({ error: "Could not create organization settings: " + settingsError.message }, 400);
      }
    }
  }

  const { data: org, error: orgError } = await adminClient.from("organizations")
    .select("id").eq("id", organizationId).eq("status", "active").maybeSingle();
  if (orgError || !org) {
    if (createdOrganizationId) await adminClient.from("organizations").delete().eq("id", createdOrganizationId);
    return response({ error: "Selected organization was not found or is inactive." }, 400);
  }

  const fullName = String(targetUser.user.user_metadata?.full_name || targetUser.user.user_metadata?.name || "");
  const { error: profileError } = await adminClient.from("profiles")
    .upsert({ id: userId, full_name: fullName || null }, { onConflict: "id" });
  if (profileError) {
    if (createdOrganizationId) await adminClient.from("organizations").delete().eq("id", createdOrganizationId);
    return response({ error: "Could not prepare the user profile: " + profileError.message }, 400);
  }

  const membershipPayload = { organization_id: organizationId, user_id: userId, role, status: "active", joined_at: new Date().toISOString() };
  const membershipQuery = priorMemberships?.[0]
    ? adminClient.from("organization_members").update(membershipPayload).eq("id", priorMemberships[0].id)
    : adminClient.from("organization_members").insert(membershipPayload);
  const { error: membershipError } = await membershipQuery;
  if (membershipError) {
    if (createdOrganizationId) await adminClient.from("organizations").delete().eq("id", createdOrganizationId);
    return response({ error: "Could not assign staff role: " + membershipError.message }, 400);
  }

  return response({
    success: true,
    message: (targetUser.user.email || "Selected user") + " is now assigned as " + role + ".",
    userId, organizationId, role, organizationCreated: Boolean(createdOrganizationId)
  });
});
