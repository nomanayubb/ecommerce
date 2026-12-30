"use client";

import { useEffect } from "react";
import { GA_ID, gaStart } from "@/lib/ga";

/** Loads Google Analytics once the page is idle, so it never slows the first paint. Rendered only when a GA ID is set. */
export function GoogleAnalytics() {
  useEffect(() => {
    gaStart();
    if (document.getElementById("ga4")) return;
    const load = () => { const s = document.createElement("script"); s.id = "ga4"; s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`; document.head.appendChild(s); };
    const later = () => (window.requestIdleCallback ? window.requestIdleCallback(load, { timeout: 4000 }) : setTimeout(load, 1500));
    if (document.readyState === "complete") later(); else window.addEventListener("load", later, { once: true });
  }, []);
  return null;
}
