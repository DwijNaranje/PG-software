import { createUserClient } from "../_shared/user-client.ts";
import { isAllowedOrigin, jsonResponse } from "../_shared/http.ts";

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  if (req.method === "OPTIONS") return new Response("ok", { headers: {
    "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "http://localhost:5173",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  } });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405, origin);
  if (!isAllowedOrigin(req)) return jsonResponse({ error: "Origin not allowed" }, 403, origin);

  const authorization = req.headers.get("Authorization");
  if (!authorization) return jsonResponse({ error: "Authentication required" }, 401, origin);

  try {
    const token = authorization.replace(/^Bearer\s+/i, "");
    const supabase = createUserClient(authorization);
    const { data: userData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !userData.user) return jsonResponse({ error: "Invalid session" }, 401, origin);

    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim() : "";
    if (!name || !slug) return jsonResponse({ error: "Organization name and slug are required" }, 400, origin);

    const { data, error } = await supabase.rpc("create_organization", { p_name: name, p_slug: slug });
    if (error) return jsonResponse({ error: error.message }, 400, origin);
    return jsonResponse({ data }, 201, origin);
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "Unexpected error" }, 500, origin);
  }
});
