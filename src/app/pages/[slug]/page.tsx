import React from "react";
import { siteConfig } from "@/lib/siteConfig";

const PAGES: Record<string, { title: string; sections: { h: string; p: string }[] }> = {
  "contact-us": {
    title: "Contact & Visit GenZ-è",
    sections: [
      {
        h: "Our Clothing Store (Kim, Surat)",
        p: `${siteConfig.brandName} — Clothes for the Next Generation (${siteConfig.tagline} · ${siteConfig.motto}). Visit us at: ${siteConfig.contact.address}`,
      },
      {
        h: "Direct Phone & WhatsApp",
        p: `Javed Shaikh: +91 70414 89150 | Sameer Pathan: +91 99786 56723. Call or WhatsApp us for latest collections, exclusive deals, bulk inquiries, or sizing help.`,
      },
      {
        h: "What We Specialize In",
        p: "Trendy Streetwear, Baggy Jeans, Casual Shirts, and Old Money Looks — Premium Styles at Affordable Prices.",
      },
    ],
  },
  "shipping-policy": {
    title: "Shipping Policy",
    sections: [
      {
        h: "Fast Dispatch from Kim, Surat",
        p: "All prepaid orders are dispatched within 24 hours from our Surat store with free pan-India shipping.",
      },
      {
        h: "Delivery Timelines",
        p: "Gujarat & Metro cities typically deliver within 2–4 business days; other pin codes within 4–7 business days.",
      },
    ],
  },
  "return-and-exchange-policy": {
    title: "Return & Exchange Policy",
    sections: [
      {
        h: "7-Day Easy Size Exchange",
        p: "Unworn items with original tags intact can be exchanged for a different size within 7 days of delivery or directly at our Kim, Surat store.",
      },
      {
        h: "How to Initiate",
        p: `Message us on WhatsApp (${siteConfig.contact.phone}) with your order ID and requested size.`,
      },
    ],
  },
  "privacy-policy": {
    title: "Privacy Policy",
    sections: [
      {
        h: "Data Protection",
        p: "We collect only the details necessary to process and deliver your orders and never sell your personal information.",
      },
    ],
  },
  "terms-of-service": {
    title: "Terms of Service",
    sections: [
      {
        h: "Storefront Terms",
        p: `By browsing or placing an order with ${siteConfig.brandName}, you agree to our shipping, exchange, and pricing policies.`,
      },
    ],
  },
};

export default async function StaticInfoPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = PAGES[slug] ?? {
    title: slug.replace(/-/g, " "),
    sections: [
      {
        h: siteConfig.brandName,
        p: `${siteConfig.fullName}. Visit us at ${siteConfig.contact.address} or call ${siteConfig.contact.phone}.`,
      },
    ],
  };

  return (
    <article className="static-page">
      <h1>{page.title}</h1>
      {page.sections.map((s) => (
        <section key={s.h}>
          <h2>{s.h}</h2>
          <p>{s.p}</p>
        </section>
      ))}
    </article>
  );
}
