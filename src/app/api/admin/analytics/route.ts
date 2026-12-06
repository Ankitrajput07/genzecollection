import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const days = Math.min(90, Math.max(1, Number(searchParams.get("days") || "7") || 7));
  const sinceIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const activeSinceIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();

  const [
    { data: sessions },
    { data: events },
    { data: orders },
    { data: abandoned },
  ] = await Promise.all([
    supabaseAdmin
      .from("ydwc_sessions")
      .select("*")
      .gte("started_at", sinceIso)
      .order("started_at", { ascending: false })
      .limit(5000),
    supabaseAdmin
      .from("ydwc_events")
      .select("*")
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: false })
      .limit(10000),
    supabaseAdmin
      .from("ydwc_orders")
      .select("id, order_number, total, subtotal, payment_method, payment_status, status, items, created_at")
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("ydwc_abandoned_carts")
      .select("*")
      .eq("recovered", false)
      .gte("updated_at", sinceIso)
      .order("updated_at", { ascending: false })
      .limit(50),
  ]);

  const sessionList = sessions ?? [];
  const eventList = events ?? [];
  const orderList = orders ?? [];
  const abandonedList = abandoned ?? [];

  // Live active visitors (last 15 mins)
  const activeVisitors = new Set(
    sessionList
      .filter((s) => s.last_seen_at >= activeSinceIso)
      .map((s) => s.visitor_id)
  ).size;

  const totalSessions = sessionList.length;
  const uniqueVisitors = new Set(sessionList.map((s) => s.visitor_id)).size;

  // Funnel by unique session_id
  const sessionsWithProductView = new Set<string>();
  const sessionsWithAddToCart = new Set<string>();
  const sessionsWithCheckout = new Set<string>();
  const sessionsWithOrder = new Set<string>();
  let pageViews = 0;

  const productStats = new Map<
    string,
    { handle: string; views: number; addToCarts: number; purchases: number }
  >();
  const searchTerms = new Map<string, number>();

  for (const ev of eventList) {
    if (ev.event_name === "page_view") pageViews++;
    if (ev.event_name === "product_view") {
      sessionsWithProductView.add(ev.session_id);
      if (ev.product_handle) {
        const cur = productStats.get(ev.product_handle) ?? {
          handle: ev.product_handle,
          views: 0,
          addToCarts: 0,
          purchases: 0,
        };
        cur.views++;
        productStats.set(ev.product_handle, cur);
      }
    }
    if (ev.event_name === "add_to_cart") {
      sessionsWithAddToCart.add(ev.session_id);
      if (ev.product_handle) {
        const cur = productStats.get(ev.product_handle) ?? {
          handle: ev.product_handle,
          views: 0,
          addToCarts: 0,
          purchases: 0,
        };
        cur.addToCarts++;
        productStats.set(ev.product_handle, cur);
      }
    }
    if (ev.event_name === "checkout_started") {
      sessionsWithCheckout.add(ev.session_id);
    }
    if (ev.event_name === "order_completed") {
      sessionsWithOrder.add(ev.session_id);
    }
    if (ev.event_name === "search_performed") {
      const q = String((ev.properties as Record<string, unknown>)?.query || "")
        .trim()
        .toLowerCase();
      if (q) searchTerms.set(q, (searchTerms.get(q) ?? 0) + 1);
    }
  }

  // Revenue & order metrics
  const validOrders = orderList.filter((o) => o.status !== "CANCELLED");
  const totalOrders = validOrders.length;
  const totalRevenue = validOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
  const aov = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
  const prepaidOrders = validOrders.filter((o) => o.payment_method !== "COD").length;
  const codOrders = validOrders.filter((o) => o.payment_method === "COD").length;

  for (const o of validOrders) {
    const items = Array.isArray(o.items) ? o.items : [];
    for (const item of items) {
      const handle = String((item as { productHandle?: string }).productHandle || "");
      if (!handle) continue;
      const cur = productStats.get(handle) ?? {
        handle,
        views: 0,
        addToCarts: 0,
        purchases: 0,
      };
      cur.purchases += Number((item as { quantity?: number }).quantity) || 1;
      productStats.set(handle, cur);
    }
  }

  const convertedCount = Math.max(sessionsWithOrder.size, totalOrders);
  const conversionRate =
    totalSessions > 0 ? Number(((convertedCount / totalSessions) * 100).toFixed(2)) : 0;

  // Traffic sources & devices
  const sourceMap = new Map<string, { source: string; sessions: number; converted: number }>();
  const deviceMap = new Map<string, number>();

  for (const s of sessionList) {
    let source = s.utm_source || "";
    if (!source && s.referrer) {
      try {
        source = new URL(s.referrer).hostname.replace(/^www\./, "");
      } catch {
        source = "Referral";
      }
    }
    if (!source) source = "Direct";

    const cur = sourceMap.get(source) ?? { source, sessions: 0, converted: 0 };
    cur.sessions++;
    if (s.converted) cur.converted++;
    sourceMap.set(source, cur);

    const dev = s.device_type || "desktop";
    deviceMap.set(dev, (deviceMap.get(dev) ?? 0) + 1);
  }

  const funnel = [
    { step: "Sessions", count: totalSessions },
    { step: "Product Views", count: sessionsWithProductView.size },
    { step: "Add to Cart", count: sessionsWithAddToCart.size },
    { step: "Checkout Started", count: sessionsWithCheckout.size },
    { step: "Orders Placed", count: convertedCount },
  ];

  const topProducts = Array.from(productStats.values())
    .sort((a, b) => b.views + b.addToCarts * 3 + b.purchases * 5 - (a.views + a.addToCarts * 3 + a.purchases * 5))
    .slice(0, 12);

  const topSearches = Array.from(searchTerms.entries())
    .map(([query, count]) => ({ query, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const trafficSources = Array.from(sourceMap.values())
    .sort((a, b) => b.sessions - a.sessions)
    .slice(0, 10);

  const devices = Array.from(deviceMap.entries()).map(([device, count]) => ({
    device,
    count,
  }));

  const recentEvents = eventList.slice(0, 30).map((e) => ({
    id: e.id,
    event_name: e.event_name,
    path: e.path,
    product_handle: e.product_handle,
    order_number: e.order_number,
    properties: e.properties,
    created_at: e.created_at,
  }));

  return NextResponse.json({
    days,
    kpis: {
      activeVisitors,
      totalSessions,
      uniqueVisitors,
      pageViews,
      totalOrders,
      totalRevenue,
      aov,
      conversionRate,
      prepaidOrders,
      codOrders,
      abandonedCartsCount: abandonedList.length,
      abandonedCartsValue: abandonedList.reduce((s, c) => s + (Number(c.subtotal) || 0), 0),
    },
    funnel,
    topProducts,
    topSearches,
    trafficSources,
    devices,
    abandonedCarts: abandonedList,
    recentEvents,
  });
}
