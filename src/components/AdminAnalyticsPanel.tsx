"use client";

import React, { useCallback, useEffect, useState } from "react";
import { formatMoney } from "@/lib/catalog";

interface AnalyticsData {
  days: number;
  kpis: {
    activeVisitors: number;
    totalSessions: number;
    uniqueVisitors: number;
    pageViews: number;
    totalOrders: number;
    totalRevenue: number;
    aov: number;
    conversionRate: number;
    prepaidOrders: number;
    codOrders: number;
    abandonedCartsCount: number;
    abandonedCartsValue: number;
  };
  funnel: { step: string; count: number }[];
  topProducts: { handle: string; views: number; addToCarts: number; purchases: number }[];
  topSearches: { query: string; count: number }[];
  trafficSources: { source: string; sessions: number; converted: number }[];
  devices: { device: string; count: number }[];
  abandonedCarts: {
    id: string;
    session_id: string;
    customer_name: string;
    customer_phone: string;
    customer_email: string;
    subtotal: number;
    items: { title: string; variantTitle?: string; quantity: number }[];
    updated_at: string;
  }[];
  recentEvents: {
    id: number;
    event_name: string;
    path: string;
    product_handle: string;
    order_number: string;
    properties: Record<string, unknown>;
    created_at: string;
  }[];
}

export function AdminAnalyticsPanel({ storeBrand = "GenZ-è" }: { storeBrand?: string }) {
  const [days, setDays] = useState(7);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = useCallback(async (rangeDays: number) => {
    setLoading(true);
    setErr("");
    try {
      const res = await fetch(`/api/admin/analytics?days=${rangeDays}`);
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error || "Failed to load analytics");
      } else {
        setData(json);
      }
    } catch {
      setErr("Could not reach analytics API.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(days);
  }, [days, load]);

  const maxFunnel = Math.max(1, ...(data?.funnel.map((f) => f.count) ?? [1]));

  return (
    <>
      <div className="sh-head">
        <div>
          <h1 className="sh-title">User Action Tracking &amp; Analytics</h1>
          <p style={{ fontSize: "12.5px", color: "#666", marginTop: "4px" }}>
            First-party behavioral telemetry, conversion funnel, product demand &amp; abandoned cart recovery.
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          {[1, 7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              className={`sh-btn${days === d ? " sh-btn-primary" : ""}`}
              onClick={() => setDays(d)}
            >
              {d === 1 ? "24h" : `${d}d`}
            </button>
          ))}
          <button type="button" className="sh-btn" onClick={() => load(days)}>
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {err && (
        <div className="sh-card" style={{ padding: "14px", color: "#b91c1c", marginBottom: "16px" }}>
          {err}
        </div>
      )}

      {data && (
        <>
          {/* KPI Strip */}
          <div className="sh-kpis" style={{ marginBottom: "18px" }}>
            <div className="sh-kpi">
              <div className="sh-kpi-label">Live Visitors (15m)</div>
              <div className="sh-kpi-val" style={{ color: "#15803d" }}>
                {data.kpis.activeVisitors}
              </div>
              <div style={{ fontSize: "11.5px", color: "#666", marginTop: "4px" }}>
                {data.kpis.uniqueVisitors} unique / {data.kpis.totalSessions} sessions
              </div>
            </div>
            <div className="sh-kpi">
              <div className="sh-kpi-label">Revenue ({days}d)</div>
              <div className="sh-kpi-val">{formatMoney(data.kpis.totalRevenue)}</div>
              <div style={{ fontSize: "11.5px", color: "#666", marginTop: "4px" }}>
                {data.kpis.totalOrders} orders &middot; AOV {formatMoney(data.kpis.aov)}
              </div>
            </div>
            <div className="sh-kpi">
              <div className="sh-kpi-label">Conversion Rate</div>
              <div className="sh-kpi-val">{data.kpis.conversionRate}%</div>
              <div style={{ fontSize: "11.5px", color: "#666", marginTop: "4px" }}>
                Prepaid {data.kpis.prepaidOrders} &middot; COD {data.kpis.codOrders}
              </div>
            </div>
            <div className="sh-kpi">
              <div className="sh-kpi-label">Abandoned Carts</div>
              <div className="sh-kpi-val" style={{ color: "#b45309" }}>
                {data.kpis.abandonedCartsCount}
              </div>
              <div style={{ fontSize: "11.5px", color: "#666", marginTop: "4px" }}>
                Recoverable: {formatMoney(data.kpis.abandonedCartsValue)}
              </div>
            </div>
          </div>

          {/* Conversion Funnel + Traffic & Devices */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: "16px", marginBottom: "18px" }}>
            <div className="sh-card" style={{ padding: "18px" }}>
              <h2 style={{ fontSize: "14px", fontWeight: 700, marginBottom: "14px" }}>
                Conversion Funnel ({days}d)
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {data.funnel.map((step, idx) => {
                  const pct = Math.round((step.count / maxFunnel) * 100);
                  const prev = idx > 0 ? data.funnel[idx - 1].count : step.count;
                  const stepRate = idx > 0 && prev > 0 ? Math.round((step.count / prev) * 100) : 100;
                  return (
                    <div key={step.step}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px", marginBottom: "4px" }}>
                        <span style={{ fontWeight: 600 }}>{step.step}</span>
                        <span>
                          <b>{step.count}</b>
                          {idx > 0 && (
                            <span style={{ color: "#666", marginLeft: "6px" }}>({stepRate}% of prev)</span>
                          )}
                        </span>
                      </div>
                      <div style={{ height: "8px", background: "#eee", borderRadius: "4px", overflow: "hidden" }}>
                        <div style={{ width: `${Math.max(step.count > 0 ? 4 : 0, pct)}%`, height: "100%", background: "#111" }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="sh-card" style={{ padding: "18px" }}>
              <h2 style={{ fontSize: "14px", fontWeight: 700, marginBottom: "14px" }}>
                Traffic Sources &amp; Devices
              </h2>
              {data.trafficSources.length === 0 ? (
                <p style={{ fontSize: "12.5px", color: "#666" }}>No sessions recorded yet in this period.</p>
              ) : (
                <div className="sh-table-wrap">
                  <table className="sh-table" style={{ marginBottom: "14px" }}>
                    <thead>
                      <tr>
                        <th>Source / UTM</th>
                        <th>Sessions</th>
                        <th>Converted</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.trafficSources.map((s) => (
                        <tr key={s.source}>
                          <td style={{ fontWeight: 600 }}>{s.source}</td>
                          <td>{s.sessions}</td>
                          <td>{s.converted}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", paddingTop: "8px", borderTop: "1px solid #eee" }}>
                {data.devices.map((d) => (
                  <span key={d.device} style={{ fontSize: "12px", background: "#f3f4f6", padding: "4px 10px", borderRadius: "99px" }}>
                    <b style={{ textTransform: "capitalize" }}>{d.device}</b>: {d.count}
                  </span>
                ))}
                {data.topSearches.slice(0, 4).map((q) => (
                  <span key={q.query} style={{ fontSize: "12px", background: "#fef3c7", padding: "4px 10px", borderRadius: "99px" }}>
                    Search &ldquo;{q.query}&rdquo; ({q.count})
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Abandoned Carts Explorer */}
          <div className="sh-card" style={{ padding: "18px", marginBottom: "18px" }}>
            <h2 style={{ fontSize: "14px", fontWeight: 700, marginBottom: "12px" }}>
              Abandoned Carts Explorer (1-Click WhatsApp Recovery)
            </h2>
            {data.abandonedCarts.length === 0 ? (
              <p style={{ fontSize: "12.5px", color: "#666" }}>
                No unrecovered abandoned carts in the last {days} day(s).
              </p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="sh-table">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Items</th>
                      <th>Value</th>
                      <th>Last Active</th>
                      <th>Recovery</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.abandonedCarts.map((c) => {
                      const cleanPhone = (c.customer_phone || "").replace(/\D/g, "");
                      const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
                      const itemSummary = (c.items ?? [])
                        .map((i) => `${i.title}${i.variantTitle ? ` (${i.variantTitle})` : ""} x${i.quantity}`)
                        .join(", ");
                      const waMsg = `Hi ${c.customer_name || "there"}! You left ${itemSummary} in your ${storeBrand} cart (${formatMoney(c.subtotal)}). Complete your order now for FREE prepaid shipping!`;
                      return (
                        <tr key={c.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{c.customer_name || "Anonymous Visitor"}</div>
                            <div style={{ fontSize: "11.5px", color: "#666" }}>
                              {c.customer_phone || c.customer_email || c.session_id.slice(0, 14)}
                            </div>
                          </td>
                          <td style={{ maxWidth: "280px", fontSize: "12px" }}>{itemSummary || "—"}</td>
                          <td style={{ fontWeight: 600 }}>{formatMoney(c.subtotal)}</td>
                          <td style={{ fontSize: "12px", color: "#666" }}>
                            {new Date(c.updated_at).toLocaleString("en-IN")}
                          </td>
                          <td>
                            {waPhone.length >= 10 ? (
                              <a
                                href={`https://wa.me/${waPhone}?text=${encodeURIComponent(waMsg)}`}
                                target="_blank"
                                rel="noreferrer"
                                className="sh-btn sh-btn-primary"
                                style={{ fontSize: "11.5px", textDecoration: "none" }}
                              >
                                Recover on WhatsApp
                              </a>
                            ) : (
                              <span style={{ fontSize: "11.5px", color: "#888" }}>No phone captured</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Product Performance + Live Event Stream */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: "16px" }}>
            <div className="sh-card" style={{ padding: "18px" }}>
              <h2 style={{ fontSize: "14px", fontWeight: 700, marginBottom: "12px" }}>
                Top Products (Interest vs Purchases)
              </h2>
              {data.topProducts.length === 0 ? (
                <p style={{ fontSize: "12.5px", color: "#666" }}>Browse products on the storefront to see metrics here.</p>
              ) : (
                <div className="sh-table-wrap">
                  <table className="sh-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Views</th>
                        <th>ATC</th>
                        <th>Bought</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topProducts.map((p) => (
                        <tr key={p.handle}>
                          <td style={{ fontSize: "12px", fontWeight: 600 }}>{p.handle}</td>
                          <td>{p.views}</td>
                          <td>{p.addToCarts}</td>
                          <td style={{ fontWeight: 700 }}>{p.purchases}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="sh-card" style={{ padding: "18px" }}>
              <h2 style={{ fontSize: "14px", fontWeight: 700, marginBottom: "12px" }}>
                Live User Action Stream
              </h2>
              {data.recentEvents.length === 0 ? (
                <p style={{ fontSize: "12.5px", color: "#666" }}>No user events recorded yet.</p>
              ) : (
                <div style={{ maxHeight: "340px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px" }}>
                  {data.recentEvents.map((ev) => (
                    <div
                      key={ev.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        fontSize: "12px",
                        padding: "8px 10px",
                        background: "#fafafa",
                        border: "1px solid #eee",
                        borderRadius: "6px",
                      }}
                    >
                      <div>
                        <span style={{ fontWeight: 700, textTransform: "uppercase", fontSize: "11px", marginRight: "8px" }}>
                          {ev.event_name}
                        </span>
                        <span style={{ color: "#555" }}>
                          {ev.product_handle || ev.order_number || ev.path || "/"}
                        </span>
                      </div>
                      <span style={{ color: "#888", fontSize: "11px", whiteSpace: "nowrap" }}>
                        {new Date(ev.created_at).toLocaleTimeString("en-IN")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
