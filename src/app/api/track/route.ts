import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

interface IncomingEvent {
  event_name?: string;
  path?: string;
  product_handle?: string;
  order_number?: string;
  properties?: Record<string, unknown>;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const session = body?.session;
    const sessionId = String(session?.session_id || "").trim().slice(0, 64);
    const visitorId = String(session?.visitor_id || "").trim().slice(0, 64);

    if (!sessionId || !visitorId || sessionId === "ssr") {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const nowIso = new Date().toISOString();

    // 1. Upsert session (preserve initial landing_path & UTMs on conflict by checking or updating last_seen_at)
    const { data: existingSession } = await supabaseAdmin
      .from("ydwc_sessions")
      .select("session_id")
      .eq("session_id", sessionId)
      .maybeSingle();

    if (existingSession) {
      await supabaseAdmin
        .from("ydwc_sessions")
        .update({ last_seen_at: nowIso })
        .eq("session_id", sessionId);
    } else {
      await supabaseAdmin.from("ydwc_sessions").insert({
        session_id: sessionId,
        visitor_id: visitorId,
        landing_path: String(session.landing_path || "/").slice(0, 200),
        referrer: String(session.referrer || "").slice(0, 300),
        utm_source: String(session.utm_source || "").slice(0, 80),
        utm_medium: String(session.utm_medium || "").slice(0, 80),
        utm_campaign: String(session.utm_campaign || "").slice(0, 120),
        device_type: String(session.device_type || "desktop").slice(0, 20),
        user_agent: String(session.user_agent || "").slice(0, 240),
        started_at: nowIso,
        last_seen_at: nowIso,
      });
    }

    // 2. Insert event batch (max 50 per request)
    const rawEvents: IncomingEvent[] = Array.isArray(body?.events) ? body.events.slice(0, 50) : [];
    const validEvents = rawEvents
      .map((ev) => ({
        session_id: sessionId,
        visitor_id: visitorId,
        event_name: String(ev.event_name || "").trim().slice(0, 60),
        path: String(ev.path || "").slice(0, 200),
        product_handle: String(ev.product_handle || "").slice(0, 120),
        order_number: String(ev.order_number || "").slice(0, 60),
        properties:
          ev.properties && typeof ev.properties === "object" && !Array.isArray(ev.properties)
            ? ev.properties
            : {},
      }))
      .filter((ev) => ev.event_name.length > 0);

    if (validEvents.length > 0) {
      await supabaseAdmin.from("ydwc_events").insert(validEvents);

      if (validEvents.some((e) => e.event_name === "order_completed")) {
        await supabaseAdmin
          .from("ydwc_sessions")
          .update({ converted: true, last_seen_at: nowIso })
          .eq("session_id", sessionId);
      }
    }

    // 3. Sync abandoned cart snapshot
    const cart = body?.abandonedCart;
    if (cart && typeof cart === "object") {
      const items = Array.isArray(cart.items) ? cart.items : [];
      const subtotal = Math.max(0, Number(cart.subtotal) || 0);
      const recovered = Boolean(cart.recovered);

      if (recovered) {
        await supabaseAdmin
          .from("ydwc_abandoned_carts")
          .update({ recovered: true, updated_at: nowIso })
          .eq("session_id", sessionId);

        await supabaseAdmin
          .from("ydwc_sessions")
          .update({ converted: true, last_seen_at: nowIso })
          .eq("session_id", sessionId);
      } else if (items.length > 0) {
        await supabaseAdmin.from("ydwc_abandoned_carts").upsert(
          {
            session_id: sessionId,
            visitor_id: visitorId,
            customer_phone: String(cart.customer_phone || "").slice(0, 20),
            customer_email: String(cart.customer_email || "").slice(0, 120),
            customer_name: String(cart.customer_name || "").slice(0, 100),
            items,
            subtotal,
            recovered: false,
            updated_at: nowIso,
          },
          { onConflict: "session_id" }
        );
      }
    }

    return NextResponse.json({ ok: true, ingested: validEvents.length });
  } catch {
    return NextResponse.json({ error: "Invalid tracking payload" }, { status: 400 });
  }
}
