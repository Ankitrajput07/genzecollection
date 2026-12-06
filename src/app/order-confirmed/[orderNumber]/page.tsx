"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useStore } from "@/context/StoreContext";
import { formatMoney } from "@/lib/catalog";

interface PublicOrder {
  order_number: string;
  customer_name: string;
  customer_phone_masked: string;
  customer_city: string;
  shipping_state: string;
  shipping_pincode: string;
  payment_method: string;
  payment_status: string;
  fulfillment_status: string;
  status: string;
  items: { title: string; variantTitle?: string; quantity: number; price: number }[];
  subtotal: number;
  discount_code?: string;
  discount_amount?: number;
  shipping_fee: number;
  total: number;
  courier_name?: string;
  awb_code?: string;
  tracking_url?: string;
  created_at: string;
}

function OrderConfirmedInner() {
  const params = useParams<{ orderNumber: string }>();
  const searchParams = useSearchParams();
  const { clearCart } = useStore();

  const orderNumber = decodeURIComponent(params?.orderNumber || "");
  const shouldVerifyCf = searchParams.get("cf_check") === "1";

  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(shouldVerifyCf);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function run() {
      try {
        if (shouldVerifyCf && orderNumber) {
          setVerifying(true);
          const vRes = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orderNumber }),
          });
          const vData = await vRes.json();
          if (vData?.verified) {
            clearCart();
          }
          if (active) setVerifying(false);
        }

        const res = await fetch(`/api/orders/public/${encodeURIComponent(orderNumber)}`);
        const data = await res.json();
        if (!res.ok || !data.order) {
          if (active) setError(data.error || "Order not found.");
        } else if (active) {
          setOrder(data.order);
        }
      } catch {
        if (active) setError("Could not load order details.");
      } finally {
        if (active) setLoading(false);
      }
    }
    if (orderNumber) run();
    return () => {
      active = false;
    };
  }, [orderNumber, shouldVerifyCf, clearCart]);

  if (loading || verifying) {
    return (
      <div className="plain plain-center" style={{ padding: "80px var(--gutter)" }}>
        <h1 className="plain-h">{verifying ? "VERIFYING PAYMENT..." : "LOADING ORDER..."}</h1>
        <p className="plain-sub" style={{ marginTop: "10px" }}>
          Please wait while we confirm your order #{orderNumber}.
        </p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="plain plain-center" style={{ padding: "80px var(--gutter)" }}>
        <h1 className="plain-h">ORDER NOT FOUND</h1>
        <p className="plain-sub" style={{ marginTop: "10px" }}>{error}</p>
        <Link href="/collections/all" className="btn btn-ink" style={{ marginTop: "24px", display: "inline-block" }}>
          Continue Shopping
        </Link>
      </div>
    );
  }

  const isPaid = order.payment_status === "PAID";
  const isFailed = order.payment_status === "FAILED";

  return (
    <div style={{ maxWidth: "760px", margin: "0 auto", padding: "48px var(--gutter) 80px" }}>
      <div style={{ border: "1px solid var(--grid-line)", padding: "28px", background: "var(--sand)" }}>
        <p style={{ fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: isFailed ? "#b91c1c" : "#15803d" }}>
          {isFailed
            ? "PAYMENT NOT COMPLETED"
            : isPaid
            ? "PAYMENT VERIFIED & ORDER CONFIRMED"
            : order.payment_method === "COD"
            ? "COD ORDER CONFIRMED"
            : "PAYMENT PENDING VERIFICATION"}
        </p>

        <h1 className="plain-h" style={{ textAlign: "left", marginTop: "8px", marginBottom: "6px" }}>
          THANK YOU, {order.customer_name.toUpperCase()}
        </h1>
        <p className="plain-sub" style={{ textAlign: "left" }}>
          Order <b>{order.order_number}</b> &middot; Placed on {new Date(order.created_at).toLocaleString("en-IN")}
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px", marginTop: "22px", paddingTop: "18px", borderTop: "1px solid var(--grid-line)", fontSize: "13px" }}>
          <div>
            <div style={{ fontSize: "11px", color: "var(--grey)", textTransform: "uppercase" }}>Payment</div>
            <div style={{ fontWeight: 600, marginTop: "4px" }}>
              {order.payment_method} ({order.payment_status})
            </div>
          </div>
          <div>
            <div style={{ fontSize: "11px", color: "var(--grey)", textTransform: "uppercase" }}>Delivery To</div>
            <div style={{ fontWeight: 600, marginTop: "4px" }}>
              {order.customer_city}{order.shipping_state ? `, ${order.shipping_state}` : ""} — {order.shipping_pincode}
            </div>
            <div style={{ fontSize: "12px", color: "var(--grey)" }}>Phone: {order.customer_phone_masked}</div>
          </div>
          <div>
            <div style={{ fontSize: "11px", color: "var(--grey)", textTransform: "uppercase" }}>Fulfillment</div>
            <div style={{ fontWeight: 600, marginTop: "4px" }}>{order.fulfillment_status}</div>
            {order.awb_code && <div style={{ fontSize: "12px", color: "var(--grey)" }}>AWB: {order.awb_code}</div>}
          </div>
        </div>

        {/* Itemized Receipt */}
        <div style={{ marginTop: "24px", paddingTop: "18px", borderTop: "1px solid var(--grid-line)" }}>
          <h2 style={{ fontFamily: "var(--display)", fontSize: "13px", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "12px" }}>
            ITEMS ORDERED
          </h2>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "10px" }}>
            {(order.items ?? []).map((item, idx) => (
              <li key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                <span>
                  <b>{item.title}</b> {item.variantTitle ? `(${item.variantTitle})` : ""} &times; {item.quantity}
                </span>
                <span>{formatMoney(item.price * item.quantity)}</span>
              </li>
            ))}
          </ul>

          <div style={{ marginTop: "16px", paddingTop: "12px", borderTop: "1px solid var(--grid-line)", display: "flex", flexDirection: "column", gap: "6px", fontSize: "13px" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Subtotal</span>
              <span>{formatMoney(order.subtotal)}</span>
            </div>
            {Number(order.discount_amount) > 0 && (
              <div style={{ display: "flex", justifyContent: "space-between", color: "#15803d" }}>
                <span>Discount {order.discount_code ? `(${order.discount_code})` : ""}</span>
                <span>&#8722;{formatMoney(Number(order.discount_amount))}</span>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Shipping / COD Fee</span>
              <span>{Number(order.shipping_fee) === 0 ? "FREE" : formatMoney(order.shipping_fee)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "16px", marginTop: "6px" }}>
              <span>TOTAL</span>
              <span>{formatMoney(order.total)}</span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginTop: "28px" }}>
          <Link href={`/track?order=${encodeURIComponent(order.order_number)}`} className="btn btn-ink">
            Track Order Delivery
          </Link>
          <Link href="/collections/all" className="btn" style={{ border: "1px solid #000" }}>
            Continue Shopping
          </Link>
          {isFailed && (
            <Link href="/checkout" className="btn" style={{ border: "1px solid #000" }}>
              Retry Payment
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

export default function OrderConfirmedPage() {
  return (
    <Suspense
      fallback={
        <div className="plain plain-center" style={{ padding: "80px var(--gutter)" }}>
          <h1 className="plain-h">LOADING ORDER...</h1>
        </div>
      }
    >
      <OrderConfirmedInner />
    </Suspense>
  );
}
