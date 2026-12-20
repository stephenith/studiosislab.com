"use client";

import { useEffect } from "react";

/**
 * Loads the Web Vitals reporter after window load and idle time.
 * The library uses buffered observers, so late loading still sees LCP, CLS, and INP.
 */
export function WebVitalsReporter() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;

    const documentPath = window.location.pathname;
    let cancelled = false;

    const loadReporter = () => {
      if (cancelled) return;
      void import("@/lib/webVitals/startWebVitalsReporting").then((mod) => {
        if (!cancelled) void mod.startWebVitalsReporting(documentPath);
      });
    };

    const schedule = () => {
      const idle = window.requestIdleCallback;
      if (typeof idle === "function") {
        idle(() => loadReporter(), { timeout: 4000 });
      } else {
        window.setTimeout(loadReporter, 1);
      }
    };

    if (document.readyState === "complete") {
      schedule();
    } else {
      window.addEventListener("load", schedule, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", schedule);
    };
  }, []);

  return null;
}
