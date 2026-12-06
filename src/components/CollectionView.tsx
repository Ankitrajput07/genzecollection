"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import type { Collection, Product } from "@/lib/catalog";
import { getProductPrice } from "@/lib/catalog";
import { ProductCard } from "./ProductCard";

const QUICK_TABS = [
  { label: "All", handle: "all" },
  { label: "Racing Jackets", handle: "racing-jacket-1" },
  { label: "CNY Jackets", handle: "cny-jacket" },
  { label: "Tees", handle: "t-shirts" },
  { label: "Waffle", handle: "waffle" },
  { label: "Shirts", handle: "shirt" },
  { label: "Hoodies", handle: "hoodies" },
  { label: "Trackpants", handle: "sweatshirt" },
  { label: "Combo Offer", handle: "combo-offer" },
];

export function CollectionView({
  collection,
  products,
}: {
  collection: Collection;
  products: Product[];
}) {
  const [sort, setSort] = useState<"featured" | "price-asc" | "price-desc" | "newest">("featured");
  const [sizeFilter, setSizeFilter] = useState<string>("ALL");

  const availableSizes = useMemo(() => {
    const s = new Set<string>();
    for (const p of products) {
      for (const v of p.variants) {
        if (v.available && v.title && v.title !== "Default Title" && v.title.length <= 5) {
          s.add(v.title.toUpperCase());
        }
      }
    }
    const order = ["XS", "S", "M", "L", "XL", "XXL", "3XL"];
    return [...s].sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      return a.localeCompare(b);
    });
  }, [products]);

  const filtered = useMemo(() => {
    let list = products;
    if (sizeFilter !== "ALL") {
      list = list.filter((p) =>
        p.variants.some((v) => v.available && v.title.toUpperCase() === sizeFilter)
      );
    }
    const copy = [...list];
    if (sort === "price-asc") {
      copy.sort((a, b) => getProductPrice(a).price - getProductPrice(b).price);
    } else if (sort === "price-desc") {
      copy.sort((a, b) => getProductPrice(b).price - getProductPrice(a).price);
    } else if (sort === "newest") {
      copy.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }
    return copy;
  }, [products, sort, sizeFilter]);

  return (
    <div>
      <div className="col-tabs">
        {QUICK_TABS.map((tab) => (
          <Link
            key={tab.handle}
            href={`/collections/${tab.handle}`}
            className={`col-tab${collection.handle === tab.handle ? " is-active" : ""}`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <div className="col-head">
        <div>
          <h1 className="col-title">{collection.title}</h1>
          <p className="col-meta">{filtered.length} products</p>
        </div>

        <div className="col-controls">
          {availableSizes.length > 0 && (
            <select
              className="col-select"
              aria-label="Filter by size"
              value={sizeFilter}
              onChange={(e) => setSizeFilter(e.target.value)}
            >
              <option value="ALL">Size: All</option>
              {availableSizes.map((sz) => (
                <option key={sz} value={sz}>
                  Size: {sz}
                </option>
              ))}
            </select>
          )}

          <select
            className="col-select"
            aria-label="Sort products"
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
          >
            <option value="featured">Sort: Featured</option>
            <option value="newest">Sort: Newest</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="plain plain-center">
          <p>No products match this filter.</p>
          <button
            type="button"
            className="btn btn-ink"
            onClick={() => setSizeFilter("ALL")}
          >
            Reset filter
          </button>
        </div>
      ) : (
        <section className="fv-grid">
          {filtered.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </section>
      )}
    </div>
  );
}
