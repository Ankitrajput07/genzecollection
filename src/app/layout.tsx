import type { Metadata } from "next";
import "./globals.css";
import { siteConfig } from "@/lib/siteConfig";
import { StoreProvider } from "@/context/StoreContext";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteOverlays } from "@/components/SiteOverlays";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";

export const metadata: Metadata = {
  title: siteConfig.fullName,
  description:
    "Genz-è — Clothes for the Next Generation. Same Soul, New Trends. Boxy racing jackets, CNY jackets, waffle henleys, gauze shirts, and barrel-fit pants.",
  icons: {
    icon: siteConfig.faviconSrc,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="page-index">
        <StoreProvider>
          <AnalyticsTracker />
          <SiteHeader />
          <main id="main">{children}</main>
          <SiteFooter />
          <SiteOverlays />
        </StoreProvider>
      </body>
    </html>
  );
}
