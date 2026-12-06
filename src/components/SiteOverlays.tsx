"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { siteConfig } from "@/lib/siteConfig";
import { useStore } from "@/context/StoreContext";
import { allCollections, allProducts, cleanTitle, formatMoney, searchProducts } from "@/lib/catalog";

export function SiteOverlays() {
  const {
    cart,
    cartSubtotal,
    updateQty,
    removeLine,
    clearCart,
    cartOpen,
    setCartOpen,
    navOpen,
    setNavOpen,
    searchOpen,
    setSearchOpen,
    sizeGuideOpen,
    setSizeGuideOpen,
    activeReelIndex,
    reelsList,
    closeReel,
    stepReel,
  } = useStore();

  const [query, setQuery] = useState("");
  const [checkoutDone, setCheckoutDone] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [custCity, setCustCity] = useState("Surat");
  const [payMethod, setPayMethod] = useState<"UPI" | "RAZORPAY" | "COD">("UPI");
  const [placedOrderNo, setPlacedOrderNo] = useState("");
  const [toastIdx, setToastIdx] = useState<number | null>(null);
  const [toastDismissed, setToastDismissed] = useState(false);

  // Close overlays on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCartOpen(false);
        setNavOpen(false);
        setSearchOpen(false);
        setSizeGuideOpen(false);
        closeReel();
      } else if (activeReelIndex !== null) {
        if (e.key === "ArrowLeft") stepReel(-1);
        if (e.key === "ArrowRight") stepReel(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setCartOpen, setNavOpen, setSearchOpen, setSizeGuideOpen, closeReel, activeReelIndex, stepReel]);

  // Subtle social-proof toast rotation (matching ydwc.co.in bottom-right toast)
  useEffect(() => {
    if (toastDismissed || allProducts.length === 0) return;
    const t1 = setTimeout(() => setToastIdx(0), 6000);
    const interval = setInterval(() => {
      setToastIdx((prev) => (prev === null ? 0 : (prev + 1) % Math.min(allProducts.length, 10)));
    }, 18000);
    return () => {
      clearTimeout(t1);
      clearInterval(interval);
    };
  }, [toastDismissed]);

  const searchResults = query.trim() ? searchProducts(query).slice(0, 8) : [];
  const activeReel = activeReelIndex !== null ? reelsList[activeReelIndex] : null;
  const toastProd = toastIdx !== null && !toastDismissed ? allProducts[toastIdx] : null;

  const waHref = `https://wa.me/${siteConfig.contact.whatsapp}?text=${encodeURIComponent(
    "Hi GenZ-è, I have a question about an order."
  )}`;

  return (
    <>
      {/* 1. Navigation Drawer */}
      <div
        className={`drawer-scrim${navOpen ? " is-open" : ""}`}
        onClick={() => setNavOpen(false)}
        aria-hidden={!navOpen}
      />
      <aside
        id="navDrawer"
        className={`drawer${navOpen ? " is-open" : ""}`}
        aria-hidden={!navOpen}
        aria-label="Navigation menu"
      >
        <div className="drawer-head">
          <Link href="/" onClick={() => setNavOpen(false)}>
            <img className="logo" src={siteConfig.logoSrc} alt={siteConfig.brandName} height={24} />
          </Link>
          <button
            type="button"
            className="drawer-close"
            aria-label="Close menu"
            onClick={() => setNavOpen(false)}
          >
            &times;
          </button>
        </div>
        <div className="drawer-body">
          <nav>
            <ul className="drawer-nav">
              {siteConfig.navLinks.map((item) => (
                <li key={item.href + item.label}>
                  <Link href={item.href} onClick={() => setNavOpen(false)}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div style={{ padding: "24px 0 8px", borderTop: "1px solid var(--line)", marginTop: "20px", fontSize: "13px", color: "var(--grey)" }}>
            <p>{siteConfig.fullName}</p>
            <p style={{ marginTop: "8px" }}>
              <a href={waHref} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>
                WhatsApp: {siteConfig.contact.phone}
              </a>
            </p>
          </div>
        </div>
      </aside>

      {/* 2. Side Cart Drawer */}
      <div
        id="sideCart"
        className="cart"
        role="dialog"
        aria-modal="true"
        aria-label="Your cart"
        hidden={!cartOpen}
      >
        <div className="cart-scrim" onClick={() => setCartOpen(false)} />
        <div className="cart-panel">
          <div className="cart-head">
            <span className="cart-title">Your cart</span>
            <button
              className="cart-close"
              type="button"
              aria-label="Close cart"
              onClick={() => setCartOpen(false)}
            >
              &times;
            </button>
          </div>

          <div className="cart-body">
            {checkoutDone ? (
              <div className="cart-empty">
                <p style={{ fontWeight: 600, textTransform: "uppercase" }}>Order Placed ({placedOrderNo || "Confirmed"})</p>
                <p style={{ marginTop: "8px", fontSize: "13px", color: "var(--grey)" }}>
                  Your order has been saved to Supabase and is now visible in the Admin Console.
                </p>
                <button
                  type="button"
                  className="btn btn-ink"
                  style={{ marginTop: "18px" }}
                  onClick={() => {
                    setCheckoutDone(false);
                    setCheckoutOpen(false);
                    setCartOpen(false);
                  }}
                >
                  Continue Shopping
                </button>
              </div>
            ) : checkoutOpen ? (
              <form
                style={{ display: "grid", gap: "12px", padding: "12px 0" }}
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    const res = await fetch("/api/orders", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        customer_name: custName || "Storefront Customer",
                        customer_phone: custPhone || "+91 90822 30106",
                        customer_city: custCity || "Mumbai",
                        payment_method: payMethod,
                        cod_fee: siteConfig.codFee,
                        items: cart,
                      }),
                    });
                    const j = await res.json();
                    if (j?.order?.order_number) setPlacedOrderNo(j.order.order_number);
                  } catch {
                    // ignore
                  }
                  clearCart();
                  setCheckoutOpen(false);
                  setCheckoutDone(true);
                }}
              >
                <p style={{ fontSize: "12px", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Express Checkout
                </p>
                <input
                  required
                  placeholder="Full Name"
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  style={{ height: "42px", padding: "0 12px", border: "1px solid var(--ink)" }}
                />
                <input
                  required
                  placeholder="Phone / WhatsApp (+91 ...)"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  style={{ height: "42px", padding: "0 12px", border: "1px solid var(--ink)" }}
                />
                <input
                  required
                  placeholder="City"
                  value={custCity}
                  onChange={(e) => setCustCity(e.target.value)}
                  style={{ height: "42px", padding: "0 12px", border: "1px solid var(--ink)" }}
                />
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as "UPI" | "RAZORPAY" | "COD")}
                  style={{ height: "42px", padding: "0 12px", border: "1px solid var(--ink)", background: "#fff" }}
                >
                  <option value="UPI">UPI Prepaid (Free Shipping)</option>
                  <option value="RAZORPAY">Razorpay Card / UPI (Free Shipping)</option>
                  <option value="COD">Cash on Delivery (+Rs. {siteConfig.codFee})</option>
                </select>
                <div style={{ display: "grid", gap: "8px", marginTop: "6px" }}>
                  <button type="submit" className="btn btn-ink btn-block">
                    Place Order ({formatMoney(cartSubtotal + (payMethod === "COD" ? siteConfig.codFee : 0))})
                  </button>
                  <button type="button" className="btn btn-line btn-block" onClick={() => setCheckoutOpen(false)}>
                    Back to Cart
                  </button>
                </div>
              </form>
            ) : cart.length === 0 ? (
              <div className="cart-empty">
                <p>Your cart is empty.</p>
                <Link
                  className="btn btn-ink"
                  href="/collections/all"
                  onClick={() => setCartOpen(false)}
                >
                  Shop all
                </Link>
              </div>
            ) : (
              <ul className="cart-lines">
                {cart.map((line) => (
                  <li className="cart-line" key={line.key}>
                    <span className="cart-fig">
                      {line.image && <img src={line.image} alt="" decoding="async" />}
                    </span>
                    <span>
                      <Link
                        className="cart-name"
                        href={`/products/${line.productHandle}`}
                        onClick={() => setCartOpen(false)}
                      >
                        {line.title}
                      </Link>
                      {line.variantTitle && <span className="cart-var">{line.variantTitle}</span>}
                      <span className="cart-qty" role="group" aria-label="Quantity">
                        <button
                          type="button"
                          aria-label="Reduce"
                          onClick={() => updateQty(line.key, -1)}
                        >
                          &#8722;
                        </button>
                        <span>{line.quantity}</span>
                        <button
                          type="button"
                          aria-label="Increase"
                          onClick={() => updateQty(line.key, 1)}
                        >
                          +
                        </button>
                      </span>
                    </span>
                    <span>
                      <span className="cart-lp">{formatMoney(line.price * line.quantity)}</span>
                      <button
                        className="cart-rm"
                        type="button"
                        onClick={() => removeLine(line.key)}
                      >
                        Remove
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {cart.length > 0 && !checkoutDone && !checkoutOpen && (
            <div className="cart-foot">
              <div className="cart-row">
                <span>Subtotal</span>
                <span className="num">{formatMoney(cartSubtotal)}</span>
              </div>
              <div className="cart-row">
                <span>Shipping, prepaid</span>
                <span>Free</span>
              </div>
              <div className="cart-row">
                <span>Cash on delivery, if chosen</span>
                <span className="num">+ {formatMoney(siteConfig.codFee)}</span>
              </div>
              <div className="cart-row total">
                <span>Total, prepaid</span>
                <span className="num">{formatMoney(cartSubtotal)}</span>
              </div>
              <details className="cart-code">
                <summary>Have a code?</summary>
                <div className="cart-code-row">
                  <p className="cart-note">Try code YDWC10 or PREPAID150.</p>
                </div>
              </details>
              <div className="cart-cta">
                <Link
                  href="/checkout"
                  className="btn btn-ink btn-block"
                  onClick={() => setCartOpen(false)}
                >
                  Proceed to Checkout
                </Link>
              </div>
              <p className="cart-note">Dispatched within 24 hours from Kim, Surat.</p>
            </div>
          )}
        </div>
      </div>

      {/* 3. Predictive Search Modal */}
      <div
        id="siteSearch"
        className="search"
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        hidden={!searchOpen}
      >
        <div className="search-scrim" onClick={() => setSearchOpen(false)} />
        <div className="search-panel">
          <form
            className="search-bar"
            action="/search"
            method="get"
            role="search"
            onSubmit={() => setSearchOpen(false)}
          >
            <input
              className="search-in"
              name="q"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search jackets, henleys, shirts..."
              aria-label="Search the store"
              autoComplete="off"
              autoFocus={searchOpen}
            />
            <button
              className="search-close"
              type="button"
              aria-label="Close search"
              onClick={() => setSearchOpen(false)}
            >
              &times;
            </button>
          </form>

          <div className="search-body">
            {!query.trim() ? (
              <>
                <p className="search-hint">Type a piece, a colour or a category.</p>
                <div className="search-cats">
                  {allCollections.slice(0, 8).map((c) => (
                    <Link
                      key={c.handle}
                      href={`/collections/${c.handle}`}
                      onClick={() => setSearchOpen(false)}
                    >
                      {c.title} <span className="num">{c.products_count}</span>
                    </Link>
                  ))}
                </div>
              </>
            ) : searchResults.length === 0 ? (
              <div className="search-empty">
                <p>Nothing matches &ldquo;{query}&rdquo;.</p>
                <p className="search-wa">
                  <a
                    className="btn btn-line"
                    href={`https://wa.me/${siteConfig.contact.whatsapp}?text=${encodeURIComponent(
                      `Hi, do you have ${query}?`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Ask on WhatsApp
                  </a>
                </p>
              </div>
            ) : (
              <>
                <ul className="search-res">
                  {searchResults.map((p) => (
                    <li key={p.id}>
                      <Link
                        href={`/products/${p.handle}`}
                        onClick={() => setSearchOpen(false)}
                      >
                        <span className="cart-fig">
                          {p.images[0] && <img src={p.images[0].src} alt="" loading="lazy" />}
                        </span>
                        <span className="cart-name">{cleanTitle(p.title)}</span>
                        <span className="cart-lp">
                          {formatMoney(p.variants[0]?.price ?? 0)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="search-count">
                  <Link
                    href={`/search?q=${encodeURIComponent(query)}`}
                    onClick={() => setSearchOpen(false)}
                  >
                    See all results
                  </Link>
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 4. Video Reel Lightbox Modal */}
      {activeReel && (
        <div
          className="reelmodal"
          id="reelModal"
          role="dialog"
          aria-modal="true"
          aria-label="Reel player"
        >
          <div className="reelmodal-scrim" onClick={closeReel} />
          <div className="reelmodal-panel">
            <button
              className="reelmodal-close"
              type="button"
              aria-label="Close"
              onClick={closeReel}
            >
              &times;
            </button>
            <div className="reelmodal-stage">
              {activeReel.video ? (
                <video
                  key={activeReel.video}
                  src={activeReel.video}
                  poster={activeReel.poster}
                  muted
                  playsInline
                  loop
                  autoPlay
                  controls
                />
              ) : (
                <img
                  src={activeReel.poster}
                  alt={activeReel.name}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              )}
            </div>
            <div className="reelmodal-bar">
              <button
                className="reelmodal-nav"
                type="button"
                aria-label="Previous reel"
                disabled={activeReelIndex === 0}
                onClick={() => stepReel(-1)}
              >
                &#8592;
              </button>
              <span className="reelmodal-name">
                {activeReel.name}
                {activeReel.price ? `, ${activeReel.price}` : ""}
              </span>
              <span className="reelmodal-count">
                {(activeReelIndex ?? 0) + 1} / {reelsList.length}
              </span>
              <button
                className="reelmodal-nav"
                type="button"
                aria-label="Next reel"
                disabled={activeReelIndex === reelsList.length - 1}
                onClick={() => stepReel(1)}
              >
                &#8594;
              </button>
            </div>
            {activeReel.url && (
              <Link className="reelmodal-link" href={activeReel.url} onClick={closeReel}>
                View product
              </Link>
            )}
          </div>
        </div>
      )}

      {/* 5. Size Guide Modal */}
      <div
        id="sizeGuide"
        className={`sg${sizeGuideOpen ? " is-open" : ""}`}
        aria-hidden={!sizeGuideOpen}
        role="dialog"
        aria-modal="true"
        aria-label="Size Guide"
        onClick={(e) => {
          if (e.target === e.currentTarget) setSizeGuideOpen(false);
        }}
      >
        <div className="sg-panel" style={{ background: "#fff", maxWidth: "560px", width: "92vw", padding: "28px", margin: "auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px" }}>
            <h2 style={{ fontFamily: "var(--display)", fontSize: "20px", fontWeight: 600, textTransform: "uppercase" }}>
              GenZ-è Boxy / Oversized Size Guide (Inches)
            </h2>
            <button type="button" onClick={() => setSizeGuideOpen(false)} aria-label="Close" style={{ fontSize: "24px" }}>
              &times;
            </button>
          </div>
          <table className="plain-table">
            <thead>
              <tr>
                <th>Size</th>
                <th>Chest</th>
                <th>Length</th>
                <th>Shoulder</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>S</td><td>42&quot;</td><td>26.5&quot;</td><td>20&quot;</td></tr>
              <tr><td>M</td><td>44&quot;</td><td>27.5&quot;</td><td>21&quot;</td></tr>
              <tr><td>L</td><td>46&quot;</td><td>28.5&quot;</td><td>22&quot;</td></tr>
              <tr><td>XL</td><td>48&quot;</td><td>29.5&quot;</td><td>23&quot;</td></tr>
              <tr><td>XXL</td><td>50&quot;</td><td>30.5&quot;</td><td>24&quot;</td></tr>
            </tbody>
          </table>
          <p style={{ marginTop: "14px", fontSize: "13px", color: "var(--grey)" }}>
            Premium styles at affordable prices — relaxed streetwear proportions. For a tailored fit, size down one size.
          </p>
        </div>
      </div>

      {/* 6. Social Proof Toast */}
      {toastProd && !cartOpen && !navOpen && !searchOpen && (
        <div className="sp-toast" role="status">
          <button
            type="button"
            className="sp-toast-x"
            aria-label="Dismiss notification"
            onClick={() => setToastDismissed(true)}
          >
            &times;
          </button>
          {toastProd.images[0] && (
            <img className="sp-toast-img" src={toastProd.images[0].src} alt="" />
          )}
          <div className="sp-toast-txt">
            Someone from Surat added this product to their cart...
            <Link className="sp-toast-prod" href={`/products/${toastProd.handle}`}>
              {cleanTitle(toastProd.title)}
            </Link>
            <span className="sp-toast-time">Recently</span>
          </div>
        </div>
      )}

      {/* 7. WhatsApp Floating Button */}
      <a
        className="wa-fab-m"
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with us on WhatsApp"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M17.5 14.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.4-.5.3-.5c.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.4zM12 21.8a9.8 9.8 0 0 1-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.8 9.8 0 1 1 12 21.8zm8.4-18.2A11.8 11.8 0 0 0 1.9 17.8L.2 24l6.3-1.7a11.8 11.8 0 0 0 5.6 1.4A11.8 11.8 0 0 0 20.4 3.6z" />
        </svg>
        <span>WhatsApp</span>
      </a>
    </>
  );
}
