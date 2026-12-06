"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { allProducts as staticProducts, type Product } from "@/lib/catalog";
import { trackEvent } from "@/lib/tracker";
import { ProductCard } from "@/components/ProductCard";

interface ApiProduct {
  id: number;
  handle: string;
  title: string;
  product_type?: string;
  price: number;
  compare_at_price?: number | null;
  available: boolean;
  image_url?: string;
  alt_image_url?: string;
  sizes?: string[];
  description?: string;
  collection_handle?: string;
  created_at?: string;
}

function mapApiToProduct(p: ApiProduct): Product {
  const sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes : ["S", "M", "L", "XL"];
  const images = [];
  if (p.image_url) images.push({ id: p.id * 10 + 1, src: p.image_url, alt: p.title });
  if (p.alt_image_url && p.alt_image_url !== p.image_url) {
    images.push({ id: p.id * 10 + 2, src: p.alt_image_url, alt: p.title });
  }
  return {
    id: p.id,
    title: p.title,
    handle: p.handle,
    body_html: p.description || "",
    published_at: p.created_at || "",
    created_at: p.created_at || "",
    vendor: "GenZ-è",
    product_type: p.product_type || "Streetwear",
    tags: p.collection_handle ? [p.collection_handle] : [],
    variants: sizes.map((sz, idx) => ({
      id: p.id * 100 + idx + 1,
      title: sz,
      option1: sz,
      option2: null,
      option3: null,
      sku: null,
      available: Boolean(p.available),
      price: String(p.price),
      compare_at_price: p.compare_at_price != null ? String(p.compare_at_price) : null,
    })),
    images,
    options: [{ name: "Size", position: 1, values: sizes }],
  };
}

function SearchInner() {
  const params = useSearchParams();
  const initialQ = params.get("q") ?? "";
  const [q, setQ] = useState(initialQ);
  const [catalog, setCatalog] = useState<Product[]>(staticProducts);

  useEffect(() => {
    fetch("/api/products")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.products) && d.products.length > 0) {
          setCatalog(d.products.map(mapApiToProduct));
        }
      })
      .catch(() => {});
  }, []);

  const results = useMemo(() => {
    const trimmed = q.trim().toLowerCase();
    if (!trimmed) return catalog.slice(0, 16);
    const terms = trimmed.split(/\s+/);
    return catalog.filter((p) => {
      const hay = `${p.title} ${p.handle} ${p.product_type} ${p.tags.join(" ")}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }, [q, catalog]);

  useEffect(() => {
    const trimmed = q.trim();
    if (trimmed.length < 2) return;
    const t = setTimeout(() => {
      trackEvent("search_performed", {
        properties: { query: trimmed, results_count: results.length },
      });
    }, 800);
    return () => clearTimeout(t);
  }, [q, results.length]);

  return (
    <div className="search-results">
      <div className="plain" style={{ paddingBottom: "24px" }}>
        <h1 className="plain-h">SEARCH</h1>
        <form
          className="plain-form"
          onSubmit={(e) => e.preventDefault()}
          style={{ marginTop: "20px" }}
        >
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search jackets, henleys, gauze shirts, toji pants..."
            aria-label="Search products"
          />
        </form>
        <p className="plain-sub">
          {q.trim()
            ? `${results.length} results for "${q}"`
            : `Showing latest items (${catalog.length} total in live catalog)`}
        </p>
      </div>

      {results.length > 0 && (
        <section className="fv-grid">
          {results.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </section>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="plain plain-center">Loading search...</div>}>
      <SearchInner />
    </Suspense>
  );
}
