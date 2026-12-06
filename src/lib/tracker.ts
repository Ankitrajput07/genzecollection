"use client";

export interface TrackEventPayload {
  event_name: string;
  path?: string;
  product_handle?: string;
  order_number?: string;
  properties?: Record<string, unknown>;
  ts?: string;
}

export interface AbandonedCartPayload {
  items: Array<{
    productHandle: string;
    title: string;
    variantTitle?: string;
    price: number;
    quantity: number;
  }>;
  subtotal: number;
  customer_phone?: string;
  customer_email?: string;
  customer_name?: string;
  recovered?: boolean;
}

const VISITOR_KEY = "ydwc_vid_v1";
const SESSION_KEY = "ydwc_sid_v1";
const SESSION_TS_KEY = "ydwc_sid_ts_v1";
const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes

let eventQueue: TrackEventPayload[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let listenersBound = false;

function randomId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${prefix}_${rand}`;
}

function getDeviceType(): "mobile" | "tablet" | "desktop" {
  if (typeof window === "undefined") return "desktop";
  const w = window.innerWidth;
  if (w < 768) return "mobile";
  if (w < 1024) return "tablet";
  return "desktop";
}

export function getTrackingIds(): { sessionId: string; visitorId: string } {
  if (typeof window === "undefined") {
    return { sessionId: "ssr", visitorId: "ssr" };
  }

  let visitorId = "";
  try {
    visitorId = localStorage.getItem(VISITOR_KEY) || "";
    if (!visitorId) {
      visitorId = randomId("vis");
      localStorage.setItem(VISITOR_KEY, visitorId);
    }
  } catch {
    visitorId = randomId("vis");
  }

  let sessionId = "";
  try {
    const now = Date.now();
    const existing = sessionStorage.getItem(SESSION_KEY) || "";
    const lastTs = Number(sessionStorage.getItem(SESSION_TS_KEY) || "0");
    if (existing && now - lastTs < SESSION_TTL_MS) {
      sessionId = existing;
    } else {
      sessionId = randomId("ses");
      sessionStorage.setItem(SESSION_KEY, sessionId);
    }
    sessionStorage.setItem(SESSION_TS_KEY, String(now));
  } catch {
    sessionId = randomId("ses");
  }

  return { sessionId, visitorId };
}

function buildSessionMeta() {
  const { sessionId, visitorId } = getTrackingIds();
  if (typeof window === "undefined") {
    return { session_id: sessionId, visitor_id: visitorId };
  }

  const sp = new URLSearchParams(window.location.search);
  return {
    session_id: sessionId,
    visitor_id: visitorId,
    landing_path: window.location.pathname,
    referrer: document.referrer || "",
    utm_source: sp.get("utm_source") || "",
    utm_medium: sp.get("utm_medium") || "",
    utm_campaign: sp.get("utm_campaign") || "",
    device_type: getDeviceType(),
    user_agent: navigator.userAgent.slice(0, 240),
  };
}

function sendPayload(payload: Record<string, unknown>, useBeacon = false) {
  if (typeof window === "undefined") return;
  const body = JSON.stringify(payload);

  if (useBeacon && navigator.sendBeacon) {
    try {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/track", blob);
      return;
    } catch {
      // Fallback to fetch
    }
  }

  fetch("/api/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}

export function flushEvents(useBeacon = false) {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (eventQueue.length === 0) return;

  const batch = eventQueue.splice(0, 40);
  sendPayload(
    {
      session: buildSessionMeta(),
      events: batch,
    },
    useBeacon
  );
}

function bindLifecycleListeners() {
  if (listenersBound || typeof window === "undefined") return;
  listenersBound = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushEvents(true);
  });
  window.addEventListener("pagehide", () => flushEvents(true));
}

export function trackEvent(
  eventName: string,
  opts: {
    path?: string;
    productHandle?: string;
    orderNumber?: string;
    properties?: Record<string, unknown>;
    immediate?: boolean;
  } = {}
) {
  if (typeof window === "undefined") return;
  // Skip tracking admin portal pages so store analytics stay clean
  const currentPath = opts.path ?? window.location.pathname;
  if (currentPath.startsWith("/admin")) return;

  bindLifecycleListeners();

  eventQueue.push({
    event_name: eventName,
    path: currentPath,
    product_handle: opts.productHandle || "",
    order_number: opts.orderNumber || "",
    properties: opts.properties || {},
    ts: new Date().toISOString(),
  });

  if (opts.immediate || eventQueue.length >= 10) {
    flushEvents(false);
  } else if (!flushTimer) {
    flushTimer = setTimeout(() => flushEvents(false), 3000);
  }
}

export function syncAbandonedCart(cart: AbandonedCartPayload) {
  if (typeof window === "undefined") return;
  if (window.location.pathname.startsWith("/admin")) return;

  sendPayload({
    session: buildSessionMeta(),
    events: [],
    abandonedCart: cart,
  });
}
