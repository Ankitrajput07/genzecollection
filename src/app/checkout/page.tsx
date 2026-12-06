"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "@/context/StoreContext";
import { formatMoney } from "@/lib/catalog";
import { siteConfig } from "@/lib/siteConfig";
import { syncAbandonedCart, trackEvent } from "@/lib/tracker";

declare global {
  interface Window {
    Cashfree?: (opts: { mode: "sandbox" | "production" }) => {
      checkout: (opts: { paymentSessionId: string; redirectTarget?: string }) => Promise<unknown>;
    };
  }
}

function loadCashfreeSdk(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") return reject(new Error("No window"));
    if (window.Cashfree) return resolve();
    const script = document.createElement("script");
    script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Cashfree Checkout SDK."));
    document.head.appendChild(script);
  });
}

export default function CheckoutPage() {
  const router = useRouter();
  const { cart, cartSubtotal, clearCart } = useStore();

  const [codFee, setCodFee] = useState(99);
  const [storeWhatsapp, setStoreWhatsapp] = useState(siteConfig.contact.whatsapp);

  // Customer & shipping fields
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");
  const [notes, setNotes] = useState("");

  // Payment & coupon state (WhatsApp active; Online & COD coming soon)
  const [paymentMethod, setPaymentMethod] = useState<"PREPAID" | "COD" | "WHATSAPP">("WHATSAPP");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; amount: number; message: string } | null>(null);
  const [couponMsg, setCouponMsg] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        if (d?.settings) {
          setCodFee(Number(d.settings.cod_fee ?? 99));
          if (d.settings.whatsapp) {
            setStoreWhatsapp(String(d.settings.whatsapp).replace(/\D/g, ""));
          }
        }
      })
      .catch(() => {});
  }, []);

  // Track checkout_started once when user enters checkout with items
  useEffect(() => {
    if (cart.length > 0) {
      trackEvent("checkout_started", {
        properties: { item_count: cart.length, subtotal: cartSubtotal },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Capture phone/email/name into abandoned cart for WhatsApp recovery
  useEffect(() => {
    if (cart.length === 0) return;
    if (!phone.trim() && !email.trim()) return;
    const t = setTimeout(() => {
      syncAbandonedCart({
        items: cart.map((l) => ({
          productHandle: l.productHandle,
          title: l.title,
          variantTitle: l.variantTitle,
          price: l.price,
          quantity: l.quantity,
        })),
        subtotal: cartSubtotal,
        customer_phone: phone.trim(),
        customer_email: email.trim(),
        customer_name: name.trim(),
      });
    }, 1200);
    return () => clearTimeout(t);
  }, [phone, email, name, cart, cartSubtotal]);

  const shippingFee = paymentMethod === "COD" ? codFee : 0;
  const discountAmount = appliedCoupon?.amount ?? 0;
  const finalTotal = Math.max(0, cartSubtotal - discountAmount + shippingFee);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponMsg("");
    if (!couponInput.trim()) return;
    setCouponLoading(true);
    try {
      const res = await fetch("/api/discounts/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponInput.trim(), subtotal: cartSubtotal }),
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        setAppliedCoupon({
          code: data.code,
          amount: Number(data.discountAmount) || 0,
          message: data.message,
        });
        setCouponMsg(data.message);
        trackEvent("coupon_applied", {
          properties: { code: data.code, discount: Number(data.discountAmount) || 0 },
        });
      } else {
        setAppliedCoupon(null);
        setCouponMsg(data.message || "Invalid coupon code.");
      }
    } catch {
      setCouponMsg("Could not validate coupon right now.");
    } finally {
      setCouponLoading(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (cart.length === 0) {
      setErrorMsg("Your cart is empty.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: name,
          customer_phone: phone,
          customer_email: email,
          shipping_address: address,
          customer_city: city,
          shipping_state: stateName,
          shipping_pincode: pincode,
          payment_method: paymentMethod,
          discount_code: appliedCoupon?.code || "",
          notes,
          items: cart.map((line) => ({
            productHandle: line.productHandle,
            variantTitle: line.variantTitle || "M",
            quantity: line.quantity,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not place order. Please check your details.");
        setSubmitting(false);
        return;
      }

      if (data.mode === "WHATSAPP") {
        const orderNo = data.order?.order_number || "";
        const waDigits = String(data.whatsappNumber || storeWhatsapp || "919978656723").replace(/\D/g, "");
        const origin = typeof window !== "undefined" ? window.location.origin : "";

        const itemsText = cart
          .map((line, i) => {
            const prodUrl = `${origin}/products/${line.productHandle}`;
            const imgLine = line.image ? `\n   🖼 Image: ${line.image}` : "";
            return `${i + 1}. *${line.title}*\n   • Size: ${line.variantTitle || "Standard"} | Qty: ${line.quantity} | Price: ${formatMoney(line.price * line.quantity)}\n   🔗 Link: ${prodUrl}${imgLine}`;
          })
          .join("\n\n");

        const discountLine =
          discountAmount > 0
            ? `\n🏷️ Discount (${appliedCoupon?.code}): -${formatMoney(discountAmount)}`
            : "";
        const noteLine = notes.trim() ? `\n📝 Note: ${notes.trim()}` : "";

        const message =
          `🛍️ *NEW ORDER — GENZ-È COLLECTION*\n` +
          `━━━━━━━━━━━━━━━━━━━━\n` +
          `🧾 *Order No:* ${orderNo}\n` +
          `💳 *Payment:* Via WhatsApp\n\n` +
          `👤 *CUSTOMER DETAILS*\n` +
          `• Name: ${name.trim()}\n` +
          `• Phone: ${phone.trim()}` +
          (email.trim() ? `\n• Email: ${email.trim()}` : "") +
          `\n\n📍 *SHIPPING ADDRESS*\n` +
          `${address.trim()}\n` +
          `${city.trim()}, ${stateName.trim()} - ${pincode.trim()}${noteLine}\n\n` +
          `📦 *ORDER ITEMS (${cart.reduce((s, l) => s + l.quantity, 0)})*\n\n` +
          `${itemsText}\n\n` +
          `━━━━━━━━━━━━━━━━━━━━\n` +
          `💰 Subtotal: ${formatMoney(cartSubtotal)}${discountLine}\n` +
          `🚚 Shipping: FREE\n` +
          `✅ *TOTAL PAYABLE: ${formatMoney(finalTotal)}*\n\n` +
          `Please share payment details / UPI QR to confirm my order! 🙏`;

        trackEvent("order_completed", {
          orderNumber: orderNo,
          properties: { revenue: finalTotal, payment_method: "WHATSAPP" },
          immediate: true,
        });
        syncAbandonedCart({ items: [], subtotal: 0, recovered: true });
        clearCart();

        const waUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(message)}`;
        window.location.href = waUrl;
        return;
      }

      if (data.mode === "COD") {
        trackEvent("order_completed", {
          orderNumber: data.order.order_number,
          properties: { revenue: finalTotal, payment_method: "COD" },
          immediate: true,
        });
        syncAbandonedCart({ items: [], subtotal: 0, recovered: true });
        clearCart();
        router.push(`/order-confirmed/${encodeURIComponent(data.order.order_number)}`);
        return;
      }

      if (data.mode === "CASHFREE" && data.paymentSessionId) {
        trackEvent("payment_initiated", {
          orderNumber: data.order.order_number,
          properties: { revenue: finalTotal, gateway: "CASHFREE" },
          immediate: true,
        });
        await loadCashfreeSdk();
        const cfMode = data.cashfreeEnv === "PRODUCTION" ? "production" : "sandbox";
        const cf = window.Cashfree?.({ mode: cfMode });
        if (!cf) {
          throw new Error("Cashfree SDK failed to initialize.");
        }
        await cf.checkout({
          paymentSessionId: data.paymentSessionId,
          redirectTarget: "_self",
        });
        return;
      }

      setErrorMsg("Unexpected checkout response. Please try again.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Something went wrong during checkout.");
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="plain plain-center" style={{ paddingTop: "64px", paddingBottom: "80px" }}>
        <h1 className="plain-h">CHECKOUT</h1>
        <p className="plain-sub" style={{ marginTop: "12px" }}>
          Your cart is currently empty.
        </p>
        <Link className="btn btn-ink" href="/collections/all" style={{ marginTop: "24px", display: "inline-block" }}>
          Shop All Products
        </Link>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: "1180px", margin: "0 auto", padding: "36px var(--gutter) 80px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", borderBottom: "1px solid var(--grid-line)", paddingBottom: "16px", marginBottom: "28px" }}>
        <h1 className="plain-h" style={{ margin: 0, textAlign: "left" }}>SECURE CHECKOUT</h1>
        <Link href="/cart" style={{ fontSize: "12px", textDecoration: "underline", color: "var(--grey)" }}>
          Back to Cart
        </Link>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: "36px",
          alignItems: "start",
        }}
      >
        {/* Left Column: Customer, Shipping & Payment Form */}
        <form onSubmit={handlePlaceOrder} style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <section style={{ border: "1px solid var(--grid-line)", padding: "22px" }}>
            <h2 style={{ fontFamily: "var(--display)", fontSize: "15px", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "16px" }}>
              1. Contact Information
            </h2>
            <div style={{ display: "grid", gap: "12px" }}>
              <input
                type="text"
                required
                placeholder="Full Name *"
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={inputStyle}
              />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <input
                  type="tel"
                  required
                  placeholder="Phone (10 digits) *"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  style={inputStyle}
                />
                <input
                  type="email"
                  placeholder="Email (for receipt)"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </div>
          </section>

          <section style={{ border: "1px solid var(--grid-line)", padding: "22px" }}>
            <h2 style={{ fontFamily: "var(--display)", fontSize: "15px", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "16px" }}>
              2. Shipping Address
            </h2>
            <div style={{ display: "grid", gap: "12px" }}>
              <textarea
                required
                rows={3}
                placeholder="Flat / House No., Building, Street, Landmark *"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                style={{ ...inputStyle, resize: "vertical" }}
              />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px" }}>
                <input
                  type="text"
                  required
                  placeholder="City *"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  style={inputStyle}
                />
                <input
                  type="text"
                  required
                  placeholder="State *"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  style={inputStyle}
                />
                <input
                  type="text"
                  required
                  maxLength={6}
                  placeholder="Pincode (6 digits) *"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                  style={inputStyle}
                />
              </div>
              <input
                type="text"
                placeholder="Order note / delivery instructions (optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                style={inputStyle}
              />
            </div>
          </section>

          <section style={{ border: "1px solid var(--grid-line)", padding: "22px" }}>
            <h2 style={{ fontFamily: "var(--display)", fontSize: "15px", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "16px" }}>
              3. Payment Method
            </h2>
            <div style={{ display: "grid", gap: "12px" }}>
              {/* Option 1: Online Payment — Coming Soon */}
              <label
                style={{
                  ...radioCardStyle,
                  borderColor: "var(--grid-line)",
                  background: "#f8f8f8",
                  opacity: 0.62,
                  cursor: "not-allowed",
                }}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={false}
                  disabled
                  readOnly
                />
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 600, fontSize: "14px" }}>
                      Pay Online — UPI / Cards / Netbanking (Cashfree)
                    </span>
                    <span style={comingSoonBadgeStyle}>COMING SOON</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--grey)", marginTop: "2px" }}>
                    Instant online checkout launching shortly
                  </div>
                </div>
              </label>

              {/* Option 2: Cash on Delivery — Coming Soon */}
              <label
                style={{
                  ...radioCardStyle,
                  borderColor: "var(--grid-line)",
                  background: "#f8f8f8",
                  opacity: 0.62,
                  cursor: "not-allowed",
                }}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={false}
                  disabled
                  readOnly
                />
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 600, fontSize: "14px" }}>
                      Cash on Delivery (COD)
                    </span>
                    <span style={comingSoonBadgeStyle}>COMING SOON</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--grey)", marginTop: "2px" }}>
                    Pay at doorstep (+{formatMoney(codFee)} COD fee) — launching shortly
                  </div>
                </div>
              </label>

              {/* Option 3: Payment via WhatsApp — Active */}
              <label
                style={{
                  ...radioCardStyle,
                  borderColor: paymentMethod === "WHATSAPP" ? "#15803d" : "var(--grid-line)",
                  borderWidth: paymentMethod === "WHATSAPP" ? "2px" : "1px",
                  background: paymentMethod === "WHATSAPP" ? "#f0fdf4" : "#fff",
                }}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "WHATSAPP"}
                  onChange={() => setPaymentMethod("WHATSAPP")}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 700, fontSize: "14px", color: "#14532d" }}>
                      Payment via WhatsApp (GenZ-è Collection)
                    </span>
                    <span style={{ fontSize: "10px", fontWeight: 700, letterSpacing: "0.08em", padding: "3px 8px", borderRadius: "999px", background: "#15803d", color: "#fff" }}>
                      ACTIVE
                    </span>
                  </div>
                  <div style={{ fontSize: "12px", color: "#166534", marginTop: "3px" }}>
                    Your complete order details, address &amp; product images will open directly on GenZ-è Collection&apos;s WhatsApp for instant confirmation &amp; UPI payment.
                  </div>
                </div>
              </label>
            </div>
          </section>

          {errorMsg && (
            <div style={{ padding: "12px 14px", background: "#fff1f2", border: "1px solid #fda4af", color: "#9f1239", fontSize: "13px" }}>
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn btn-ink"
            style={{
              width: "100%",
              padding: "16px",
              fontSize: "14px",
              letterSpacing: "0.1em",
              background: paymentMethod === "WHATSAPP" ? "#15803d" : undefined,
              borderColor: paymentMethod === "WHATSAPP" ? "#15803d" : undefined,
            }}
          >
            {submitting
              ? "PREPARING WHATSAPP ORDER..."
              : `ORDER VIA WHATSAPP (${formatMoney(finalTotal)})`}
          </button>
        </form>

        {/* Right Column: Order Summary & Coupon */}
        <aside style={{ border: "1px solid var(--grid-line)", padding: "22px", background: "var(--sand)" }}>
          <h2 style={{ fontFamily: "var(--display)", fontSize: "15px", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "16px" }}>
            ORDER SUMMARY ({cart.reduce((s, l) => s + l.quantity, 0)} ITEMS)
          </h2>

          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
            {cart.map((line) => (
              <li key={line.key} style={{ display: "grid", gridTemplateColumns: "56px 1fr auto", gap: "12px", alignItems: "center" }}>
                <div style={{ width: "56px", height: "70px", background: "#eee", overflow: "hidden" }}>
                  {line.image && (
                    <img src={line.image} alt={line.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  )}
                </div>
                <div>
                  <div style={{ fontSize: "13px", fontWeight: 600, textTransform: "uppercase" }}>{line.title}</div>
                  <div style={{ fontSize: "12px", color: "var(--grey)", marginTop: "2px" }}>
                    Size: {line.variantTitle || "Standard"} &times; {line.quantity}
                  </div>
                </div>
                <div style={{ fontSize: "13px", fontWeight: 600 }}>{formatMoney(line.price * line.quantity)}</div>
              </li>
            ))}
          </ul>

          {/* Coupon Form */}
          <form onSubmit={handleApplyCoupon} style={{ display: "flex", gap: "8px", marginTop: "20px", paddingTop: "16px", borderTop: "1px solid var(--grid-line)" }}>
            <input
              type="text"
              placeholder="Discount / Coupon Code"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              style={{ ...inputStyle, flex: 1, background: "#fff" }}
            />
            <button type="submit" disabled={couponLoading} className="btn btn-ink" style={{ padding: "10px 16px" }}>
              {couponLoading ? "..." : "APPLY"}
            </button>
          </form>
          {couponMsg && (
            <div style={{ fontSize: "12px", marginTop: "6px", color: appliedCoupon ? "#15803d" : "#b91c1c", display: "flex", justifyContent: "space-between" }}>
              <span>{couponMsg}</span>
              {appliedCoupon && (
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponMsg("");
                    setCouponInput("");
                  }}
                  style={{ textDecoration: "underline", fontSize: "11px" }}
                >
                  Remove
                </button>
              )}
            </div>
          )}

          {/* Totals Breakdown */}
          <div style={{ marginTop: "18px", paddingTop: "16px", borderTop: "1px solid var(--grid-line)", display: "flex", flexDirection: "column", gap: "8px", fontSize: "13px" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Subtotal</span>
              <span>{formatMoney(cartSubtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div style={{ display: "flex", justifyContent: "space-between", color: "#15803d" }}>
                <span>Discount ({appliedCoupon?.code})</span>
                <span>&#8722;{formatMoney(discountAmount)}</span>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>{paymentMethod === "COD" ? "COD Handling Fee" : "Prepaid Shipping"}</span>
              <span>{shippingFee === 0 ? "FREE" : formatMoney(shippingFee)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "16px", paddingTop: "10px", borderTop: "1px solid var(--grid-line)", marginTop: "4px" }}>
              <span>TOTAL</span>
              <span>{formatMoney(finalTotal)}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "11px 12px",
  border: "1px solid var(--grid-line)",
  fontSize: "13px",
  fontFamily: "inherit",
  outline: "none",
};

const radioCardStyle: React.CSSProperties = {
  display: "flex",
  gap: "12px",
  alignItems: "flex-start",
  padding: "14px",
  border: "1px solid var(--grid-line)",
  cursor: "pointer",
};

const comingSoonBadgeStyle: React.CSSProperties = {
  fontSize: "10px",
  fontWeight: 700,
  letterSpacing: "0.08em",
  padding: "3px 8px",
  borderRadius: "999px",
  background: "#e5e5e5",
  color: "#525252",
};
