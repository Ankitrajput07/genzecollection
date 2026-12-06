"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackEvent } from "@/lib/tracker";

export function AnalyticsTracker() {
  const pathname = usePathname();
  const lastTrackedPath = useRef<string>("");

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin")) return;
    if (lastTrackedPath.current === pathname) return;
    lastTrackedPath.current = pathname;

    trackEvent("page_view", {
      path: pathname,
      properties: {
        title: typeof document !== "undefined" ? document.title : "",
      },
    });
  }, [pathname]);

  return null;
}
