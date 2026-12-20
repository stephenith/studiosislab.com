/**
 * Production Web Vitals reporter.
 * Loads after window load, uses buffered observers, and reports each final metric once.
 * Document metrics stay bound to the landing path, not the route open at callback time.
 */

import type { CLSMetricWithAttribution, INPMetricWithAttribution, LCPMetricWithAttribution } from "web-vitals/attribution";
import { generateAttributionCategory } from "./attributionCategory";
import {
  routeFamilyFromNavigationUrl,
  routeFamilyFromPath,
} from "./routeFamily";
import {
  buildWebVitalEventParams,
  coarseEffectiveType,
  navigationScopeFromType,
  sendWebVitalEvent,
  viewportClassFromWidth,
  type WebVitalEventParams,
} from "./webVitalEvent";

type MetricWithAttribution =
  | LCPMetricWithAttribution
  | CLSMetricWithAttribution
  | INPMetricWithAttribution;

const reported = new Set<string>();
const pending: WebVitalEventParams[] = [];
let flushTimer: number | null = null;

function connectionType(): string | undefined {
  const nav = navigator as Navigator & {
    connection?: { effectiveType?: string };
  };
  return nav.connection?.effectiveType;
}

function attributionCategoryFor(metric: MetricWithAttribution): string | undefined {
  if (metric.name === "LCP") return metric.attribution.target;
  if (metric.name === "CLS") return metric.attribution.largestShiftTarget;
  if (metric.name === "INP") return metric.attribution.interactionTarget;
  return undefined;
}

function reportKey(metric: MetricWithAttribution, scope: string): string {
  const navId = metric.navigationId ?? "document";
  return `${scope}:${navId}:${metric.name}`;
}

function flushPending(): void {
  if (typeof window === "undefined") return;
  const host = window as Window & { gtag?: (...args: unknown[]) => void; dataLayer?: unknown[] };
  const remaining: WebVitalEventParams[] = [];
  for (const params of pending) {
    if (!sendWebVitalEvent(host, params)) remaining.push(params);
  }
  pending.length = 0;
  pending.push(...remaining);
  if (pending.length === 0 && flushTimer !== null) {
    window.clearInterval(flushTimer);
    flushTimer = null;
  }
}

function enqueue(params: WebVitalEventParams): void {
  pending.push(params);
  flushPending();
  if (pending.length > 0 && flushTimer === null && typeof window !== "undefined") {
    flushTimer = window.setInterval(flushPending, 500);
    window.setTimeout(() => {
      if (flushTimer !== null) {
        window.clearInterval(flushTimer);
        flushTimer = null;
      }
    }, 15000);
  }
}

function handleMetric(
  metric: MetricWithAttribution,
  documentPath: string
): void {
  if (metric.name !== "LCP" && metric.name !== "CLS" && metric.name !== "INP") return;
  if (metric.name === "INP" && metric.entries.length === 0) return;

  const scope = navigationScopeFromType(metric.navigationType);
  const key = reportKey(metric, scope);
  if (reported.has(key)) return;

  const routeFamily =
    scope === "soft"
      ? routeFamilyFromNavigationUrl(metric.navigationURL, documentPath)
      : routeFamilyFromPath(documentPath);

  const params = buildWebVitalEventParams({
    metricName: metric.name,
    metricValue: metric.value,
    metricRating: metric.rating,
    routeFamily,
    navigationScope: scope,
    viewportClass: viewportClassFromWidth(window.innerWidth),
    effectiveType: coarseEffectiveType(connectionType()),
    attributionCategory: attributionCategoryFor(metric),
    interactionType: metric.name === "INP" ? metric.attribution.interactionType : undefined,
  });
  if (!params) return;
  reported.add(key);
  enqueue(params);
}

export async function startWebVitalsReporting(documentPath: string): Promise<void> {
  if (process.env.NODE_ENV !== "production") return;
  if (typeof window === "undefined") return;

  const { onCLS, onINP, onLCP } = await import("web-vitals/attribution");
  const opts = {
    reportAllChanges: false,
    reportSoftNavs: true,
    generateTarget: generateAttributionCategory,
  };

  onLCP((metric) => handleMetric(metric, documentPath), opts);
  onCLS((metric) => handleMetric(metric, documentPath), opts);
  onINP((metric) => handleMetric(metric, documentPath), opts);
}
