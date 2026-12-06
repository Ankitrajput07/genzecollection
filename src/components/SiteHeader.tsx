"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { siteConfig } from "@/lib/siteConfig";
import { useStore } from "@/context/StoreContext";

export function SiteHeader() {
  const { cartCount, setCartOpen, setNavOpen, setSearchOpen, cartOpen, navOpen, searchOpen } = useStore();
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY || 0;
      const overlayOpen = cartOpen || navOpen || searchOpen;
      setHidden(!overlayOpen && y > lastY.current && y > 120);
      lastY.current = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [cartOpen, navOpen, searchOpen]);

  return (
    <>
      <a className="skip-link" href="#main">
        SKIP TO CONTENT
      </a>

      <div className="ann">
        <Link className="ann-msg" href={siteConfig.announcementHref} style={{ color: "#FFFFFF", textDecoration: "underline", textUnderlineOffset: "3px" }}>
          {siteConfig.announcement}
        </Link>
      </div>

      <header id="siteHeader" className={`site-header${hidden ? " hdr-hidden" : ""}`}>
        <div className="hdr-in">
          <Link className="hdr-mark" href="/" aria-label={`${siteConfig.brandName} home`}>
            <img className="logo" src={siteConfig.logoSrc} alt={siteConfig.brandName} style={{ height: "42px", width: "auto" }} />
          </Link>

          <div className="hdr-util">
            <button
              type="button"
              aria-label="Search"
              onClick={() => setSearchOpen(true)}
            >
              <svg className="hdr-ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7.5" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </button>

            <button
              type="button"
              aria-label="Cart"
              onClick={() => setCartOpen(true)}
            >
              <svg className="hdr-ico" width="22" height="24" viewBox="0 0 22 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M4 7h14l1.2 14.5H2.8L4 7z" />
                <path d="M7.5 7V5a3.5 3.5 0 0 1 7 0v2" />
              </svg>
              <span className="hdr-count" data-cart-count>
                {cartCount}
              </span>
            </button>

            <button
              type="button"
              className="hdr-burger"
              aria-label="Open menu"
              aria-expanded={navOpen}
              onClick={() => setNavOpen(true)}
            >
              <span className="vh">Menu</span>
              <span />
              <span />
              <span />
            </button>
          </div>
        </div>
      </header>
    </>
  );
}
