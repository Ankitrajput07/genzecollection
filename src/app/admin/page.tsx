"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatMoney, type HeroStory, type ReelItem } from "@/lib/catalog";
import { AdminAnalyticsPanel } from "@/components/AdminAnalyticsPanel";
import { AdminHeroVideosPanel } from "@/components/AdminHeroVideosPanel";
import { AdminReelsPanel } from "@/components/AdminReelsPanel";
import { uploadAdminMedia } from "@/lib/clientUpload";
import "./admin.css";

interface DbProduct {
  id: number;
  handle: string;
  title: string;
  product_type: string;
  price: number;
  compare_at_price: number | null;
  available: boolean;
  status: "ACTIVE" | "DRAFT" | "ARCHIVED";
  inventory_qty: number;
  sku: string;
  collection_handle: string;
  image_url: string;
  alt_image_url?: string;
  gallery_images?: string[];
  sizes: string[];
  description: string;
  created_at: string;
}

interface DbOrder {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  customer_city: string;
  shipping_address: string;
  payment_method: string;
  payment_status: "PAID" | "PENDING" | "REFUNDED" | "FAILED";
  fulfillment_status: "UNFULFILLED" | "IN_TRANSIT" | "FULFILLED" | "RETURNED";
  tracking_number: string;
  awb_code?: string;
  courier_name?: string;
  tracking_url?: string;
  label_url?: string;
  notes: string;
  items: { title: string; variantTitle?: string; quantity: number; price: number }[];
  subtotal: number;
  shipping_fee: number;
  total: number;
  status: "PENDING" | "DISPATCHED" | "DELIVERED" | "CANCELLED";
  created_at: string;
}

interface DbDiscount {
  id: string;
  code: string;
  type: "PERCENT" | "FIXED";
  value: number;
  active: boolean;
  usage_count: number;
}

interface DbSettings {
  brand_name: string;
  announcement: string;
  whatsapp: string;
  email: string;
  cod_fee: number;
  razorpay_enabled: boolean;
  razorpay_key_id: string;
  stripe_enabled: boolean;
  stripe_publishable_key: string;
  upi_enabled: boolean;
  upi_id: string;
  cod_enabled: boolean;
  free_shipping_min: number;
  hero_stories?: HeroStory[] | null;
  shoppable_reels?: ReelItem[] | null;
}

type NavTab =
  | "home"
  | "orders"
  | "products"
  | "inventory"
  | "customers"
  | "discounts"
  | "analytics"
  | "hero"
  | "reels"
  | "payments"
  | "settings";

export default function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [pin, setPin] = useState("");
  const [authErr, setAuthErr] = useState("");

  const [tab, setTab] = useState<NavTab>("home");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");

  const [products, setProducts] = useState<DbProduct[]>([]);
  const [orders, setOrders] = useState<DbOrder[]>([]);
  const [discounts, setDiscounts] = useState<DbDiscount[]>([]);
  const [settings, setSettings] = useState<DbSettings>({
    brand_name: "GenZ-è",
    announcement: "PREMIUM STYLES · AFFORDABLE PRICES — LATEST COLLECTION · EXCLUSIVE DEALS · STAY TRENDY",
    whatsapp: "919978656723",
    email: "genze.surat@gmail.com",
    cod_fee: 99,
    razorpay_enabled: false,
    razorpay_key_id: "",
    stripe_enabled: false,
    stripe_publishable_key: "",
    upi_enabled: true,
    upi_id: "ydwc@upi",
    cod_enabled: true,
    free_shipping_min: 0,
  });

  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState("");

  // Product filters & modal
  const [prodFilter, setProdFilter] = useState<"ALL" | "ACTIVE" | "DRAFT" | "ARCHIVED" | "OUT">("ALL");
  const [showProdModal, setShowProdModal] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [fTitle, setFTitle] = useState("");
  const [fType, setFType] = useState("Jacket");
  const [fPrice, setFPrice] = useState("1499");
  const [fMrp, setFMrp] = useState("2499");
  const [fStatus, setFStatus] = useState<"ACTIVE" | "DRAFT" | "ARCHIVED">("ACTIVE");
  const [fQty, setFQty] = useState("25");
  const [fSku, setFSku] = useState("");
  const [fImg, setFImg] = useState("");
  const [fGallery, setFGallery] = useState<string[]>([]);
  const [uploadingImgs, setUploadingImgs] = useState(false);
  const [fSizes, setFSizes] = useState("S, M, L, XL");
  const [fCollection, setFCollection] = useState("all");

  // Order detail drawer
  const [orderFilter, setOrderFilter] = useState<"ALL" | "UNFULFILLED" | "PAID" | "PENDING">("ALL");
  const [selectedOrder, setSelectedOrder] = useState<DbOrder | null>(null);

  // Discount creation
  const [newCode, setNewCode] = useState("");
  const [newDiscType, setNewDiscType] = useState<"PERCENT" | "FIXED">("PERCENT");
  const [newDiscVal, setNewDiscVal] = useState("10");

  useEffect(() => {
    fetch("/api/admin/auth")
      .then((r) => r.json())
      .then((d) => {
        if (d?.authed) setAuthed(true);
      })
      .catch(() => {});
  }, []);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? "" : cur)), 4000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, oRes, sRes, dRes] = await Promise.all([
        fetch("/api/products"),
        fetch("/api/orders"),
        fetch("/api/settings"),
        fetch("/api/discounts"),
      ]);
      const [pJson, oJson, sJson, dJson] = await Promise.all([
        pRes.json(),
        oRes.json(),
        sRes.json(),
        dRes.json(),
      ]);
      if (pJson.products) setProducts(pJson.products);
      if (oJson.orders) setOrders(oJson.orders);
      if (sJson.settings) setSettings((prev) => ({ ...prev, ...sJson.settings }));
      if (dJson.discounts) setDiscounts(dJson.discounts);
    } catch {
      flash("Could not connect to Supabase API.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authed) loadAll();
  }, [authed, loadAll]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr("");
    const res = await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
    });
    if (res.ok) {
      setAuthed(true);
    } else {
      setAuthErr("Invalid Admin PIN.");
    }
  };

  // Product actions
  const openCreateProduct = () => {
    setEditId(null);
    setFTitle("");
    setFType("Streetwear");
    setFPrice("1499");
    setFMrp("2499");
    setFStatus("ACTIVE");
    setFQty("25");
    setFSku("");
    setFImg("");
    setFGallery([]);
    setFSizes("S, M, L, XL");
    setFCollection("all");
    setShowProdModal(true);
  };

  const openEditProduct = (p: DbProduct) => {
    setEditId(p.id);
    setFTitle(p.title);
    setFType(p.product_type || "Streetwear");
    setFPrice(String(p.price));
    setFMrp(p.compare_at_price ? String(p.compare_at_price) : "");
    setFStatus(p.status || "ACTIVE");
    setFQty(String(p.inventory_qty ?? 25));
    setFSku(p.sku || "");
    setFImg("");
    const existingImgs = Array.isArray(p.gallery_images) && p.gallery_images.length > 0
      ? p.gallery_images
      : [p.image_url, p.alt_image_url].filter((u): u is string => Boolean(u && u.trim()));
    setFGallery(existingImgs);
    setFSizes((p.sizes || ["S", "M", "L", "XL"]).join(", "));
    setFCollection(p.collection_handle || "all");
    setShowProdModal(true);
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.max(0, Number(fQty) || 0);
    const mergedGallery = Array.from(
      new Set([...fGallery, ...(fImg.trim() ? [fImg.trim()] : [])])
    ).filter(Boolean);

    const payload = {
      id: editId ?? undefined,
      title: fTitle,
      product_type: fType,
      price: Number(fPrice) || 0,
      compare_at_price: fMrp ? Number(fMrp) : null,
      status: fStatus,
      inventory_qty: qty,
      available: qty > 0 && fStatus === "ACTIVE",
      sku: fSku,
      collection_handle: fCollection,
      image_url: mergedGallery[0] ?? "",
      alt_image_url: mergedGallery[1] ?? "",
      gallery_images: mergedGallery,
      sizes: fSizes.split(",").map((s) => s.trim()).filter(Boolean),
    };
    const res = await fetch("/api/products", {
      method: editId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setShowProdModal(false);
      flash(editId ? "Product saved to Supabase." : "Product created in Supabase.");
      loadAll();
    } else {
      const err = await res.json();
      flash(`Error: ${err.error || "Save failed"}`);
    }
  };

  const patchProduct = async (id: number, patch: Partial<DbProduct>) => {
    await fetch("/api/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    loadAll();
  };

  const deleteProduct = async (id: number) => {
    if (!confirm("Delete this product permanently from Supabase?")) return;
    await fetch(`/api/products?id=${id}`, { method: "DELETE" });
    flash("Product deleted.");
    loadAll();
  };

  // Order actions
  const patchOrder = async (id: string, patch: Partial<DbOrder>) => {
    const res = await fetch("/api/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      const { order } = await res.json();
      setSelectedOrder(order);
      flash(`Order ${order.order_number} updated.`);
      loadAll();
    }
  };

  // Discount actions
  const createDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim()) return;
    const res = await fetch("/api/discounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: newCode, type: newDiscType, value: Number(newDiscVal) || 10 }),
    });
    if (res.ok) {
      setNewCode("");
      flash("Discount code created.");
      loadAll();
    }
  };

  const toggleDiscount = async (d: DbDiscount) => {
    await fetch("/api/discounts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: d.id, active: !d.active }),
    });
    loadAll();
  };

  const deleteDiscount = async (id: string) => {
    await fetch(`/api/discounts?id=${id}`, { method: "DELETE" });
    flash("Discount removed.");
    loadAll();
  };

  // Settings save
  const saveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    if (res.ok) flash("Settings & payment gateways saved to Supabase.");
    else flash("Failed to save settings.");
  };

  // Derived data
  const q = globalSearch.trim().toLowerCase();
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (prodFilter === "ACTIVE" && p.status !== "ACTIVE") return false;
      if (prodFilter === "DRAFT" && p.status !== "DRAFT") return false;
      if (prodFilter === "ARCHIVED" && p.status !== "ARCHIVED") return false;
      if (prodFilter === "OUT" && p.available && (p.inventory_qty ?? 0) > 0) return false;
      if (q && !`${p.title} ${p.handle} ${p.sku} ${p.product_type}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, prodFilter, q]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderFilter === "UNFULFILLED" && o.fulfillment_status !== "UNFULFILLED") return false;
      if (orderFilter === "PAID" && o.payment_status !== "PAID") return false;
      if (orderFilter === "PENDING" && o.payment_status !== "PENDING") return false;
      if (q && !`${o.order_number} ${o.customer_name} ${o.customer_phone} ${o.customer_city}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [orders, orderFilter, q]);

  const customers = useMemo(() => {
    const map = new Map<string, { name: string; phone: string; city: string; orders: number; spent: number }>();
    for (const o of orders) {
      const key = o.customer_phone || o.customer_name;
      const cur = map.get(key) ?? { name: o.customer_name, phone: o.customer_phone, city: o.customer_city, orders: 0, spent: 0 };
      cur.orders += 1;
      if (o.status !== "CANCELLED") cur.spent += Number(o.total || 0);
      map.set(key, cur);
    }
    return [...map.values()];
  }, [orders]);

  const totalRevenue = orders
    .filter((o) => o.status !== "CANCELLED")
    .reduce((s, o) => s + Number(o.total || 0), 0);
  const unfulfilledCount = orders.filter((o) => o.fulfillment_status === "UNFULFILLED").length;
  const activeProdCount = products.filter((p) => (p.status || "ACTIVE") === "ACTIVE" && p.available).length;
  const outOfStockCount = products.filter((p) => !p.available || (p.inventory_qty ?? 0) <= 0).length;

  // Login Gate
  if (!authed) {
    return (
      <div className="sh-login-wrap">
        <div className="sh-login-card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px" }}>
            <img src="/assets/logo-genz-e.svg" alt="Genz-è" style={{ height: "38px", width: "auto" }} />
            <span className="sh-pill sh-pill-green">Admin Console</span>
          </div>
          <h1 style={{ fontSize: "20px", fontWeight: 700, marginBottom: "6px" }}>Sign in to GenZ-è Admin</h1>
          <p style={{ fontSize: "13px", color: "#616161", marginBottom: "20px" }}>
            Manage products, inventory, orders, and payment gateways backed by Supabase.
          </p>
          <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div className="sh-field">
              <label htmlFor="adminPin">Store Admin PIN (default: 2018)</label>
              <input
                id="adminPin"
                className="sh-input"
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="2018"
                autoFocus
              />
            </div>
            {authErr && <p style={{ color: "#c5280c", fontSize: "12.5px", fontWeight: 600 }}>{authErr}</p>}
            <button type="submit" className="sh-btn sh-btn-primary" style={{ height: "40px", width: "100%" }}>
              Continue to Admin
            </button>
            <Link href="/" style={{ textAlign: "center", fontSize: "12.5px", color: "#616161", textDecoration: "underline" }}>
              &larr; Back to Storefront
            </Link>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="sh-shell">
      {/* Top Dark Bar (Shopify Polaris Style) */}
      <header className="sh-top">
        <div className="sh-top-brand">
          <button
            type="button"
            className="sh-top-btn sh-menu-toggle"
            onClick={() => setMobileMenu((v) => !v)}
            aria-label="Toggle sidebar"
          >
            &#9776;
          </button>
          <span>{settings.brand_name}</span>
          <span className="sh-top-badge">&#9679; Supabase Live</span>
        </div>

        <input
          className="sh-top-search"
          type="search"
          value={globalSearch}
          onChange={(e) => setGlobalSearch(e.target.value)}
          placeholder="Search products, SKU, orders, customers..."
        />

        <div className="sh-top-actions">
          <button type="button" className="sh-top-btn" onClick={loadAll}>
            {loading ? "Syncing..." : "Refresh"}
          </button>
          <Link href="/" className="sh-top-btn">
            Online Store &#8599;
          </Link>
          <button
            type="button"
            className="sh-top-btn"
            onClick={async () => {
              await fetch("/api/admin/auth", { method: "DELETE" });
              setAuthed(false);
            }}
          >
            Lock
          </button>
        </div>
      </header>

      {/* Mobile Sidebar Backdrop */}
      <div
        className={`sh-side-backdrop${mobileMenu ? " is-open" : ""}`}
        onClick={() => setMobileMenu(false)}
      />

      {/* Left Sidebar Navigation */}
      <aside className={`sh-side${mobileMenu ? " is-open" : ""}`}>
        <div>
          <nav className="sh-nav">
            <button type="button" className={`sh-nav-btn${tab === "home" ? " is-active" : ""}`} onClick={() => { setTab("home"); setMobileMenu(false); }}>
              <span>Home</span>
            </button>
            <button type="button" className={`sh-nav-btn${tab === "orders" ? " is-active" : ""}`} onClick={() => { setTab("orders"); setMobileMenu(false); }}>
              <span>Orders</span>
              {unfulfilledCount > 0 && <span className="sh-nav-count">{unfulfilledCount}</span>}
            </button>
            <button type="button" className={`sh-nav-btn${tab === "products" ? " is-active" : ""}`} onClick={() => { setTab("products"); setMobileMenu(false); }}>
              <span>Products</span>
              <span className="sh-nav-count">{products.length}</span>
            </button>
            <button type="button" className={`sh-nav-btn${tab === "inventory" ? " is-active" : ""}`} onClick={() => { setTab("inventory"); setMobileMenu(false); }}>
              <span>Inventory</span>
              {outOfStockCount > 0 && <span className="sh-nav-count">{outOfStockCount}</span>}
            </button>
            <button type="button" className={`sh-nav-btn${tab === "customers" ? " is-active" : ""}`} onClick={() => { setTab("customers"); setMobileMenu(false); }}>
              <span>Customers</span>
              <span className="sh-nav-count">{customers.length}</span>
            </button>
            <button type="button" className={`sh-nav-btn${tab === "discounts" ? " is-active" : ""}`} onClick={() => { setTab("discounts"); setMobileMenu(false); }}>
              <span>Discounts</span>
              <span className="sh-nav-count">{discounts.length}</span>
            </button>
            <button type="button" className={`sh-nav-btn${tab === "analytics" ? " is-active" : ""}`} onClick={() => { setTab("analytics"); setMobileMenu(false); }}>
              <span>Analytics &amp; Tracking</span>
            </button>

            <div className="sh-side-label">Configuration</div>
            <button type="button" className={`sh-nav-btn${tab === "hero" ? " is-active" : ""}`} onClick={() => { setTab("hero"); setMobileMenu(false); }}>
              <span>Hero Videos</span>
            </button>
            <button type="button" className={`sh-nav-btn${tab === "reels" ? " is-active" : ""}`} onClick={() => { setTab("reels"); setMobileMenu(false); }}>
              <span>Product Reels</span>
            </button>
            <button type="button" className={`sh-nav-btn${tab === "payments" ? " is-active" : ""}`} onClick={() => { setTab("payments"); setMobileMenu(false); }}>
              <span>Payments</span>
            </button>
            <button type="button" className={`sh-nav-btn${tab === "settings" ? " is-active" : ""}`} onClick={() => { setTab("settings"); setMobileMenu(false); }}>
              <span>Store Settings</span>
            </button>
          </nav>
        </div>

        <div style={{ fontSize: "11.5px", color: "#666", padding: "10px", borderTop: "1px solid #dcdcdc" }}>
          <div style={{ fontWeight: 600, color: "#222" }}>Kim, Surat Store</div>
          <div>Postgres 17 &middot; ap-southeast-1</div>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="sh-main">
        <div className="sh-wrap">
          {toast && (
            <div className="sh-toast">
              <span>{toast}</span>
              <button type="button" onClick={() => setToast("")} style={{ color: "#fff" }}>
                &times;
              </button>
            </div>
          )}

          {/* HOME / ANALYTICS */}
          {tab === "home" && (
            <>
              <div className="sh-head">
                <h1 className="sh-title">Home</h1>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button type="button" className="sh-btn" onClick={() => setTab("payments")}>
                    Payment Gateways
                  </button>
                  <button type="button" className="sh-btn sh-btn-primary" onClick={() => { setTab("products"); openCreateProduct(); }}>
                    + Add product
                  </button>
                </div>
              </div>

              <div className="sh-kpis">
                <div className="sh-card sh-card-pad">
                  <div className="sh-kpi-label">Total sales</div>
                  <div className="sh-kpi-val">{formatMoney(totalRevenue)}</div>
                  <div className="sh-kpi-sub">{orders.length} total orders</div>
                </div>
                <div className="sh-card sh-card-pad">
                  <div className="sh-kpi-label">Orders to fulfill</div>
                  <div className="sh-kpi-val">{unfulfilledCount}</div>
                  <div className="sh-kpi-sub">Dispatched within 24h target</div>
                </div>
                <div className="sh-card sh-card-pad">
                  <div className="sh-kpi-label">Active products</div>
                  <div className="sh-kpi-val">{activeProdCount} / {products.length}</div>
                  <div className="sh-kpi-sub">{outOfStockCount} out of stock</div>
                </div>
                <div className="sh-card sh-card-pad">
                  <div className="sh-kpi-label">Active gateways</div>
                  <div className="sh-kpi-val">
                    {[settings.upi_enabled && "UPI", settings.razorpay_enabled && "Razorpay", settings.stripe_enabled && "Stripe", settings.cod_enabled && "COD"]
                      .filter(Boolean)
                      .join(", ") || "None"}
                  </div>
                  <div className="sh-kpi-sub">COD Fee: {formatMoney(settings.cod_fee)}</div>
                </div>
              </div>

              <div className="sh-card">
                <div style={{ padding: "14px 18px", borderBottom: "1px solid #ebebeb", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong>Recent Orders</strong>
                  <button type="button" className="sh-btn" onClick={() => setTab("orders")}>
                    View all orders
                  </button>
                </div>
                {orders.length === 0 ? (
                  <div className="sh-card-pad" style={{ color: "#616161" }}>
                    No orders yet. Add a product on the storefront and complete checkout in the Cart Drawer to see real orders appear here immediately.
                  </div>
                ) : (
                  <div className="sh-table-wrap">
                    <table className="sh-table">
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Customer</th>
                          <th>Payment</th>
                          <th>Fulfillment</th>
                          <th>Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.slice(0, 6).map((o) => (
                          <tr key={o.id} style={{ cursor: "pointer" }} onClick={() => setSelectedOrder(o)}>
                            <td><strong>{o.order_number}</strong></td>
                            <td>{o.customer_name} &middot; {o.customer_city}</td>
                            <td>
                              <span className={`sh-pill ${o.payment_status === "PAID" ? "sh-pill-green" : o.payment_status === "REFUNDED" ? "sh-pill-gray" : "sh-pill-amber"}`}>
                                {o.payment_status} ({o.payment_method})
                              </span>
                            </td>
                            <td>
                              <span className={`sh-pill ${o.fulfillment_status === "FULFILLED" ? "sh-pill-green" : o.fulfillment_status === "IN_TRANSIT" ? "sh-pill-blue" : "sh-pill-amber"}`}>
                                {o.fulfillment_status}
                              </span>
                            </td>
                            <td><strong>{formatMoney(o.total)}</strong></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {/* ORDERS */}
          {tab === "orders" && (
            <>
              <div className="sh-head">
                <h1 className="sh-title">Orders</h1>
                <span style={{ fontSize: "12.5px", color: "#616161" }}>Click any order to view full details, tracking &amp; status</span>
              </div>

              <div className="sh-card">
                <div className="sh-tabs">
                  {(["ALL", "UNFULFILLED", "PAID", "PENDING"] as const).map((f) => (
                    <button key={f} type="button" className={`sh-tab${orderFilter === f ? " is-active" : ""}`} onClick={() => setOrderFilter(f)}>
                      {f === "ALL" ? `All (${orders.length})` : f}
                    </button>
                  ))}
                </div>
                {filteredOrders.length === 0 ? (
                  <div className="sh-card-pad" style={{ color: "#616161" }}>No orders match this view.</div>
                ) : (
                  <div className="sh-table-wrap">
                    <table className="sh-table">
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Date</th>
                          <th>Customer</th>
                          <th>Total</th>
                          <th>Payment status</th>
                          <th>Fulfillment status</th>
                          <th>Items</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredOrders.map((o) => (
                          <tr key={o.id} style={{ cursor: "pointer" }} onClick={() => setSelectedOrder(o)}>
                            <td><strong>{o.order_number}</strong></td>
                            <td style={{ color: "#616161", whiteSpace: "nowrap" }}>
                              {new Date(o.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                            </td>
                            <td>
                              <div>{o.customer_name}</div>
                              <div style={{ fontSize: "11.5px", color: "#707070" }}>{o.customer_phone}</div>
                            </td>
                            <td><strong>{formatMoney(o.total)}</strong></td>
                            <td>
                              <span className={`sh-pill ${o.payment_status === "PAID" ? "sh-pill-green" : o.payment_status === "FAILED" ? "sh-pill-red" : "sh-pill-amber"}`}>
                                {o.payment_status} &middot; {o.payment_method}
                              </span>
                            </td>
                            <td>
                              <span className={`sh-pill ${o.fulfillment_status === "FULFILLED" ? "sh-pill-green" : o.fulfillment_status === "IN_TRANSIT" ? "sh-pill-blue" : "sh-pill-amber"}`}>
                                {o.fulfillment_status}
                              </span>
                            </td>
                            <td>{(o.items || []).reduce((s, it) => s + (it.quantity || 1), 0)} items</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {/* PRODUCTS */}
          {tab === "products" && (
            <>
              <div className="sh-head">
                <h1 className="sh-title">Products</h1>
                <button type="button" className="sh-btn sh-btn-primary" onClick={openCreateProduct}>
                  + Add product
                </button>
              </div>

              <div className="sh-card">
                <div className="sh-tabs">
                  {(
                    [
                      ["ALL", `All (${products.length})`],
                      ["ACTIVE", "Active"],
                      ["DRAFT", "Draft"],
                      ["ARCHIVED", "Archived"],
                      ["OUT", `Out of Stock (${outOfStockCount})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button key={key} type="button" className={`sh-tab${prodFilter === key ? " is-active" : ""}`} onClick={() => setProdFilter(key)}>
                      {label}
                    </button>
                  ))}
                </div>

                <div className="sh-table-wrap">
                  <table className="sh-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Status</th>
                        <th>Availability</th>
                        <th>Inventory</th>
                        <th>Price</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredProducts.map((p) => (
                        <tr key={p.id}>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                              {p.image_url && (
                                <img src={p.image_url} alt="" style={{ width: "38px", height: "46px", objectFit: "cover", borderRadius: "6px", border: "1px solid #e3e3e3" }} />
                              )}
                              <div>
                                <div style={{ fontWeight: 600, color: "#1a1a1a" }}>{p.title}</div>
                                <div style={{ fontSize: "11.5px", color: "#707070" }}>{p.product_type || "Streetwear"} &middot; /{p.handle}</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <select
                              className="sh-select"
                              style={{ width: "110px", height: "30px", fontSize: "12px" }}
                              value={p.status || "ACTIVE"}
                              onChange={(e) =>
                                patchProduct(p.id, {
                                  status: e.target.value as DbProduct["status"],
                                  available: e.target.value === "ACTIVE" && (p.inventory_qty ?? 0) > 0,
                                })
                              }
                            >
                              <option value="ACTIVE">Active</option>
                              <option value="DRAFT">Draft</option>
                              <option value="ARCHIVED">Archived</option>
                            </select>
                          </td>
                          <td>
                            <button
                              type="button"
                              className={`sh-pill ${p.available ? "sh-pill-green" : "sh-pill-red"}`}
                              onClick={() => patchProduct(p.id, { available: !p.available })}
                            >
                              {p.available ? "Available" : "Sold Out"}
                            </button>
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>
                            <span style={{ color: (p.inventory_qty ?? 0) <= 5 ? "#c5280c" : "#303030", fontWeight: 600 }}>
                              {p.inventory_qty ?? 25}
                            </span>{" "}
                            in stock
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>
                            <strong>{formatMoney(p.price)}</strong>
                            {p.compare_at_price && (
                              <span style={{ marginLeft: "6px", color: "#8a8a8a", textDecoration: "line-through", fontSize: "11.5px" }}>
                                {formatMoney(p.compare_at_price)}
                              </span>
                            )}
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>
                            <button type="button" className="sh-btn" style={{ height: "28px", padding: "0 10px", marginRight: "6px" }} onClick={() => openEditProduct(p)}>
                              Edit
                            </button>
                            <button type="button" className="sh-btn sh-btn-danger" style={{ height: "28px", padding: "0 10px" }} onClick={() => deleteProduct(p.id)}>
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* INVENTORY */}
          {tab === "inventory" && (
            <>
              <div className="sh-head">
                <h1 className="sh-title">Inventory &amp; Availability</h1>
              </div>
              <div className="sh-card">
                <div className="sh-table-wrap">
                  <table className="sh-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>SKU</th>
                        <th>Available Qty</th>
                        <th>Quick Adjust</th>
                        <th>Storefront Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredProducts.map((p) => (
                        <tr key={p.id}>
                          <td style={{ fontWeight: 600 }}>{p.title}</td>
                          <td style={{ color: "#707070" }}>{p.sku || `YDWC-${p.id}`}</td>
                          <td>
                            <strong style={{ color: (p.inventory_qty ?? 0) === 0 ? "#c5280c" : "#111" }}>
                              {p.inventory_qty ?? 25}
                            </strong>
                          </td>
                          <td>
                            <div style={{ display: "inline-flex", gap: "6px" }}>
                              <button
                                type="button"
                                className="sh-btn"
                                style={{ height: "28px", padding: "0 10px" }}
                                onClick={() => {
                                  const next = Math.max(0, (p.inventory_qty ?? 25) - 5);
                                  patchProduct(p.id, { inventory_qty: next, available: next > 0 });
                                }}
                              >
                                -5
                              </button>
                              <button
                                type="button"
                                className="sh-btn"
                                style={{ height: "28px", padding: "0 10px" }}
                                onClick={() => {
                                  const next = (p.inventory_qty ?? 25) + 10;
                                  patchProduct(p.id, { inventory_qty: next, available: true });
                                }}
                              >
                                +10
                              </button>
                              <button
                                type="button"
                                className="sh-btn sh-btn-danger"
                                style={{ height: "28px", padding: "0 10px" }}
                                onClick={() => patchProduct(p.id, { inventory_qty: 0, available: false })}
                              >
                                Mark 0
                              </button>
                            </div>
                          </td>
                          <td>
                            <span className={`sh-pill ${p.available ? "sh-pill-green" : "sh-pill-red"}`}>
                              {p.available ? "In Stock" : "Out of Stock"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* CUSTOMERS */}
          {tab === "customers" && (
            <>
              <div className="sh-head">
                <h1 className="sh-title">Customers</h1>
              </div>
              <div className="sh-card">
                {customers.length === 0 ? (
                  <div className="sh-card-pad" style={{ color: "#616161" }}>
                    Customers are automatically added when orders are placed on the storefront.
                  </div>
                ) : (
                  <div className="sh-table-wrap">
                    <table className="sh-table">
                      <thead>
                        <tr>
                          <th>Customer</th>
                          <th>Phone</th>
                          <th>City</th>
                          <th>Orders</th>
                          <th>Amount spent</th>
                        </tr>
                      </thead>
                      <tbody>
                        {customers.map((c) => (
                          <tr key={c.phone + c.name}>
                            <td><strong>{c.name}</strong></td>
                            <td>{c.phone}</td>
                            <td>{c.city}</td>
                            <td>{c.orders}</td>
                            <td><strong>{formatMoney(c.spent)}</strong></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {/* DISCOUNTS */}
          {tab === "discounts" && (
            <>
              <div className="sh-head">
                <h1 className="sh-title">Discounts &amp; Promo Codes</h1>
              </div>

              <div className="sh-card sh-card-pad" style={{ marginBottom: "16px" }}>
                <form onSubmit={createDiscount} className="sh-grid-2" style={{ alignItems: "end" }}>
                  <div className="sh-field">
                    <label>Code (e.g. YDWC20)</label>
                    <input className="sh-input" required value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="YDWC20" />
                  </div>
                  <div className="sh-field">
                    <label>Type</label>
                    <select className="sh-select" value={newDiscType} onChange={(e) => setNewDiscType(e.target.value as "PERCENT" | "FIXED")}>
                      <option value="PERCENT">Percentage (%)</option>
                      <option value="FIXED">Fixed Amount (Rs.)</option>
                    </select>
                  </div>
                  <div className="sh-field">
                    <label>Value</label>
                    <input className="sh-input" type="number" required value={newDiscVal} onChange={(e) => setNewDiscVal(e.target.value)} />
                  </div>
                  <button type="submit" className="sh-btn sh-btn-primary" style={{ height: "36px" }}>
                    Create discount
                  </button>
                </form>
              </div>

              <div className="sh-card">
                <div className="sh-table-wrap">
                  <table className="sh-table">
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Discount</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {discounts.map((d) => (
                        <tr key={d.id}>
                          <td><strong>{d.code}</strong></td>
                          <td>{d.type === "PERCENT" ? `${d.value}% OFF` : `${formatMoney(d.value)} OFF`}</td>
                          <td>
                            <button
                              type="button"
                              className={`sh-pill ${d.active ? "sh-pill-green" : "sh-pill-gray"}`}
                              onClick={() => toggleDiscount(d)}
                            >
                              {d.active ? "Active" : "Paused"}
                            </button>
                          </td>
                          <td>
                            <button type="button" className="sh-btn sh-btn-danger" style={{ height: "28px", padding: "0 10px" }} onClick={() => deleteDiscount(d.id)}>
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* ANALYTICS & USER ACTION TRACKING */}
          {tab === "analytics" && (
            <AdminAnalyticsPanel storeBrand={settings.brand_name} />
          )}

          {/* HERO VIDEOS MANAGER */}
          {tab === "hero" && (
            <AdminHeroVideosPanel
              initialStories={settings.hero_stories}
              onSaved={(stories) => setSettings((prev) => ({ ...prev, hero_stories: stories }))}
              flash={flash}
            />
          )}

          {/* PRODUCT REELS MANAGER */}
          {tab === "reels" && (
            <AdminReelsPanel
              initialReels={settings.shoppable_reels}
              products={products}
              onSaved={(reels) => setSettings((prev) => ({ ...prev, shoppable_reels: reels }))}
              flash={flash}
            />
          )}

          {/* PAYMENTS INTEGRATION */}
          {tab === "payments" && (
            <>
              <div className="sh-head">
                <h1 className="sh-title">Payment Integrations</h1>
                <button type="button" className="sh-btn sh-btn-primary" onClick={() => saveSettings()}>
                  Save payment settings
                </button>
              </div>

              <div style={{ display: "grid", gap: "14px" }}>
                {/* Razorpay */}
                <div className="sh-pay-card">
                  <div className="sh-switch-row">
                    <div>
                      <strong>Razorpay (India — UPI, Cards, NetBanking)</strong>
                      <div style={{ fontSize: "12px", color: "#616161" }}>Accept instant prepaid orders across India.</div>
                    </div>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={settings.razorpay_enabled}
                        onChange={(e) => setSettings({ ...settings, razorpay_enabled: e.target.checked })}
                      />
                      {settings.razorpay_enabled ? "Enabled" : "Disabled"}
                    </label>
                  </div>
                  <div className="sh-field">
                    <label>Razorpay Key ID (rzp_live_... or rzp_test_...)</label>
                    <input
                      className="sh-input"
                      value={settings.razorpay_key_id}
                      onChange={(e) => setSettings({ ...settings, razorpay_key_id: e.target.value })}
                      placeholder="rzp_live_xxxxxxxxxxxxxx"
                    />
                  </div>
                </div>

                {/* Direct UPI */}
                <div className="sh-pay-card">
                  <div className="sh-switch-row">
                    <div>
                      <strong>Direct UPI (GPay / PhonePe / Paytm)</strong>
                      <div style={{ fontSize: "12px", color: "#616161" }}>Zero-fee prepaid UPI checkout.</div>
                    </div>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={settings.upi_enabled}
                        onChange={(e) => setSettings({ ...settings, upi_enabled: e.target.checked })}
                      />
                      {settings.upi_enabled ? "Enabled" : "Disabled"}
                    </label>
                  </div>
                  <div className="sh-field">
                    <label>Merchant UPI ID</label>
                    <input
                      className="sh-input"
                      value={settings.upi_id}
                      onChange={(e) => setSettings({ ...settings, upi_id: e.target.value })}
                      placeholder="ydwc@upi"
                    />
                  </div>
                </div>

                {/* Stripe */}
                <div className="sh-pay-card">
                  <div className="sh-switch-row">
                    <div>
                      <strong>Stripe (International Cards)</strong>
                      <div style={{ fontSize: "12px", color: "#616161" }}>Accept global Visa / Mastercard / Apple Pay.</div>
                    </div>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={settings.stripe_enabled}
                        onChange={(e) => setSettings({ ...settings, stripe_enabled: e.target.checked })}
                      />
                      {settings.stripe_enabled ? "Enabled" : "Disabled"}
                    </label>
                  </div>
                  <div className="sh-field">
                    <label>Stripe Publishable Key (pk_live_... or pk_test_...)</label>
                    <input
                      className="sh-input"
                      value={settings.stripe_publishable_key}
                      onChange={(e) => setSettings({ ...settings, stripe_publishable_key: e.target.value })}
                      placeholder="pk_test_xxxxxxxxxxxxxx"
                    />
                  </div>
                </div>

                {/* Cash on Delivery */}
                <div className="sh-pay-card">
                  <div className="sh-switch-row">
                    <div>
                      <strong>Cash on Delivery (COD)</strong>
                      <div style={{ fontSize: "12px", color: "#616161" }}>Optional COD handling charge added at checkout.</div>
                    </div>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={settings.cod_enabled}
                        onChange={(e) => setSettings({ ...settings, cod_enabled: e.target.checked })}
                      />
                      {settings.cod_enabled ? "Enabled" : "Disabled"}
                    </label>
                  </div>
                  <div className="sh-grid-2">
                    <div className="sh-field">
                      <label>COD Handling Fee (Rs.)</label>
                      <input
                        className="sh-input"
                        type="number"
                        value={settings.cod_fee}
                        onChange={(e) => setSettings({ ...settings, cod_fee: Number(e.target.value) })}
                      />
                    </div>
                    <div className="sh-field">
                      <label>Free Shipping Min Order (Rs., 0 = always free)</label>
                      <input
                        className="sh-input"
                        type="number"
                        value={settings.free_shipping_min}
                        onChange={(e) => setSettings({ ...settings, free_shipping_min: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* STORE SETTINGS */}
          {tab === "settings" && (
            <>
              <div className="sh-head">
                <h1 className="sh-title">Store Settings</h1>
              </div>
              <form className="sh-card sh-card-pad" onSubmit={saveSettings} style={{ display: "grid", gap: "14px", maxWidth: "640px" }}>
                <div className="sh-field">
                  <label>Brand Name</label>
                  <input className="sh-input" value={settings.brand_name} onChange={(e) => setSettings({ ...settings, brand_name: e.target.value })} />
                </div>
                <div className="sh-field">
                  <label>Top Announcement Bar Text</label>
                  <input className="sh-input" value={settings.announcement} onChange={(e) => setSettings({ ...settings, announcement: e.target.value })} />
                </div>
                <div className="sh-grid-2">
                  <div className="sh-field">
                    <label>WhatsApp Number (with country code)</label>
                    <input className="sh-input" value={settings.whatsapp} onChange={(e) => setSettings({ ...settings, whatsapp: e.target.value })} />
                  </div>
                  <div className="sh-field">
                    <label>Support Email</label>
                    <input className="sh-input" value={settings.email} onChange={(e) => setSettings({ ...settings, email: e.target.value })} />
                  </div>
                </div>
                <div>
                  <button type="submit" className="sh-btn sh-btn-primary">
                    Save store settings
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </main>

      {/* ADD / EDIT PRODUCT DRAWER */}
      {showProdModal && (
        <div className="sh-drawer-bg" onClick={(e) => { if (e.target === e.currentTarget) setShowProdModal(false); }}>
          <div className="sh-drawer">
            <div className="sh-drawer-head">
              <strong>{editId ? "Edit Product" : "Add New Product"}</strong>
              <button type="button" className="sh-btn" onClick={() => setShowProdModal(false)}>Close</button>
            </div>
            <form className="sh-drawer-body" onSubmit={saveProduct}>
              <div className="sh-card sh-card-pad" style={{ display: "grid", gap: "12px" }}>
                <div className="sh-field">
                  <label>Product Title</label>
                  <input className="sh-input" required value={fTitle} onChange={(e) => setFTitle(e.target.value)} />
                </div>
                <div className="sh-grid-2">
                  <div className="sh-field">
                    <label>Status</label>
                    <select className="sh-select" value={fStatus} onChange={(e) => setFStatus(e.target.value as DbProduct["status"])}>
                      <option value="ACTIVE">Active (Visible)</option>
                      <option value="DRAFT">Draft (Hidden)</option>
                      <option value="ARCHIVED">Archived</option>
                    </select>
                  </div>
                  <div className="sh-field">
                    <label>Category / Type</label>
                    <input className="sh-input" value={fType} onChange={(e) => setFType(e.target.value)} />
                  </div>
                </div>
                <div className="sh-field">
                  <label>Storefront Collection</label>
                  <select className="sh-select" value={fCollection} onChange={(e) => setFCollection(e.target.value)}>
                    <option value="all">All Products &amp; New Arrivals</option>
                    <option value="racing-jacket-1">Racing &amp; Bomber Jackets</option>
                    <option value="cny-jacket">CNY Jackets</option>
                    <option value="t-shirts">T-Shirts &amp; Henleys</option>
                    <option value="waffle">Waffle Collection</option>
                    <option value="shirt">Shirts</option>
                    <option value="hoodies">Hoodies &amp; Zippers</option>
                    <option value="sweatshirt">Trackpants &amp; Lowers</option>
                    <option value="combo-offer">Combo Offers</option>
                  </select>
                </div>
                <div className="sh-grid-2">
                  <div className="sh-field">
                    <label>Price (Rs.)</label>
                    <input className="sh-input" type="number" required value={fPrice} onChange={(e) => setFPrice(e.target.value)} />
                  </div>
                  <div className="sh-field">
                    <label>Compare-at MRP (Rs.)</label>
                    <input className="sh-input" type="number" value={fMrp} onChange={(e) => setFMrp(e.target.value)} />
                  </div>
                </div>
                <div className="sh-grid-2">
                  <div className="sh-field">
                    <label>Inventory Qty</label>
                    <input className="sh-input" type="number" value={fQty} onChange={(e) => setFQty(e.target.value)} />
                  </div>
                  <div className="sh-field">
                    <label>SKU</label>
                    <input className="sh-input" value={fSku} onChange={(e) => setFSku(e.target.value)} placeholder="YDWC-JKT-01" />
                  </div>
                </div>
                <div className="sh-field">
                  <label>Sizes (comma-separated)</label>
                  <input className="sh-input" value={fSizes} onChange={(e) => setFSizes(e.target.value)} />
                </div>
                <div className="sh-field">
                  <label>Product Images ({fGallery.length} added — #1 is Primary, #2 is Hover)</label>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                    <label
                      className="sh-btn"
                      style={{ cursor: uploadingImgs ? "wait" : "pointer", display: "inline-flex", alignItems: "center" }}
                    >
                      {uploadingImgs ? "Uploading..." : "+ Upload Image Files"}
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={uploadingImgs}
                        style={{ display: "none" }}
                        onChange={async (e) => {
                          const files = Array.from(e.target.files || []);
                          if (files.length === 0) return;
                          setUploadingImgs(true);
                          try {
                            const uploaded: string[] = [];
                            for (const file of files) {
                              const res = await uploadAdminMedia(file, {
                                folder: "genze/products",
                                resourceType: "image",
                              });
                              if (res.url) uploaded.push(res.url);
                            }
                            if (uploaded.length > 0) {
                              setFGallery((prev) => Array.from(new Set([...prev, ...uploaded])));
                              flash(`Uploaded ${uploaded.length} image(s) directly to Cloudinary!`);
                            }
                          } catch (err) {
                            flash(err instanceof Error ? err.message : "Image upload failed.");
                          } finally {
                            setUploadingImgs(false);
                            e.target.value = "";
                          }
                        }}
                      />
                    </label>
                    <span style={{ fontSize: "11.5px", color: "#666" }}>Select 1 or multiple photos at once</span>
                  </div>

                  <div style={{ display: "flex", gap: "6px", marginTop: "8px" }}>
                    <input
                      className="sh-input"
                      value={fImg}
                      onChange={(e) => setFImg(e.target.value)}
                      placeholder="Or paste image URL (https://...) and click Add"
                    />
                    <button
                      type="button"
                      className="sh-btn"
                      onClick={() => {
                        const url = fImg.trim();
                        if (!url) return;
                        setFGallery((prev) => (prev.includes(url) ? prev : [...prev, url]));
                        setFImg("");
                      }}
                    >
                      + Add URL
                    </button>
                  </div>

                  {fGallery.length > 0 && (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(84px, 1fr))", gap: "8px", marginTop: "10px" }}>
                      {fGallery.map((url, idx) => (
                        <div
                          key={url}
                          style={{
                            position: "relative",
                            border: idx === 0 ? "2px solid #111" : "1px solid #ddd",
                            borderRadius: "6px",
                            overflow: "hidden",
                            background: "#f5f5f5",
                          }}
                        >
                          <img src={url} alt="" style={{ width: "100%", height: "88px", objectFit: "cover", display: "block" }} />
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "3px 4px", background: "#fff", fontSize: "10px" }}>
                            <span style={{ fontWeight: 700 }}>{idx === 0 ? "Main" : idx === 1 ? "Hover" : `#${idx + 1}`}</span>
                            <div style={{ display: "flex", gap: "4px" }}>
                              {idx > 0 && (
                                <button
                                  type="button"
                                  title="Set as Primary"
                                  onClick={() =>
                                    setFGallery((prev) => [url, ...prev.filter((u) => u !== url)])
                                  }
                                  style={{ border: "none", background: "none", cursor: "pointer", padding: 0, fontSize: "11px" }}
                                >
                                  ★
                                </button>
                              )}
                              <button
                                type="button"
                                title="Remove image"
                                onClick={() => setFGallery((prev) => prev.filter((u) => u !== url))}
                                style={{ border: "none", background: "none", cursor: "pointer", padding: 0, color: "#b91c1c", fontWeight: 700 }}
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <button type="submit" className="sh-btn sh-btn-primary" style={{ height: "40px" }}>
                {editId ? "Save Changes" : "Create Product"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ORDER DETAILS DRAWER */}
      {selectedOrder && (
        <div className="sh-drawer-bg" onClick={(e) => { if (e.target === e.currentTarget) setSelectedOrder(null); }}>
          <div className="sh-drawer">
            <div className="sh-drawer-head">
              <div>
                <strong>{selectedOrder.order_number}</strong>
                <div style={{ fontSize: "11.5px", color: "#616161" }}>
                  {new Date(selectedOrder.created_at).toLocaleString("en-IN")}
                </div>
              </div>
              <button type="button" className="sh-btn" onClick={() => setSelectedOrder(null)}>Close</button>
            </div>
            <div className="sh-drawer-body">
              <div className="sh-card sh-card-pad" style={{ display: "grid", gap: "10px" }}>
                <strong>Customer &amp; Shipping</strong>
                <div>{selectedOrder.customer_name}</div>
                <div style={{ color: "#616161", fontSize: "12.5px" }}>
                  Phone: {selectedOrder.customer_phone}
                  {selectedOrder.customer_email ? ` · ${selectedOrder.customer_email}` : ""}
                </div>
                <div style={{ color: "#616161", fontSize: "12.5px" }}>
                  {selectedOrder.shipping_address ? `${selectedOrder.shipping_address}, ` : ""}
                  {selectedOrder.customer_city}
                </div>
              </div>

              <div className="sh-card sh-card-pad" style={{ display: "grid", gap: "8px" }}>
                <strong>Order Items</strong>
                {(selectedOrder.items || []).map((it, idx) => (
                  <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", borderBottom: "1px solid #f0f0f0", paddingBottom: "6px" }}>
                    <span>
                      {it.quantity}&times; {it.title} {it.variantTitle ? `(${it.variantTitle})` : ""}
                    </span>
                    <strong>{formatMoney((it.price || 0) * (it.quantity || 1))}</strong>
                  </div>
                ))}
                <div style={{ display: "flex", justifyContent: "space-between", paddingTop: "6px" }}>
                  <span>Payment Method</span>
                  <strong>{selectedOrder.payment_method}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Total</span>
                  <strong>{formatMoney(selectedOrder.total)}</strong>
                </div>
              </div>

              <div className="sh-card sh-card-pad" style={{ display: "grid", gap: "12px" }}>
                <strong>Manage Status &amp; Tracking</strong>
                <div className="sh-grid-2">
                  <div className="sh-field">
                    <label>Payment Status</label>
                    <select
                      className="sh-select"
                      value={selectedOrder.payment_status}
                      onChange={(e) => patchOrder(selectedOrder.id, { payment_status: e.target.value as DbOrder["payment_status"] })}
                    >
                      <option value="PAID">PAID</option>
                      <option value="PENDING">PENDING</option>
                      <option value="REFUNDED">REFUNDED</option>
                      <option value="FAILED">FAILED</option>
                    </select>
                  </div>
                  <div className="sh-field">
                    <label>Fulfillment Status</label>
                    <select
                      className="sh-select"
                      value={selectedOrder.fulfillment_status}
                      onChange={(e) => patchOrder(selectedOrder.id, { fulfillment_status: e.target.value as DbOrder["fulfillment_status"] })}
                    >
                      <option value="UNFULFILLED">UNFULFILLED</option>
                      <option value="IN_TRANSIT">IN_TRANSIT</option>
                      <option value="FULFILLED">FULFILLED</option>
                      <option value="RETURNED">RETURNED</option>
                    </select>
                  </div>
                </div>

                <div className="sh-field">
                  <label>Courier Tracking Number (AWB)</label>
                  <input
                    className="sh-input"
                    defaultValue={selectedOrder.tracking_number || ""}
                    placeholder="e.g. DLVR123456789"
                    onBlur={(e) => patchOrder(selectedOrder.id, { tracking_number: e.target.value })}
                  />
                </div>

                <div className="sh-field">
                  <label>Order Status</label>
                  <select
                    className="sh-select"
                    value={selectedOrder.status}
                    onChange={(e) => patchOrder(selectedOrder.id, { status: e.target.value as DbOrder["status"] })}
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="DISPATCHED">DISPATCHED</option>
                    <option value="DELIVERED">DELIVERED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </div>

                {/* Shiprocket Fulfillment & Cashfree Refund Automation */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", paddingTop: "8px", borderTop: "1px solid #eee" }}>
                  {!selectedOrder.awb_code && selectedOrder.status !== "CANCELLED" && (
                    <button
                      type="button"
                      className="sh-btn sh-btn-primary"
                      onClick={async () => {
                        flash("Creating Shiprocket shipment & AWB...");
                        const res = await fetch("/api/shipping/create-shipment", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ orderId: selectedOrder.id }),
                        });
                        const d = await res.json();
                        if (res.ok && d.order) {
                          setSelectedOrder(d.order);
                          setOrders((prev) => prev.map((o) => (o.id === d.order.id ? d.order : o)));
                          flash(`Shipped via ${d.shipment?.courierName || "Shiprocket"} (AWB: ${d.shipment?.awbCode || "Created"})`);
                        } else {
                          flash(d.error || "Could not create Shiprocket shipment.");
                        }
                      }}
                    >
                      Ship via Shiprocket
                    </button>
                  )}

                  {selectedOrder.label_url && (
                    <a
                      href={selectedOrder.label_url}
                      target="_blank"
                      rel="noreferrer"
                      className="sh-btn"
                      style={{ textDecoration: "none" }}
                    >
                      Download Label PDF
                    </a>
                  )}

                  {selectedOrder.tracking_url && (
                    <a
                      href={selectedOrder.tracking_url}
                      target="_blank"
                      rel="noreferrer"
                      className="sh-btn"
                      style={{ textDecoration: "none" }}
                    >
                      Live Courier Track
                    </a>
                  )}

                  {selectedOrder.payment_method !== "COD" && selectedOrder.payment_status === "PAID" && (
                    <button
                      type="button"
                      className="sh-btn"
                      style={{ color: "#b91c1c", borderColor: "#fca5a5" }}
                      onClick={async () => {
                        if (!window.confirm(`Issue full Cashfree refund of ${formatMoney(selectedOrder.total)} for ${selectedOrder.order_number}?`)) {
                          return;
                        }
                        flash("Processing Cashfree refund...");
                        const res = await fetch("/api/payments/refund", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ orderId: selectedOrder.id }),
                        });
                        const d = await res.json();
                        if (res.ok && d.order) {
                          setSelectedOrder(d.order);
                          setOrders((prev) => prev.map((o) => (o.id === d.order.id ? d.order : o)));
                          flash(`Refund initiated for ${selectedOrder.order_number}`);
                        } else {
                          flash(d.error || "Refund failed.");
                        }
                      }}
                    >
                      Refund via Cashfree
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
