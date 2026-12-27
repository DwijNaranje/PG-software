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
  if (!url || !serviceKey) return response({ error: "Server configuration is incomplete. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for this Edge Function." }, 500);

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return response({ error: "Authentication required." }, 401);

  const adminClient = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: authData, error: authError } = await adminClient.auth.getUser(token);
  if (authError || !authData.user) return response({ error: "Your session is invalid. Sign in again." }, 401);

  const { data: adminRole, error: roleError } = await adminClient
    .from("system_admins").select("user_id").eq("user_id", authData.user.id).eq("is_active", true).maybeSingle();
  if (roleError || !adminRole) return response({ error: "Only an active Super Admin can manage staff accounts." }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return response({ error: "Invalid request body." }, 400); }

  if (body.action === "list_organizations") {
    const { data, error } = await adminClient.from("organizations").select("id,name,slug").order("name");
    if (error) return response({ error: error.message }, 400);
    return response({ organizations: data || [] });
  }
  if (body.action !== "create_staff") return response({ error: "Unsupported administrator action." }, 400);

  const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const role = body.role;
  if (!fullName || fullName.length > 100) return response({ error: "Enter a valid full name (maximum 100 characters)." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return response({ error: "Enter a valid email address." }, 400);
  if (password.length < 8) return response({ error: "Password must be at least 8 characters." }, 400);
  if (role !== "owner" && role !== "manager") return response({ error: "Super Admin can create only Owner and Manager accounts." }, 400);

  let organizationId = typeof body.organizationId === "string" ? body.organizationId : "";
  let createdOrganizationId: string | null = null;
  const { data: userResult, error: userError } = await adminClient.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: fullName }
  });
  if (userError || !userResult.user) return response({ error: userError?.message || "Unable to create the authentication user." }, 400);
  const createdUserId = userResult.user.id;

  try {
    if (role === "owner") {
      const organizationName = typeof body.organizationName === "string" ? body.organizationName.trim() : "";
      if (!organizationName || organizationName.length > 100) throw new Error("Enter a valid PG / organization name (maximum 100 characters).");
      const baseSlug = organizationName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
      if (!baseSlug) throw new Error("The organization name must contain letters or numbers.");
      const slug = baseSlug + "-" + crypto.randomUUID().slice(0, 8);
      const { data: org, error: orgError } = await adminClient.from("organizations").insert({ name: organizationName, slug }).select("id").single();
      if (orgError || !org) throw new Error(orgError?.message || "Unable to create organization.");
      organizationId = org.id;
      createdOrganizationId = org.id;
      const { error: settingsError } = await adminClient.from("organization_settings").insert({ organization_id: organizationId });
      if (settingsError) throw new Error(settingsError.message);
    } else {
      if (!organizationId) throw new Error("Select an organization for this Manager.");
      const { data: org, error: orgError } = await adminClient.from("organizations").select("id").eq("id", organizationId).eq("status", "active").maybeSingle();
      if (orgError || !org) throw new Error("The selected organization was not found or is inactive.");
    }

    const { error: membershipError } = await adminClient.from("organization_members").insert({
      organization_id: organizationId, user_id: createdUserId, role, status: "active", joined_at: new Date().toISOString()
    });
    if (membershipError) throw new Error(membershipError.message);
    return response({ success: true, message: role === "owner" ? "Owner account and organization created successfully." : "Manager account created and assigned successfully.", userId: createdUserId, organizationId });
  } catch (error) {
    if (createdOrganizationId) await adminClient.from("organizations").delete().eq("id", createdOrganizationId);
    await adminClient.auth.admin.deleteUser(createdUserId);
    return response({ error: error instanceof Error ? error.message : "Unable to create staff account." }, 400);
  }
});
