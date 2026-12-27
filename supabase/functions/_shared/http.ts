export const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function jsonResponse(body: unknown, status = 200, origin = "") {
  const configuredOrigin = Deno.env.get("APP_ORIGIN") ?? "http://localhost:5173";
  const headers = new Headers({
    "Content-Type": "application/json",
    ...corsHeaders,
    "Access-Control-Allow-Origin": origin === configuredOrigin ? origin : configuredOrigin,
    "Vary": "Origin",
  });
  return new Response(JSON.stringify(body), { status, headers });
}

export function isAllowedOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const configuredOrigin = Deno.env.get("APP_ORIGIN") ?? "http://localhost:5173";
  return !origin || origin === configuredOrigin;
}
