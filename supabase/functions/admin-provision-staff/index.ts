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

  const superAdminEmail = "dwijnaranjex12@gmail.com";
  const { data: adminRecord, error: adminRecordError } = await adminClient
    .from("system_admins")
    .select("user_id")
    .eq("user_id", authData.user.id)
    .eq("is_active", true)
    .maybeSingle();
  if (adminRecordError) {
    return response({ error: "Could not verify Super Admin access. Confirm the system_admins migration has been applied: " + adminRecordError.message }, 500);
  }
  if (!adminRecord || (authData.user.email || "").trim().toLowerCase() !== superAdminEmail) {
    return response({ error: "Only an active, registered Super Admin can assign Owner and Manager roles." }, 403);
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return response({ error: "Invalid request body." }, 400); }

  const getGokulPgOrganization = async () => {
    const bySlug = await adminClient.from("organizations")
      .select("id,name,slug").eq("slug", "gokul-pg").maybeSingle();
    if (bySlug.error) throw new Error("Could not find Gokul PG organization: " + bySlug.error.message);
    if (bySlug.data) {
      if (bySlug.data.name !== "Gokul PG") {
        const renamed = await adminClient.from("organizations").update({ name: "Gokul PG" }).eq("id", bySlug.data.id);
        if (renamed.error) throw new Error("Could not standardize organization name: " + renamed.error.message);
      }
      return { ...bySlug.data, name: "Gokul PG", slug: "gokul-pg" };
    }

    const byName = await adminClient.from("organizations")
      .select("id,name,slug").eq("name", "Gokul PG").order("created_at").limit(1).maybeSingle();
    if (byName.error) throw new Error("Could not find Gokul PG organization: " + byName.error.message);
    if (byName.data) {
      const normalized = await adminClient.from("organizations")
        .update({ name: "Gokul PG", slug: "gokul-pg", status: "active" }).eq("id", byName.data.id)
        .select("id,name,slug").single();
      if (normalized.error) throw new Error("Could not standardize organization: " + normalized.error.message);
      return normalized.data;
    }

    const existing = await adminClient.from("organizations")
      .select("id,name,slug").eq("status", "active").order("created_at").limit(1).maybeSingle();
    if (existing.error) throw new Error("Could not inspect existing organizations: " + existing.error.message);
    if (existing.data) {
      const normalized = await adminClient.from("organizations")
        .update({ name: "Gokul PG", slug: "gokul-pg" }).eq("id", existing.data.id)
        .select("id,name,slug").single();
      if (normalized.error) throw new Error("Could not convert the existing organization to Gokul PG: " + normalized.error.message);
      return normalized.data;
    }

    const created = await adminClient.from("organizations")
      .insert({ name: "Gokul PG", slug: "gokul-pg", status: "active" })
      .select("id,name,slug").single();
    if (created.error) throw new Error("Could not create Gokul PG organization: " + created.error.message);
    const settings = await adminClient.from("organization_settings")
      .insert({ organization_id: created.data.id });
    if (settings.error) {
      await adminClient.from("organizations").delete().eq("id", created.data.id);
      throw new Error("Could not create Gokul PG settings: " + settings.error.message);
    }
    return created.data;
  };

  if (body.action === "list_assignable_users") {
    const [usersResult, membershipsResult] = await Promise.all([
      adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      adminClient.from("organization_members").select("id,user_id,organization_id,role,status").in("status", ["active", "invited"])
    ]);
    if (usersResult.error) return response({ error: "Could not read Supabase Auth users: " + usersResult.error.message }, 400);
    if (membershipsResult.error) return response({ error: "Could not read organization memberships: " + membershipsResult.error.message }, 400);
    let gokulOrganization;
    try { gokulOrganization = await getGokulPgOrganization(); }
    catch (error) { return response({ error: error instanceof Error ? error.message : "Could not initialize Gokul PG." }, 400); }

    const membershipsByUser = new Map<string, typeof membershipsResult.data>();
    for (const membership of membershipsResult.data || []) {
      const existing = membershipsByUser.get(membership.user_id) || [];
      existing.push(membership);
      membershipsByUser.set(membership.user_id, existing);
    }
    const organizationNames = new Map([[gokulOrganization.id, "Gokul PG"]]);
    const users = (usersResult.data.users || [])
      .filter((user) => (user.email || "").trim().toLowerCase() !== superAdminEmail)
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
    return response({ users, organization: gokulOrganization });
  }

  if (body.action === "remove_role") {
    const userId = typeof body.userId === "string" ? body.userId : "";
    if (!userId) return response({ error: "Select a staff account to remove." }, 400);
    if (userId === authData.user.id) return response({ error: "The Super Admin account cannot be removed from staff roles here." }, 400);
    const { data: targetUser, error: targetError } = await adminClient.auth.admin.getUserById(userId);
    if (targetError || !targetUser.user) return response({ error: "Selected Auth user was not found." }, 404);
    if ((targetUser.user.email || "").trim().toLowerCase() === superAdminEmail) {
      return response({ error: "The platform administrator account cannot be removed as staff." }, 400);
    }
    const { data: memberships, error: membershipsError } = await adminClient.from("organization_members")
      .select("id,role").eq("user_id", userId).in("status", ["active", "invited"]);
    if (membershipsError) return response({ error: "Could not find this user's staff role: " + membershipsError.message }, 400);
    if (!memberships?.length) return response({ error: "This user does not have an active staff role." }, 404);
    if (memberships.some((membership) => membership.role === "owner")) {
      const { count, error: ownerCountError } = await adminClient.from("organization_members")
        .select("id", { count: "exact", head: true }).eq("role", "owner").eq("status", "active");
      if (ownerCountError) return response({ error: "Could not verify active Owner count: " + ownerCountError.message }, 400);
      const removingActiveOwner = memberships.some((membership) => membership.role === "owner");
      if (removingActiveOwner && (count || 0) <= 1) {
        return response({ error: "Assign another Owner before removing the last active Owner." }, 409);
      }
    }
    const ids = memberships.map((membership) => membership.id);
    const { error: deleteError } = await adminClient.from("organization_members").delete().in("id", ids);
    if (deleteError) return response({ error: "Could not remove staff role: " + deleteError.message }, 400);
    return response({
      success: true,
      message: (targetUser.user.email || "Selected user") + " has been removed from the " + memberships.map((membership) => membership.role).join(" and ") + " role. Their Auth account and password were not deleted.",
      userId
    });
  }

  if (body.action !== "assign_role") return response({ error: "Unsupported administrator action." }, 400);
  const userId = typeof body.userId === "string" ? body.userId : "";
  const role = body.role;
  if (!userId || (role !== "owner" && role !== "manager")) {
    return response({ error: "Select a registered Auth user and choose Owner or Manager." }, 400);
  }
  let organizationId = "";
  if (userId === authData.user.id) return response({ error: "A Super Admin cannot assign a staff role to their own account." }, 400);

  const { data: targetUser, error: targetError } = await adminClient.auth.admin.getUserById(userId);
  if (targetError || !targetUser.user) return response({ error: "Selected Auth user was not found." }, 404);
  if ((targetUser.user.email || "").trim().toLowerCase() === superAdminEmail) return response({ error: "The platform administrator account cannot be assigned as staff." }, 400);
  const { data: priorMemberships, error: priorError } = await adminClient.from("organization_members")
    .select("id,status").eq("user_id", userId).in("status", ["active", "invited"]);
  if (priorError) return response({ error: priorError.message }, 400);
  if (priorMemberships && priorMemberships.length > 1) {
    return response({ error: "This user has multiple active or invited memberships. Clean up duplicate memberships before assigning a single role." }, 409);
  }

  let org;
  try { org = await getGokulPgOrganization(); }
  catch (error) { return response({ error: error instanceof Error ? error.message : "Could not initialize Gokul PG." }, 400); }
  organizationId = org.id;

  const fullName = String(targetUser.user.user_metadata?.full_name || targetUser.user.user_metadata?.name || "");
  const { error: profileError } = await adminClient.from("profiles")
    .upsert({ id: userId, full_name: fullName || null }, { onConflict: "id" });
  if (profileError) {
    return response({ error: "Could not prepare the user profile: " + profileError.message }, 400);
  }

  const membershipPayload = { organization_id: organizationId, user_id: userId, role, status: "active", joined_at: new Date().toISOString() };
  const membershipQuery = priorMemberships?.[0]
    ? adminClient.from("organization_members").update(membershipPayload).eq("id", priorMemberships[0].id)
    : adminClient.from("organization_members").insert(membershipPayload);
  const { error: membershipError } = await membershipQuery;
  if (membershipError) {
    return response({ error: "Could not assign staff role: " + membershipError.message }, 400);
  }

  return response({
    success: true,
    message: (targetUser.user.email || "Selected user") + " is now assigned as " + role + ".",
    userId, organizationId, role, organization: "Gokul PG"
  });
});
