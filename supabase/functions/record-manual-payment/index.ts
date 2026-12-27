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
    const amount = Number(body.amount);
    if (!body.organization_id || !body.resident_id || !body.invoice_id ||
        !body.idempotency_key || !Number.isFinite(amount) || amount <= 0) {
      return jsonResponse({ error: "Required payment details are missing or invalid" }, 400, origin);
    }
    const { data, error } = await supabase.rpc("record_manual_rent_payment", {
      p_organization_id: body.organization_id,
      p_resident_id: body.resident_id,
      p_invoice_id: body.invoice_id,
      p_amount: amount,
      p_payment_method: body.payment_method,
      p_transaction_reference: body.transaction_reference ?? null,
      p_payment_date: body.payment_date ?? new Date().toISOString(),
      p_idempotency_key: body.idempotency_key,
      p_notes: body.notes ?? null,
    });
    if (error) return jsonResponse({ error: error.message }, 400, origin);
    return jsonResponse({ data }, 200, origin);
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "Unexpected error" }, 500, origin);
  }
});
