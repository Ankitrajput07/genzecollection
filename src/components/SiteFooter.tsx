import React from "react";
import Link from "next/link";
import { siteConfig } from "@/lib/siteConfig";

export function SiteFooter() {
  const waHref = `https://wa.me/${siteConfig.contact.whatsapp}`;

  return (
    <footer className="site-footer">
      <div className="wrap foot-in">
        <div className="foot-cols">
          <div className="foot-col">
            <h3 className="foot-h">Collections</h3>
            <nav aria-label="Quick Links">
              <ul className="foot-links">
                {siteConfig.footer.quickLinks.map((item) => (
                  <li key={item.label}>
                    <Link href={item.href}>{item.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <div className="foot-col">
            <h3 className="foot-h">Help &amp; Policies</h3>
            <nav aria-label="Help & Policies">
              <ul className="foot-links">
                <li>
                  <Link href="/track">Track Your Order</Link>
                </li>
                {siteConfig.footer.policies.map((item) => (
                  <li key={item.label}>
                    <Link href={item.href}>{item.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <div className="foot-col">
            <h3 className="foot-h">Visit &amp; Contact Us</h3>
            <nav aria-label="Contact Us">
              <ul className="foot-links">
                {siteConfig.contact.owners.map((owner) => (
                  <li key={owner.raw}>
                    <a href={`tel:${owner.phone.replace(/\s+/g, "")}`}>
                      {owner.name}: {owner.phone}
                    </a>
                  </li>
                ))}
                <li>
                  <a href={waHref} target="_blank" rel="noopener noreferrer">
                    WhatsApp Order &amp; Inquiry
                  </a>
                </li>
                <li style={{ color: "var(--ink-body)", fontSize: "13px", marginTop: "8px", lineHeight: 1.5 }}>
                  {siteConfig.contact.address}
                </li>
              </ul>
            </nav>
          </div>
        </div>

        <div className="foot-bottom">
          <p className="foot-copy">
            &copy; {new Date().getFullYear()} {siteConfig.brandName} — Clothes for the Next Generation &middot; {siteConfig.tagline} &middot; {siteConfig.motto}
          </p>
          <div className="foot-soc" style={{ display: "flex", gap: "18px" }}>
            <a href={siteConfig.socials.instagram} target="_blank" rel="noopener noreferrer">
              Instagram
            </a>
            <a href={waHref} target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
            <Link href="/admin" style={{ opacity: 0.7 }}>
              Admin
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
