"use client";

import React from "react";
import Link from "next/link";
import { useStore } from "@/context/StoreContext";
import { formatMoney } from "@/lib/catalog";
import { siteConfig } from "@/lib/siteConfig";

export default function CartPage() {
  const { cart, cartSubtotal, updateQty, removeLine } = useStore();

  return (
    <div className="plain cart-page">
      <h1 className="plain-h">YOUR CART</h1>

      {cart.length === 0 ? (
        <div className="plain-center" style={{ marginTop: "32px" }}>
          <p className="plain-sub">Your cart is currently empty.</p>
          <Link className="btn btn-ink" href="/collections/all">
            Shop all products
          </Link>
        </div>
      ) : (
        <div style={{ marginTop: "32px" }}>
          <ul>
            {cart.map((line) => (
              <li className="cart-line" key={line.key}>
                <span className="cart-fig">
                  {line.image && <img src={line.image} alt="" />}
                </span>
                <div>
                  <Link href={`/products/${line.productHandle}`} style={{ fontWeight: 600, textTransform: "uppercase" }}>
                    {line.title}
                  </Link>
                  {line.variantTitle && (
                    <p className="plain-sub" style={{ textAlign: "left", marginTop: "4px" }}>
                      Size: {line.variantTitle}
                    </p>
                  )}
                  <div style={{ display: "flex", gap: "10px", alignItems: "center", marginTop: "10px" }}>
                    <button type="button" className="pdp-size-btn" onClick={() => updateQty(line.key, -1)}>
                      &#8722;
                    </button>
                    <span>{line.quantity}</span>
                    <button type="button" className="pdp-size-btn" onClick={() => updateQty(line.key, 1)}>
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() => removeLine(line.key)}
                      style={{ marginLeft: "12px", fontSize: "12px", textDecoration: "underline", color: "var(--grey)" }}
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <span style={{ fontWeight: 600 }}>{formatMoney(line.price * line.quantity)}</span>
              </li>
            ))}
          </ul>

          <div className="cart-totals">
            <p className="plain-sub">Shipping (Prepaid): Free</p>
            <p className="plain-sub">COD Fee (if chosen): +{formatMoney(siteConfig.codFee)}</p>
            <b>Total: {formatMoney(cartSubtotal)}</b>
            <Link
              href="/checkout"
              className="btn btn-ink"
              style={{ marginTop: "18px", display: "inline-block" }}
            >
              Proceed to Checkout
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
