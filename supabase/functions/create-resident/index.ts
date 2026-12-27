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
    const required = ["organization_id","property_id","room_id","bed_id","full_name","phone","joining_date"];
    for (const field of required) {
      if (!body[field]) return jsonResponse({ error: field + " is required" }, 400, origin);
    }
    const rent = Number(body.monthly_rent);
    const deposit = Number(body.security_deposit ?? 0);
    const billingDay = Number(body.billing_day ?? 5);
    if (!Number.isFinite(rent) || rent < 0 || !Number.isFinite(deposit) || deposit < 0 ||
        !Number.isInteger(billingDay) || billingDay < 1 || billingDay > 28) {
      return jsonResponse({ error: "Invalid rent, deposit or billing day" }, 400, origin);
    }

    const { data, error } = await supabase.rpc("create_resident_with_allocation", {
      p_organization_id: body.organization_id,
      p_property_id: body.property_id,
      p_room_id: body.room_id,
      p_bed_id: body.bed_id,
      p_full_name: body.full_name,
      p_phone: body.phone,
      p_whatsapp_number: body.whatsapp_number ?? null,
      p_email: body.email ?? null,
      p_joining_date: body.joining_date,
      p_monthly_rent: rent,
      p_security_deposit: deposit,
      p_billing_day: billingDay,
    });
    if (error) return jsonResponse({ error: error.message }, 400, origin);
    return jsonResponse({ data }, 201, origin);
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "Unexpected error" }, 500, origin);
  }
});
