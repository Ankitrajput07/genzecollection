"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { HeroStory, Product, ReelItem, ReviewItem } from "@/lib/catalog";
import { useStore } from "@/context/StoreContext";
import { ProductCard } from "./ProductCard";

export function SplitHero({ stories }: { stories: HeroStory[] }) {
  const trackRef = useRef<HTMLElement>(null);
  const plateRefs = useRef<(HTMLVideoElement | HTMLImageElement | null)[]>([]);
  const mTrackRef = useRef<HTMLDivElement>(null);
  const [mIdx, setMIdx] = useState(0);

  // Exact scroll-driven clip-path wipe from ydwc-main.js
  useEffect(() => {
    const track = trackRef.current;
    if (!track || stories.length < 2) return;
    const storyEls = track.querySelectorAll<HTMLElement>(".fstory");

    let raf = 0;
    const update = () => {
      raf = 0;
      const vh = window.innerHeight || 1;
      for (let k = 1; k < stories.length; k++) {
        const el = storyEls[k];
        const plate = plateRefs.current[k];
        if (!el || !plate) continue;
        const top = el.getBoundingClientRect().top;
        const prog = Math.max(0, Math.min(1, 1 - top / vh));
        plate.style.clipPath = `inset(0 0 ${((1 - prog) * 100).toFixed(2)}% 0)`;
        if (plate instanceof HTMLVideoElement) {
          if (prog > 0 && plate.paused) plate.play().catch(() => {});
          else if (prog === 0 && !plate.paused) plate.pause();
        }
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [stories.length]);

  const scrollMobile = (delta: number) => {
    const el = mTrackRef.current;
    if (!el) return;
    const next = Math.max(0, Math.min(stories.length - 1, mIdx + delta));
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    setMIdx(next);
  };

  return (
    <>
      {/* Desktop Sticky Split Hero */}
      <section className="fstack" data-mq="desktop" ref={trackRef}>
        <div className="fstack-text">
          {stories.map((s, idx) => (
            <div className="fstory" key={idx}>
              {s.eye && <span className="fstory-eye">{s.eye}</span>}
              <h1 className="fstory-h">{s.title}</h1>
              {s.sub && <p className="fstory-sub">{s.sub}</p>}
              <Link className="btn btn-ink" href={s.href}>
                {s.cta || "BUY NOW"}
              </Link>
            </div>
          ))}
        </div>

        <div className="fstack-media">
          {stories.map((s, idx) => {
            const cls = `fplate fplate-${idx + 1}`;
            if (s.media?.type === "video" && s.media.src) {
              return (
                <video
                  key={idx}
                  ref={(el) => {
                    plateRefs.current[idx] = el;
                  }}
                  className={cls}
                  src={s.media.src}
                  poster={s.media.poster}
                  muted
                  playsInline
                  loop
                  autoPlay={idx === 0}
                  preload={idx === 0 ? "auto" : "metadata"}
                />
              );
            }
            return (
              <img
                key={idx}
                ref={(el) => {
                  plateRefs.current[idx] = el;
                }}
                className={cls}
                src={s.media?.poster || s.media?.src || ""}
                alt={s.title}
              />
            );
          })}
        </div>
      </section>

      {/* Mobile Scroll-Snap Hero Slider */}
      <section className="mslider" data-mq="mobile">
        <div
          className="mslides"
          ref={mTrackRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            const w = el.clientWidth || 1;
            setMIdx(Math.max(0, Math.min(stories.length - 1, Math.round(el.scrollLeft / w))));
          }}
        >
          {stories.map((s, idx) => (
            <div className="mslide" key={idx}>
              {s.media?.type === "video" && s.media.src ? (
                <video
                  className="mslide-media"
                  src={s.media.src}
                  poster={s.media.poster}
                  muted
                  playsInline
                  loop
                  autoPlay={idx === 0}
                />
              ) : (
                <img
                  className="mslide-media"
                  src={s.media?.poster || s.media?.src || ""}
                  alt={s.title}
                />
              )}
              <div className="mslide-scrim" />
              <div className="mslide-text">
                {s.eye && <span className="mslide-eye">{s.eye}</span>}
                <h2 className="mslide-h">{s.title}</h2>
                {s.sub && <p className="mslide-sub">{s.sub}</p>}
                <Link className="btn btn-paper" href={s.href}>
                  {s.cta || "BUY NOW"}
                </Link>
              </div>
            </div>
          ))}
        </div>
        <div className="mpager">
          <span>{mIdx + 1}</span>
          <span className="mpager-sep">/</span>
          <span>{stories.length}</span>
          <div className="mpager-nav">
            <button
              type="button"
              className="mpager-btn"
              disabled={mIdx === 0}
              aria-label="Previous slide"
              onClick={() => scrollMobile(-1)}
            >
              &#8592;
            </button>
            <button
              type="button"
              className="mpager-btn"
              disabled={mIdx === stories.length - 1}
              aria-label="Next slide"
              onClick={() => scrollMobile(1)}
            >
              &#8594;
            </button>
          </div>
        </div>
      </section>
    </>
  );
}

export function ShopByCategory({
  categories,
}: {
  categories: { name: string; href: string; img: string }[];
}) {
  return (
    <section className="ysc">
      <h2 className="ysc-h">SHOP BY CATEGORY</h2>
      <div className="ysc-track">
        {categories.map((cat) => (
          <Link className="ysc-tile" key={cat.name + cat.href} href={cat.href}>
            <span className="ysc-fig">
              {cat.img && <img src={cat.img} alt={cat.name} loading="lazy" decoding="async" />}
            </span>
            <span className="ysc-label">{cat.name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function ProductGridSection({
  heading,
  sub,
  moreHref,
  products,
}: {
  heading: string;
  sub?: string;
  moreHref: string;
  products: Product[];
}) {
  return (
    <section className="fv-grid sec">
      <div className="fv-cell fv-head fv-head--m">
        <h2 className="fv-head-h">{heading}</h2>
        {sub && <p className="fv-head-sub">{sub}</p>}
      </div>

      {products.slice(0, 6).map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}

      <div className="fv-cell fv-more">
        <Link className="btn btn-line" href={moreHref}>
          <span className="fv-more-l">VIEW ALL PRODUCTS</span>
          <span className="fv-more-s">VIEW ALL</span>
        </Link>
      </div>
    </section>
  );
}

export function ShoppableReels({ reels }: { reels: ReelItem[] }) {
  const { openReel } = useStore();
  if (!reels.length) return null;

  return (
    <section className="fv-reels wrap sec">
      <h2 className="fv-reels-h">VIDEOS</h2>
      <div className="fv-reels-track">
        {reels.map((r, i) => (
          <div className="fv-reel" key={r.name + i} style={{ display: "flex", flexDirection: "column" }}>
            <button
              type="button"
              aria-label={`Play, ${r.name}`}
              onClick={() => openReel(reels, i)}
              style={{ all: "unset", cursor: "pointer", display: "block", width: "100%" }}
            >
              <span className="fv-reel-fig">
                {r.video ? (
                  <video
                    src={r.video}
                    poster={r.poster}
                    muted
                    playsInline
                    loop
                    autoPlay
                    preload="metadata"
                    aria-hidden="true"
                  />
                ) : (
                  r.poster && <img src={r.poster} alt={r.name} loading="lazy" />
                )}
                {r.off && <span className="fv-reel-off">{r.off}</span>}
              </span>
              <span className="fv-reel-cap">
                {r.thumb && (
                  <span className="fv-reel-thumb">
                    <img src={r.thumb} alt="" loading="lazy" />
                  </span>
                )}
                <span className="fv-reel-name">{r.name}</span>
                <span className="fv-reel-price">
                  <span>{r.price}</span>
                  {r.mrp && <span className="fv-mrp">{r.mrp}</span>}
                </span>
              </span>
            </button>
            {r.url && (
              <Link
                href={r.url}
                className="btn btn-ink"
                style={{
                  marginTop: "8px",
                  width: "100%",
                  textAlign: "center",
                  padding: "9px 10px",
                  fontSize: "11px",
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  display: "block",
                }}
              >
                View Product &rarr;
              </Link>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function CustomerReviews({ reviews }: { reviews: ReviewItem[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  if (!reviews.length) return null;

  const scrollByCard = (dir: number) => {
    const el = trackRef.current;
    if (!el) return;
    const w = el.firstElementChild?.getBoundingClientRect().width ?? 320;
    el.scrollBy({ left: dir * (w + 16), behavior: "smooth" });
  };

  return (
    <section className="ytm">
      <div className="ytm-head">
        <h2 className="ytm-h">LET CUSTOMERS SPEAK FOR US</h2>
        <div className="ytm-agg">
          <span className="ystars ystars-l" aria-label="4.9 out of 5 stars">
            <span className="ystars-row">
              <span className="ystars-fill" style={{ width: "98%" }} />
            </span>
            <span>4.9 / 5</span>
          </span>
        </div>
      </div>

      <div className="ytm-wrap">
        <button
          type="button"
          className="ytm-nav ytm-prev"
          aria-label="Previous review"
          onClick={() => scrollByCard(-1)}
        >
          &#8592;
        </button>

        <div className="ytm-track" ref={trackRef}>
          {reviews.map((rev, idx) => (
            <figure className="ytm-card" key={idx}>
              <figcaption className="ytm-cap">
                <span className="ystars" aria-label="5 stars">
                  <span className="ystars-row">
                    <span className="ystars-fill" style={{ width: "100%" }} />
                  </span>
                </span>
                <blockquote className="ytm-q">
                  &ldquo;{rev.quote || rev.raw}&rdquo;
                </blockquote>
                {rev.author && <span className="ytm-name">{rev.author}</span>}
                {rev.product && <span className="ytm-prod">{rev.product}</span>}
              </figcaption>
            </figure>
          ))}
        </div>

        <button
          type="button"
          className="ytm-nav ytm-next"
          aria-label="Next review"
          onClick={() => scrollByCard(1)}
        >
          &#8594;
        </button>
      </div>
    </section>
  );
}

export function MarqueeStrip({ images }: { images: string[] }) {
  if (!images.length) return null;
  return (
    <div className="fv-marquee" aria-label="YDWC Lookbook">
      {[0, 1].map((dup) => (
        <div className="fv-marquee-g" key={dup} aria-hidden={dup === 1}>
          {images.map((src, i) => (
            <Link href="/collections/all" key={`${dup}-${i}`}>
              <img src={src} alt="" loading="lazy" />
            </Link>
          ))}
        </div>
      ))}
    </div>
  );
}

export function StickyCollections({
  items,
}: {
  items: { title: string; href: string; img: string }[];
}) {
  if (!items.length) return null;
  return (
    <section className="fv-cats">
      <div className="fv-cats-head">
        <h2 className="fv-cats-h">Collections that You Can&apos;t Miss</h2>
      </div>
      <div>
        {items.map((item) => (
          <Link className="fv-cat" key={item.title} href={item.href}>
            {item.img && <img src={item.img} alt={item.title} loading="lazy" />}
            <span className="fv-cat-h">{item.title}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
