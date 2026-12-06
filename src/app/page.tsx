import React from "react";
import { allProducts as staticProducts, homeContent, type HeroStory, type ReelItem } from "@/lib/catalog";
import { fetchLiveProducts, fetchLiveProductsByHandles } from "@/lib/liveCatalog";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  CustomerReviews,
  MarqueeStrip,
  ProductGridSection,
  ShopByCategory,
  ShoppableReels,
  SplitHero,
  StickyCollections,
} from "@/components/HomeSections";

export const revalidate = 60;

export default async function HomePage() {
  const [liveProducts, { data: settingsRow }] = await Promise.all([
    fetchLiveProducts(),
    supabaseAdmin
      .from("ydwc_settings")
      .select("hero_stories, shoppable_reels")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  const heroStories: HeroStory[] =
    Array.isArray(settingsRow?.hero_stories) && settingsRow.hero_stories.length > 0
      ? (settingsRow.hero_stories as HeroStory[])
      : homeContent.stories;

  const shoppableReels: ReelItem[] =
    Array.isArray(settingsRow?.shoppable_reels)
      ? (settingsRow.shoppable_reels as ReelItem[])
      : homeContent.reels;

  const staticHandleSet = new Set(staticProducts.map((p) => p.handle));
  // Any product created in Admin (not in original static JSON) appears first in NEW ARRIVAL
  const customAdminProducts = liveProducts.filter((p) => !staticHandleSet.has(p.handle));

  const grids = await Promise.all(
    homeContent.grids.map(async (g, idx) => {
      const matched = await fetchLiveProductsByHandles(g.handles, liveProducts);
      let products = matched.length > 0 ? matched : liveProducts.slice(0, 6);
      if (idx === 0 && customAdminProducts.length > 0) {
        const existingHandles = new Set(customAdminProducts.map((p) => p.handle));
        products = [...customAdminProducts, ...products.filter((p) => !existingHandles.has(p.handle))];
      }
      return {
        ...g,
        products,
      };
    })
  );

  const [newArrival, bestSellers, waffleGrid, shirtsGrid] = grids;

  return (
    <>
      <SplitHero stories={heroStories} />

      <ShopByCategory categories={homeContent.categories} />

      {newArrival && (
        <ProductGridSection
          heading={newArrival.heading || "NEW ARRIVAL"}
          sub={newArrival.sub}
          moreHref={newArrival.moreHref}
          products={newArrival.products}
        />
      )}

      {bestSellers && (
        <ProductGridSection
          heading={bestSellers.heading || "BEST SELLERS"}
          sub={bestSellers.sub}
          moreHref={bestSellers.moreHref}
          products={bestSellers.products}
        />
      )}

      <ShoppableReels reels={shoppableReels} />

      {waffleGrid && (
        <ProductGridSection
          heading={waffleGrid.heading || "WAFFLE COLLECTION"}
          sub={waffleGrid.sub}
          moreHref={waffleGrid.moreHref}
          products={waffleGrid.products}
        />
      )}

      <CustomerReviews reviews={homeContent.reviews} />

      {shirtsGrid && (
        <ProductGridSection
          heading={shirtsGrid.heading || "SHIRTS"}
          sub={shirtsGrid.sub}
          moreHref={shirtsGrid.moreHref}
          products={shirtsGrid.products}
        />
      )}

      <MarqueeStrip images={homeContent.marqueeImgs} />

      <StickyCollections items={homeContent.stickyCats} />

      {/* GenZ-è Visiting Card Store Highlight */}
      <section
        style={{
          borderTop: "1px solid var(--grid-line)",
          padding: "56px var(--gutter)",
          background: "var(--sand)",
        }}
      >
        <div
          style={{
            maxWidth: "1200px",
            margin: "0 auto",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: "28px",
            alignItems: "center",
          }}
        >
          <div>
            <p style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--grey)" }}>
              CLOTHES FOR THE NEXT GENERATION &middot; SAME SOUL, NEW TRENDS
            </p>
            <h2 style={{ fontFamily: "var(--display)", fontSize: "28px", fontWeight: 600, textTransform: "uppercase", marginTop: "8px" }}>
              PREMIUM STYLES &middot; AFFORDABLE PRICES
            </h2>
            <p style={{ marginTop: "10px", fontSize: "14px", color: "#444" }}>
              Trendy Streetwear &middot; Baggy Jeans &middot; Casual Shirts &middot; Old Money Looks &amp; More — Wear Your Story.
            </p>
          </div>
          <div style={{ fontSize: "14px", lineHeight: 1.7 }}>
            <strong style={{ display: "block", textTransform: "uppercase", fontSize: "12px", letterSpacing: "0.08em", marginBottom: "6px" }}>
              Visit Our Shop
            </strong>
            <p>Shop No. 3, First Floor, Bajali Complex, Near IDFC Bank, Kim, Surat.</p>
            <p style={{ marginTop: "6px", color: "var(--grey)" }}>
              Javed Shaikh: <a href="tel:+917041489150" style={{ textDecoration: "underline" }}>+91 70414 89150</a>
              {" · "}
              Sameer Pathan: <a href="tel:+919978656723" style={{ textDecoration: "underline" }}>+91 99786 56723</a>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
