// Supabase Edge Function: submit-public-request
// Deploy with: supabase functions deploy submit-public-request
// Required secret: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (provided automatically by Supabase).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    const kind = body?.kind;
    const payload = body?.payload;
    if (!["order", "quote"].includes(kind) || !payload || typeof payload !== "object" || Array.isArray(payload)) {
      return json({ error: "Invalid request payload" }, 400);
    }

    // Bound request size and require the core contact fields.
    if (JSON.stringify(payload).length > 50000) return json({ error: "Request is too large" }, 413);
    const email = kind === "order" ? payload.customerEmail : payload.email;
    const name = kind === "order" ? payload.customerName : payload.fullName;
    if (typeof name !== "string" || !name.trim() || typeof email !== "string" || !email.includes("@")) {
      return json({ error: "A valid name and email are required" }, 400);
    }
    if (typeof payload.id !== "string" || !/^[A-Za-z0-9_-]{4,80}$/.test(payload.id)) {
      return json({ error: "Invalid request reference" }, 400);
    }

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return json({ error: "Server is not configured" }, 500);

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { error } = await admin.from("public_requests").insert({
      id: payload.id,
      kind,
      payload,
    });
    if (error) {
      console.error("Request insert failed:", error.message);
      return json({ error: "Could not save request" }, 500);
    }

    return json({ ok: true, id: payload.id, status: "received_by_server" }, 201);
  } catch (error) {
    console.error("Unexpected request error:", error);
    return json({ error: "Invalid request" }, 400);
  }
});
