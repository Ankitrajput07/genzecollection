"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { Product } from "@/lib/catalog";
import { cleanTitle, formatMoney, getProductPrice } from "@/lib/catalog";
import { useStore } from "@/context/StoreContext";

export function ProductCard({ product }: { product: Product }) {
  const { addToCart } = useStore();
  const [picking, setPicking] = useState(false);

  const primaryImg = product.images[0]?.src ?? "";
  const altImg = product.images[1]?.src ?? "";
  const { price, compareAt, onSale } = getProductPrice(product);
  const title = cleanTitle(product.title);
  const anyAvailable = product.variants.some((v) => v.available);

  const handleBagClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (product.variants.length <= 1) {
      addToCart(product, product.variants[0], 1, true);
    } else {
      setPicking((prev) => !prev);
    }
  };

  return (
    <div className="fv-cell fv-card">
      <Link
        className="fv-card-link"
        href={`/products/${product.handle}`}
        aria-label={title}
      />

      <div className="fv-fig">
        {primaryImg ? (
          <img src={primaryImg} alt={title} loading="lazy" decoding="async" />
        ) : (
          <div className="fv-placeholder" />
        )}
        {altImg && (
          <img
            className="fv-alt"
            src={altImg}
            alt=""
            loading="lazy"
            decoding="async"
          />
        )}

        {onSale && <span className="fv-badge">ON SALE</span>}
        {!anyAvailable && <span className="fv-badge fv-badge-out">SOLD OUT</span>}

        {picking && (
          <div
            className="fv-pick"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            <span className="fv-pick-h">Size</span>
            {product.variants.slice(0, 8).map((v) => (
              <button
                key={v.id}
                type="button"
                className="fv-pick-b"
                disabled={!v.available}
                onClick={() => {
                  addToCart(product, v, 1, true);
                  setPicking(false);
                }}
              >
                {v.title}
              </button>
            ))}
            <button
              type="button"
              className="fv-pick-x"
              aria-label="Close"
              onClick={() => setPicking(false)}
            >
              &times;
            </button>
          </div>
        )}
      </div>

      <div className="fv-cap">
        <div>
          <span className="fv-name">
            <span className="ul">{title}</span>
          </span>
          <div className="fv-price">
            <span>{formatMoney(price)}</span>
            {onSale && compareAt !== null && (
              <span className="fv-mrp">{formatMoney(compareAt)}</span>
            )}
          </div>
        </div>

        <button
          type="button"
          className="fv-bag"
          aria-label={`Add ${title} to cart`}
          onClick={handleBagClick}
        >
          <svg viewBox="0 0 22 26" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M4 8h14l1.2 15H2.8L4 8z" />
            <path d="M7.5 8V6a3.5 3.5 0 0 1 7 0v2" />
          </svg>
        </button>
      </div>
    </div>
  );
}
