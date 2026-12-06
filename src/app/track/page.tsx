"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { formatMoney } from "@/lib/catalog";
import { trackEvent } from "@/lib/tracker";

interface TrackedOrder {
  order_number: string;
  customer_name: string;
  customer_city: string;
  shipping_state: string;
  shipping_pincode: string;
  payment_method: string;
  payment_status: string;
  fulfillment_status: string;
  status: string;
  courier_name?: string;
  awb_code?: string;
  tracking_url?: string;
  items: { title: string; variantTitle?: string; quantity: number; price: number }[];
  total: number;
  created_at: string;
}

interface ShipmentEvent {
  id: string;
  status: string;
  location: string;
  description: string;
  event_time: string;
}

interface ReturnReq {
  id: string;
  type: string;
  reason: string;
  status: string;
  created_at: string;
}

function getStageIndex(order: TrackedOrder): number {
  if (order.status === "DELIVERED" || order.fulfillment_status === "FULFILLED") return 3;
  if (order.fulfillment_status === "IN_TRANSIT" || order.status === "DISPATCHED") return 2;
  if (order.awb_code) return 1;
  return 0;
}

function TrackOrderInner() {
  const sp = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(sp.get("order") || "");
  const [contact, setContact] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [events, setEvents] = useState<ShipmentEvent[]>([]);
  const [returns, setReturns] = useState<ReturnReq[]>([]);

  // Return / Exchange form
  const [showReturn, setShowReturn] = useState(false);
  const [retType, setRetType] = useState<"EXCHANGE" | "RETURN">("EXCHANGE");
  const [retReason, setRetReason] = useState("");
  const [retSubmitting, setRetSubmitting] = useState(false);
  const [retMsg, setRetMsg] = useState("");

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setRetMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, contact }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOrder(null);
        setError(data.error || "Order not found.");
      } else {
        setOrder(data.order);
        setEvents(data.events ?? []);
        setReturns(data.returns ?? []);
        trackEvent("order_tracked", { orderNumber: data.order.order_number });
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !retReason.trim()) return;
    setRetSubmitting(true);
    setRetMsg("");
    try {
      const res = await fetch("/api/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: order.order_number,
          contact,
          type: retType,
          reason: retReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRetMsg(data.error || "Could not submit request.");
      } else {
        setReturns((prev) => [data.returnRequest, ...prev]);
        setRetReason("");
        setShowReturn(false);
        setRetMsg("Your return/exchange request has been submitted! Our team will contact you shortly.");
      }
    } catch {
      setRetMsg("Network error submitting request.");
    } finally {
      setRetSubmitting(false);
    }
  };

  const stages = ["Order Confirmed", "Packed & Ready", "Shipped / In Transit", "Delivered"];
  const activeStage = order ? getStageIndex(order) : 0;

  return (
    <div style={{ maxWidth: "820px", margin: "0 auto", padding: "48px var(--gutter) 84px" }}>
      <h1 className="plain-h" style={{ textAlign: "left", marginBottom: "8px" }}>
        TRACK YOUR ORDER
      </h1>
      <p className="plain-sub" style={{ textAlign: "left", marginBottom: "24px" }}>
        Enter your Order Number (e.g. GENZ-E-123456) and your Phone Number or Email to view live delivery status.
      </p>

      <form
        onSubmit={handleLookup}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: "12px",
          padding: "20px",
          border: "1px solid var(--grid-line)",
          background: "var(--sand)",
        }}
      >
        <input
          type="text"
          required
          placeholder="Order Number (GENZ-E-...)"
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
          style={fieldStyle}
        />
        <input
          type="text"
          required
          placeholder="Phone Number or Email"
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          style={fieldStyle}
        />
        <button type="submit" disabled={loading} className="btn btn-ink">
          {loading ? "CHECKING..." : "TRACK ORDER"}
        </button>
      </form>

      {error && (
        <div style={{ marginTop: "16px", padding: "12px 14px", background: "#fff1f2", border: "1px solid #fda4af", color: "#9f1239", fontSize: "13px" }}>
          {error}
        </div>
      )}

      {order && (
        <div style={{ marginTop: "28px", border: "1px solid var(--grid-line)", padding: "24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "12px", paddingBottom: "16px", borderBottom: "1px solid var(--grid-line)" }}>
            <div>
              <div style={{ fontFamily: "var(--display)", fontSize: "18px", fontWeight: 700 }}>
                {order.order_number}
              </div>
              <div style={{ fontSize: "12.5px", color: "var(--grey)", marginTop: "4px" }}>
                Placed {new Date(order.created_at).toLocaleString("en-IN")} &middot; {order.customer_city} {order.shipping_pincode}
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontWeight: 700, fontSize: "16px" }}>{formatMoney(order.total)}</div>
              <div style={{ fontSize: "12px", color: "var(--grey)" }}>
                {order.payment_method} &middot; {order.payment_status}
              </div>
            </div>
          </div>

          {/* Stepper */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px", margin: "24px 0" }}>
            {stages.map((label, idx) => {
              const done = idx <= activeStage;
              return (
                <div key={label} style={{ textAlign: "center" }}>
                  <div
                    style={{
                      height: "6px",
                      background: done ? "#000" : "#e5e5e5",
                      marginBottom: "8px",
                    }}
                  />
                  <div style={{ fontSize: "11.5px", fontWeight: done ? 700 : 400, color: done ? "#000" : "var(--grey)" }}>
                    {label}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Courier & AWB Box */}
          {(order.awb_code || order.courier_name) && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", padding: "14px", background: "var(--sand)", marginBottom: "20px", fontSize: "13px" }}>
              <div>
                <b>Courier:</b> {order.courier_name || "Assigned Partner"} &nbsp;&middot;&nbsp; <b>AWB:</b> {order.awb_code}
              </div>
              {order.tracking_url && (
                <a href={order.tracking_url} target="_blank" rel="noreferrer" className="btn btn-ink" style={{ padding: "8px 14px", fontSize: "12px" }}>
                  Live Courier Map &rarr;
                </a>
              )}
            </div>
          )}

          {/* Timeline */}
          <h2 style={{ fontFamily: "var(--display)", fontSize: "13px", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "12px" }}>
            SHIPMENT TIMELINE
          </h2>
          {events.length === 0 ? (
            <p style={{ fontSize: "13px", color: "var(--grey)", marginBottom: "20px" }}>
              Your order is confirmed and being prepared at our Surat warehouse. Live courier scans will appear here once picked up.
            </p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0, margin: "0 0 22px 0", display: "flex", flexDirection: "column", gap: "10px" }}>
              {events.map((ev) => (
                <li key={ev.id} style={{ padding: "10px 12px", borderLeft: "2px solid #000", background: "#fafafa", fontSize: "13px" }}>
                  <div style={{ fontWeight: 700 }}>{ev.status}</div>
                  <div style={{ color: "#444", marginTop: "2px" }}>{ev.description}</div>
                  <div style={{ fontSize: "11.5px", color: "var(--grey)", marginTop: "4px" }}>
                    {ev.location ? `${ev.location} · ` : ""}
                    {new Date(ev.event_time).toLocaleString("en-IN")}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* Items */}
          <h2 style={{ fontFamily: "var(--display)", fontSize: "13px", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "10px" }}>
            ITEMS
          </h2>
          <ul style={{ listStyle: "none", padding: 0, margin: "0 0 20px 0", display: "flex", flexDirection: "column", gap: "8px", fontSize: "13px" }}>
            {(order.items ?? []).map((item, idx) => (
              <li key={idx} style={{ display: "flex", justifyContent: "space-between" }}>
                <span>
                  {item.title} {item.variantTitle ? `(${item.variantTitle})` : ""} &times; {item.quantity}
                </span>
                <b>{formatMoney(item.price * item.quantity)}</b>
              </li>
            ))}
          </ul>

          {/* Returns / Exchanges */}
          <div style={{ paddingTop: "16px", borderTop: "1px solid var(--grid-line)" }}>
            {retMsg && (
              <div style={{ padding: "10px 12px", background: "#f0fdf4", border: "1px solid #86efac", color: "#166534", fontSize: "13px", marginBottom: "12px" }}>
                {retMsg}
              </div>
            )}

            {returns.length > 0 && (
              <div style={{ marginBottom: "14px", fontSize: "13px" }}>
                <b>Return / Exchange Requests:</b>
                {returns.map((r) => (
                  <div key={r.id} style={{ marginTop: "6px", padding: "8px 10px", background: "var(--sand)" }}>
                    {r.type} — <b>{r.status}</b> ({r.reason})
                  </div>
                ))}
              </div>
            )}

            {!showReturn ? (
              <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                <button type="button" className="btn" style={{ border: "1px solid #000" }} onClick={() => setShowReturn(true)}>
                  Request Return / Size Exchange
                </button>
                <Link href="/collections/all" className="btn btn-ink">
                  Continue Shopping
                </Link>
              </div>
            ) : (
              <form onSubmit={handleReturnSubmit} style={{ display: "grid", gap: "10px", marginTop: "10px", padding: "14px", background: "var(--sand)" }}>
                <div style={{ display: "flex", gap: "12px", fontSize: "13px" }}>
                  <label>
                    <input type="radio" checked={retType === "EXCHANGE"} onChange={() => setRetType("EXCHANGE")} /> Size Exchange
                  </label>
                  <label>
                    <input type="radio" checked={retType === "RETURN"} onChange={() => setRetType("RETURN")} /> Return &amp; Refund
                  </label>
                </div>
                <textarea
                  required
                  rows={2}
                  placeholder="Tell us the reason (e.g., Need size L instead of M, or damaged item)..."
                  value={retReason}
                  onChange={(e) => setRetReason(e.target.value)}
                  style={fieldStyle}
                />
                <div style={{ display: "flex", gap: "10px" }}>
                  <button type="submit" disabled={retSubmitting} className="btn btn-ink">
                    {retSubmitting ? "SUBMITTING..." : "SUBMIT REQUEST"}
                  </button>
                  <button type="button" className="btn" onClick={() => setShowReturn(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const fieldStyle: React.CSSProperties = {
  width: "100%",
  padding: "11px 12px",
  border: "1px solid var(--grid-line)",
  background: "#fff",
  fontSize: "13px",
  fontFamily: "inherit",
};

export default function TrackPage() {
  return (
    <Suspense fallback={<div className="plain plain-center">Loading tracker...</div>}>
      <TrackOrderInner />
    </Suspense>
  );
}
