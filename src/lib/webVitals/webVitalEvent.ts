/**
 * Low-cardinality GA4 `web_vital` payload.
 * Never include URLs, selectors, metric IDs, or page text.
 */

import {
  allowlistedAttributionCategory,
  type AttributionCategory,
} from "./attributionCategory";
import {
  ROUTE_FAMILIES,
  type RouteFamily,
} from "./routeFamily";

export const WEB_VITAL_EVENT = "web_vital";

export const METRIC_NAMES = ["LCP", "CLS", "INP"] as const;
export type WebVitalMetricName = (typeof METRIC_NAMES)[number];

export const METRIC_RATINGS = ["good", "needs_improvement", "poor"] as const;
export type WebVitalRating = (typeof METRIC_RATINGS)[number];

export const NAVIGATION_SCOPES = ["document", "soft"] as const;
export type NavigationScope = (typeof NAVIGATION_SCOPES)[number];

export const VIEWPORT_CLASSES = ["narrow", "medium", "wide"] as const;
export type ViewportClass = (typeof VIEWPORT_CLASSES)[number];

export const EFFECTIVE_TYPES = ["4g", "3g", "2g", "slow-2g", "unknown"] as const;
export type EffectiveType = (typeof EFFECTIVE_TYPES)[number];

export const INTERACTION_TYPES = ["pointer", "keyboard", "other"] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];

export type WebVitalEventParams = {
  metric_name: WebVitalMetricName;
  metric_value: number;
  metric_rating: WebVitalRating;
  route_family: RouteFamily;
  navigation_scope: NavigationScope;
  viewport_class: ViewportClass;
  effective_type: EffectiveType;
  attribution_category: AttributionCategory;
  interaction_type?: InteractionType;
};

const ALLOWED_KEYS = new Set([
  "metric_name",
  "metric_value",
  "metric_rating",
  "route_family",
  "navigation_scope",
  "viewport_class",
  "effective_type",
  "attribution_category",
  "interaction_type",
]);

export function mapMetricRating(
  rating: string | undefined
): WebVitalRating {
  if (rating === "good" || rating === "poor") return rating;
  return "needs_improvement";
}

export function viewportClassFromWidth(width: number): ViewportClass {
  if (!Number.isFinite(width) || width < 768) return "narrow";
  if (width < 1024) return "medium";
  return "wide";
}

export function coarseEffectiveType(
  value: string | undefined
): EffectiveType {
  if (value === "4g" || value === "3g" || value === "2g" || value === "slow-2g") {
    return value;
  }
  return "unknown";
}

export function coarseInteractionType(
  value: string | undefined
): InteractionType | undefined {
  if (!value) return undefined;
  if (value === "pointer" || value === "keyboard") return value;
  return "other";
}

export function navigationScopeFromType(
  navigationType: string | undefined
): NavigationScope {
  return navigationType === "soft-navigation" ? "soft" : "document";
}

export function buildWebVitalEventParams(input: {
  metricName: string;
  metricValue: number;
  metricRating: string | undefined;
  routeFamily: RouteFamily;
  navigationScope: NavigationScope;
  viewportClass: ViewportClass;
  effectiveType: EffectiveType;
  attributionCategory: string | undefined;
  interactionType?: string;
}): WebVitalEventParams | null {
  if (!(METRIC_NAMES as readonly string[]).includes(input.metricName)) return null;
  if (!Number.isFinite(input.metricValue) || input.metricValue < 0) return null;
  if (!(ROUTE_FAMILIES as readonly string[]).includes(input.routeFamily)) return null;

  const params: WebVitalEventParams = {
    metric_name: input.metricName as WebVitalMetricName,
    metric_value: input.metricValue,
    metric_rating: mapMetricRating(input.metricRating),
    route_family: input.routeFamily,
    navigation_scope: input.navigationScope,
    viewport_class: input.viewportClass,
    effective_type: input.effectiveType,
    attribution_category: allowlistedAttributionCategory(input.attributionCategory),
  };

  if (params.metric_name === "INP") {
    const interaction = coarseInteractionType(input.interactionType);
    if (interaction) params.interaction_type = interaction;
  }

  return params;
}

export function payloadContainsForbiddenData(params: Record<string, unknown>): boolean {
  for (const key of Object.keys(params)) {
    if (!ALLOWED_KEYS.has(key)) return true;
  }
  const serialized = JSON.stringify(params);
  if (/https?:\/\//i.test(serialized)) return true;
  if (/[?#]/.test(serialized)) return true;
  if (serialized.includes("@")) return true;
  return false;
}

type GtagFn = (...args: unknown[]) => void;

type AnalyticsHost = {
  gtag?: GtagFn;
  dataLayer?: unknown[];
};

function consentDenied(host: AnalyticsHost): boolean {
  const layer = host.dataLayer;
  if (!Array.isArray(layer)) return false;
  for (const entry of layer) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as { 0?: unknown; 1?: unknown; 2?: unknown };
    if (record[0] === "consent" && record[2] && typeof record[2] === "object") {
      const state = record[2] as { analytics_storage?: unknown };
      if (state.analytics_storage === "denied") return true;
    }
  }
  return false;
}

export function sendWebVitalEvent(
  host: AnalyticsHost | null,
  params: WebVitalEventParams,
  nodeEnv: string | undefined = process.env.NODE_ENV
): boolean {
  if (nodeEnv !== "production" || !host) return false;
  if (consentDenied(host)) return false;
  if (typeof host.gtag !== "function") return false;
  if (payloadContainsForbiddenData(params)) return false;
  try {
    host.gtag("event", WEB_VITAL_EVENT, params);
    return true;
  } catch {
    return false;
  }
}
