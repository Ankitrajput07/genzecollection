"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import type { Product } from "@/lib/catalog";
import { cleanTitle, formatMoney, getProductPrice } from "@/lib/catalog";
import { siteConfig } from "@/lib/siteConfig";
import { useStore } from "@/context/StoreContext";
import { trackEvent } from "@/lib/tracker";
import { ProductCard } from "./ProductCard";

export function ProductDetailView({
  product,
  related,
}: {
  product: Product;
  related: Product[];
}) {
  const { addToCart, setSizeGuideOpen } = useStore();
  const [imgIdx, setImgIdx] = useState(0);
  const firstAvailable = product.variants.find((v) => v.available) ?? product.variants[0];
  const [selectedVariantId, setSelectedVariantId] = useState<number>(firstAvailable?.id ?? 0);

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const { price, compareAt, onSale, discountPct } = getProductPrice(product);
  const displayPrice = selectedVariant ? parseFloat(selectedVariant.price) : price;
  const title = cleanTitle(product.title);
  const images = product.images;
  const currentImg = images[imgIdx]?.src ?? images[0]?.src ?? "";

  useEffect(() => {
    trackEvent("product_view", {
      productHandle: product.handle,
      properties: { title, price, product_type: product.product_type },
    });
  }, [product.handle, product.product_type, title, price]);

  const waHref = `https://wa.me/${siteConfig.contact.whatsapp}?text=${encodeURIComponent(
    `Hi, I have a question about ${title}.`
  )}`;

  return (
    <div>
      <section className="pdp">
        {/* Gallery */}
        <div className="pdp-gallery">
          <div className="pdp-main-img">
            {currentImg ? (
              <img src={currentImg} alt={title} />
            ) : (
              <div className="fv-placeholder" />
            )}
            {onSale && <span className="fv-badge">ON SALE</span>}
          </div>
          {images.length > 1 && (
            <div className="pdp-thumbs">
              {images.map((im, i) => (
                <button
                  key={im.id}
                  type="button"
                  className={`pdp-thumb${i === imgIdx ? " is-active" : ""}`}
                  aria-label={`View image ${i + 1}`}
                  onClick={() => setImgIdx(i)}
                >
                  <img src={im.src} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div className="pdp-info">
          <nav className="pdp-crumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span>/</span>
            <Link href="/collections/all">Shop</Link>
          </nav>

          <h1 className="pdp-title ptitle">{title}</h1>

          <div className="pdp-price-row">
            <span className="pdp-price">{formatMoney(displayPrice)}</span>
            {onSale && compareAt !== null && (
              <>
                <span className="pdp-mrp">{formatMoney(compareAt)}</span>
                <span className="pdp-save">Save {discountPct}%</span>
              </>
            )}
          </div>

          {product.variants.length > 0 && product.variants[0].title !== "Default Title" && (
            <div>
              <div className="pdp-sizes-head">
                <span>
                  Size: {selectedVariant?.title ?? ""}
                </span>
                <button
                  type="button"
                  className="pdp-sg-btn"
                  onClick={() => {
                    setSizeGuideOpen(true);
                    trackEvent("size_guide_opened", { productHandle: product.handle });
                  }}
                >
                  Size Guide
                </button>
              </div>
              <div className="pdp-sizes">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!v.available}
                    className={`pdp-size-btn${v.id === selectedVariant?.id ? " is-active" : ""}`}
                    onClick={() => {
                      setSelectedVariantId(v.id);
                      trackEvent("size_selected", {
                        productHandle: product.handle,
                        properties: { size: v.title },
                      });
                    }}
                  >
                    {v.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div id="atcRow" className="pdp-atc-row">
            <button
              type="button"
              className="btn btn-ink btn-block"
              disabled={!selectedVariant?.available}
              onClick={() => addToCart(product, selectedVariant, 1, true)}
            >
              {selectedVariant?.available ? "Add to Cart" : "Sold Out"}
            </button>
            <button
              type="button"
              className="btn btn-line btn-block"
              disabled={!selectedVariant?.available}
              onClick={() => addToCart(product, selectedVariant, 1, true)}
            >
              Buy It Now
            </button>
          </div>

          <div className="pdp-perks">
            <span>&#10003; Premium styles at affordable prices</span>
            <span>&#10003; Dispatched within 24 hours from Kim, Surat</span>
            <span>&#10003; Easy 7-day size exchange online or in-store</span>
          </div>

          {product.body_html && (
            <div
              className="pdp-desc"
              dangerouslySetInnerHTML={{ __html: product.body_html }}
            />
          )}

          <div>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              style={{ fontSize: "13px", textDecoration: "underline", textUnderlineOffset: "3px" }}
            >
              Need help with sizing or custom fit? Ask us on WhatsApp &rarr;
            </a>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="fv-grid sec">
          <div className="fv-cell fv-head fv-head--m">
            <h2 className="fv-head-h">YOU MAY ALSO LIKE</h2>
          </div>
          {related.slice(0, 6).map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
          <div className="fv-cell fv-more">
            <Link className="btn btn-line" href="/collections/all">
              VIEW ALL
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
