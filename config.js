/*
 * A&T — Hiring Services public configuration
 * Replace placeholders with values from Supabase > Project Settings > API.
 * NEVER place service_role keys, Resend API keys, or WhatsApp tokens here.
 */
window.AT_SUPABASE_URL = "https://jowertmucspohkpjqsbb.supabase.co";
window.AT_SUPABASE_ANON_KEY = "sb_publishable_Px1x23EQD0Gn32nFMsu5gg_gQZNxHRz";
window.AT_OWNER_EMAIL = "owner@athiringservices.co.za";
```[cite: 4]

#### 2. `AT_Hiring_Services/.env.example`
```env
# Configure server-side secrets with: supabase secrets set KEY=value
# Never put any of these in config.js or browser code.
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=SERVER_ONLY_SERVICE_ROLE_KEY
OWNER_NOTIFICATION_EMAIL=owner@athiringservices.co.za
RESEND_API_KEY=
RESEND_FROM_EMAIL=A&T Hiring Services <bookings@your-verified-domain.co.za>
```[cite: 3]

#### 3. `AT_Hiring_Services/.gitignore`
```gitignore
.env
.env.*
!.env.example
node_modules/
.DS_Store
```[cite: 3]

#### 4. `AT_Hiring_Services/supabase/migrations/0001_initial_schema.sql`
```sql
-- A&T — Hiring Services Initial Schema & Row Level Security
create table if not exists public.app_data (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.public_requests (
  id text primary key,
  kind text not null check (kind in ('order', 'quote')),
  event_date date not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create or replace function public.is_at_owner()
returns boolean
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'owner@athiringservices.co.za';
$$;

alter table public.app_data enable row level security;
alter table public.public_requests enable row level security;

-- Public storefront can read catalogue, pricing, delivery settings, backdrop dimensions & CMS copy
drop policy if exists "Public read storefront config" on public.app_data;
create policy "Public read storefront config"
  on public.app_data
  for select
  using (
    key in (
      'products',
      'runner_colours',
      'cms',
      'delivery_settings',
      'backdrop_dimensions',
      'blocked_dates'
    )
  );

-- Only authenticated owner can read or write private settings, orders, quotes & audit logs
drop policy if exists "Owner full access app_data" on public.app_data;
create policy "Owner full access app_data"
  on public.app_data
  for all
  using (public.is_at_owner())
  with check (public.is_at_owner());

-- Public visitors cannot select/enumerate private customer requests; owner has full access
drop policy if exists "Owner read public_requests" on public.public_requests;
create policy "Owner read public_requests"
  on public.public_requests
  for select
  using (public.is_at_owner());

drop policy if exists "Owner update public_requests" on public.public_requests;
create policy "Owner update public_requests"
  on public.public_requests
  for update
  using (public.is_at_owner())
  with check (public.is_at_owner());

drop policy if exists "Owner delete public_requests" on public.public_requests;
create policy "Owner delete public_requests"
  on public.public_requests
  for delete
  using (public.is_at_owner());
```[cite: 7]

#### 5. `AT_Hiring_Services/supabase/functions/submit-public-request/index.ts`
```typescript
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function getSouthAfricaTodayISO(): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Johannesburg",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY") || "";
    const resendFrom = Deno.env.get("RESEND_FROM_EMAIL") || "";
    const ownerEmail = Deno.env.get("OWNER_NOTIFICATION_EMAIL") || "";

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const body = await req.json();
    const kind = body?.kind === "quote" ? "quote" : "order";
    const incoming = body?.payload || {};

    const eventDate = String(incoming.eventDate || "").trim();
    const todaySA = getSouthAfricaTodayISO();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || eventDate < todaySA) {
      return new Response(
        JSON.stringify({ error: `Invalid or past event date (${todaySA} SAST minimum).` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Load server-side products, delivery charges & blocked dates
    const { data: configRows } = await adminClient
      .from("app_data")
      .select("key, value")
      .in("key", ["products", "delivery_settings", "blocked_dates"]);

    const configMap = Object.fromEntries((configRows || []).map((r) => [r.key, r.value]));
    const serverProducts: Array<{ id: string; price: number | null; totalStock: number; status: string }> =
      Array.isArray(configMap.products) ? configMap.products : [];
    const deliverySettings = configMap.delivery_settings || {
      deliveryToVenueFee: 0,
      deliveryFromVenueFee: 0,
    };
    const blockedDates: string[] = Array.isArray(configMap.blocked_dates) ? configMap.blocked_dates : [];

    if (blockedDates.includes(eventDate)) {
      return new Response(
        JSON.stringify({ error: "Selected event date is blocked out for bookings." }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const id = String(incoming.id || `${kind === "quote" ? "QTE" : "ORD"}-${crypto.randomUUID().slice(0, 8)}`);
    const invoicePreference =
      incoming.invoicePreference === "none" ? "none" : "email";

    let verifiedPayload = {
      ...incoming,
      id,
      status: kind === "quote" ? "Pending Review" : "Pending Confirmation",
      invoicePreference,
      createdAt: new Date().toISOString(),
    };

    if (kind === "order") {
      const items = Array.isArray(incoming.items) ? incoming.items : [];
      if (items.length === 0) {
        return new Response(
          JSON.stringify({ error: "Order must contain at least one item." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Compute confirmed bookings stock for this date
      const { data: existingOrders } = await adminClient
        .from("public_requests")
        .select("payload")
        .eq("kind", "order")
        .eq("event_date", eventDate);

      const confirmedStatuses = new Set(["Confirmed", "Invoice Sent", "Paid"]);
      const reservedByProduct: Record<string, number> = {};
      for (const row of existingOrders || []) {
        const p = row.payload || {};
        if (confirmedStatuses.has(p.status)) {
          for (const it of p.items || []) {
            reservedByProduct[it.productId] = (reservedByProduct[it.productId] || 0) + (Number(it.quantity) || 0);
          }
        }
      }

      const validatedItems = items.map((item: any) => {
        const prod = serverProducts.find((sp) => sp.id === item.productId);
        const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
        const unitPrice =
          prod && prod.price !== null && prod.price !== undefined && prod.price !== ""
            ? Number(prod.price)
            : null;
        return {
          productId: item.productId,
          name: String(item.name || "Rental Item"),
          selectedColour: item.selectedColour ? String(item.selectedColour) : null,
          customSpec: item.customSpec ? String(item.customSpec) : null,
          quantity: qty,
          unitPrice,
        };
      });

      const fulfilmentMethod = String(incoming.fulfilmentMethod || "Drop-off & Collection (Free)");
      let deliveryToVenueCharge = 0;
      let deliveryFromVenueCharge = 0;
      if (fulfilmentMethod === "Delivery to Venue") {
        deliveryToVenueCharge = Number(deliverySettings.deliveryToVenueFee || 0);
      } else if (fulfilmentMethod === "Delivery from Venue") {
        deliveryFromVenueCharge = Number(deliverySettings.deliveryFromVenueFee || 0);
      } else if (fulfilmentMethod === "Delivery to & from Venue") {
        deliveryToVenueCharge = Number(deliverySettings.deliveryToVenueFee || 0);
        deliveryFromVenueCharge = Number(deliverySettings.deliveryFromVenueFee || 0);
      }

      const itemsSubtotal = validatedItems.reduce(
        (sum, it) => sum + (it.unitPrice !== null ? it.unitPrice * it.quantity : 0),
        0
      );
      const additionalCharges = deliveryToVenueCharge + deliveryFromVenueCharge;
      const estimatedTotal = itemsSubtotal + additionalCharges;

      verifiedPayload = {
        ...verifiedPayload,
        items: validatedItems,
        deliveryToVenueCharge,
        deliveryFromVenueCharge,
        additionalCharges,
        estimatedTotal,
        isEstimate: true,
        invoiceSent: false,
      };
    }

    const { error: insertError } = await adminClient.from("public_requests").insert({
      id,
      kind,
      event_date: eventDate,
      payload: verifiedPayload,
    });

    if (insertError) {
      throw new Error(insertError.message);
    }

    // Send owner email & optional customer email invoice via Resend
    let emailSent = false;
    if (resendApiKey && resendFrom) {
      const itemsHtml = (verifiedPayload.items || [])
        .map(
          (i: any) =>
            `<li>${i.quantity}x ${i.name}${i.selectedColour ? ` (${i.selectedColour})` : ""} — ${
              i.unitPrice !== null ? `R ${(i.unitPrice * i.quantity).toFixed(2)}` : "TBD"
            }</li>`
        )
        .join("");

      const summaryHtml = `
        <p><strong>Reference:</strong> ${verifiedPayload.invoiceNumber || verifiedPayload.id}</p>
        <p><strong>Client:</strong> ${verifiedPayload.customerName || verifiedPayload.fullName || ""} (${verifiedPayload.customerEmail || verifiedPayload.email || ""})</p>
        <p><strong>WhatsApp Contact:</strong> ${verifiedPayload.customerPhone || verifiedPayload.phone || ""}</p>
        <p><strong>Event Date:</strong> ${eventDate}</p>
        <p><strong>Occasion:</strong> ${verifiedPayload.eventType || ""}${verifiedPayload.otherEventType ? ` — ${verifiedPayload.otherEventType}` : ""}</p>
        <p><strong>Location:</strong> ${verifiedPayload.venueName || ""} · ${verifiedPayload.suburb || ""}, ${verifiedPayload.cityOrTown || ""}</p>
        ${itemsHtml ? `<ul>${itemsHtml}</ul>` : ""}
        ${kind === "order" ? `<p><strong>Estimated Total (subject to confirmation):</strong> R ${Number(verifiedPayload.estimatedTotal || 0).toFixed(2)}</p>` : ""}
      `;

      if (ownerEmail) {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: resendFrom,
            to: [ownerEmail],
            subject: `New ${kind === "quote" ? "Quote Request" : "Order"} (${id}) — A&T Hiring Services`,
            html: `<h2>New ${kind === "quote" ? "Quotation Request" : "Rental Order"}</h2>${summaryHtml}`,
          }),
        });
      }

      const clientEmail = verifiedPayload.customerEmail || verifiedPayload.email;
      if (kind === "order" && invoicePreference === "email" && clientEmail) {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: resendFrom,
            to: [clientEmail],
            subject: `Estimated Invoice ${verifiedPayload.invoiceNumber} — A&T Hiring Services`,
            html: `<h2>A&T — Hiring Services (Estimated Invoice)</h2><p>This total is an estimate and subject to final confirmation by A&T — Hiring Services.</p>${summaryHtml}`,
          }),
        });
        emailSent = res.ok;
      }
    }

    return new Response(
      JSON.stringify({ ok: true, id, emailSent, order: kind === "order" ? verifiedPayload : undefined }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message || "Server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
