/**
 * Web Vitals RUM payload, mapping, consent, and privacy gates.
 * Run: npx --yes tsx src/lib/webVitals.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { attributionCategoryFromNode, generateAttributionCategory } from "./webVitals/attributionCategory";
import { routeFamilyFromNavigationUrl, routeFamilyFromPath } from "./webVitals/routeFamily";
import {
  buildWebVitalEventParams,
  payloadContainsForbiddenData,
  sendWebVitalEvent,
  viewportClassFromWidth,
} from "./webVitals/webVitalEvent";

const root = process.cwd();

function read(rel: string) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

assert.equal(routeFamilyFromPath("/"), "home");
assert.equal(routeFamilyFromPath("/resume"), "resume_hub");
assert.equal(routeFamilyFromPath("/resume/start"), "resume_hub");
assert.equal(routeFamilyFromPath("/resume/physical-therapist-resume"), "resume_template");
assert.equal(routeFamilyFromPath("/editor/template/t063"), "resume_editor");
assert.equal(routeFamilyFromPath("/tools"), "esign");
assert.equal(routeFamilyFromPath("/tools/invoice"), "invoice");
assert.equal(routeFamilyFromPath("/prompts/writing"), "prompts");
assert.equal(routeFamilyFromPath("/projects/new"), "projects");
assert.equal(routeFamilyFromPath("/games/snake"), "games");
assert.equal(routeFamilyFromPath("/privacy-policy"), "marketing");
assert.equal(routeFamilyFromPath("/unknown-page"), "other");
assert.equal(
  routeFamilyFromNavigationUrl(
    "https://studiosislab.com/resume/physical-therapist-resume?utm=1",
    "/"
  ),
  "resume_template"
);
assert.equal(routeFamilyFromNavigationUrl("not a url", "/"), "other");

assert.equal(viewportClassFromWidth(390), "narrow");
assert.equal(viewportClassFromWidth(800), "medium");
assert.equal(viewportClassFromWidth(1280), "wide");

const lcp = buildWebVitalEventParams({
  metricName: "LCP",
  metricValue: 1832.4,
  metricRating: "good",
  routeFamily: "home",
  navigationScope: "document",
  viewportClass: "narrow",
  effectiveType: "4g",
  attributionCategory: "text",
});
assert.ok(lcp);
assert.deepEqual(lcp, {
  metric_name: "LCP",
  metric_value: 1832.4,
  metric_rating: "good",
  route_family: "home",
  navigation_scope: "document",
  viewport_class: "narrow",
  effective_type: "4g",
  attribution_category: "text",
});
assert.equal(payloadContainsForbiddenData(lcp), false);
assert.equal("metric_id" in lcp, false);
assert.equal(JSON.stringify(lcp).includes("/resume/"), false);

const rated = buildWebVitalEventParams({
  metricName: "CLS",
  metricValue: 0.13,
  metricRating: "needs-improvement",
  routeFamily: "resume_template",
  navigationScope: "document",
  viewportClass: "narrow",
  effectiveType: "unknown",
  attributionCategory: "div.foo > span",
});
assert.ok(rated);
assert.equal(rated.metric_rating, "needs_improvement");
assert.equal(rated.attribution_category, "other");

const inp = buildWebVitalEventParams({
  metricName: "INP",
  metricValue: 246,
  metricRating: "needs-improvement",
  routeFamily: "home",
  navigationScope: "document",
  viewportClass: "narrow",
  effectiveType: "3g",
  attributionCategory: "card",
  interactionType: "pointer",
});
assert.ok(inp);
assert.equal(inp.interaction_type, "pointer");

assert.equal(
  buildWebVitalEventParams({
    metricName: "FCP",
    metricValue: 100,
    metricRating: "good",
    routeFamily: "home",
    navigationScope: "document",
    viewportClass: "narrow",
    effectiveType: "4g",
    attributionCategory: "text",
  }),
  null
);

const sent: unknown[] = [];
const prodHost = {
  dataLayer: [] as unknown[],
  gtag: (...args: unknown[]) => {
    sent.push(args);
  },
};
assert.equal(sendWebVitalEvent(prodHost, lcp, "production"), true);
assert.equal(sent.length, 1);
assert.deepEqual(sent[0], ["event", "web_vital", lcp]);
assert.equal(sendWebVitalEvent(prodHost, lcp, "development"), false);
assert.equal(sent.length, 1);

const deniedHost = {
  dataLayer: [["consent", "update", { analytics_storage: "denied" }]],
  gtag: (...args: unknown[]) => {
    sent.push(args);
  },
};
assert.equal(sendWebVitalEvent(deniedHost, lcp, "production"), false);
assert.equal(sent.length, 1);

const pkg = JSON.parse(read("package.json")) as {
  dependencies?: Record<string, string>;
};
assert.ok(pkg.dependencies?.["web-vitals"], "web-vitals must be a direct dependency");

const layout = read("src/app/layout.tsx");
assert.match(layout, /WebVitalsReporter/);
assert.match(
  layout,
  /https:\/\/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-9582254169939467/
);
assert.match(layout, /<script async src=\{adsenseScriptSrc\} crossOrigin="anonymous" \/>/);

const reporter = read("src/components/analytics/WebVitalsReporter.tsx");
assert.match(reporter, /requestIdleCallback/);
assert.match(reporter, /document.readyState === "complete"/);
assert.match(reporter, /window.location.pathname/);
assert.equal(reporter.includes("web-vitals"), false);

const start = read("src/lib/webVitals/startWebVitalsReporting.ts");
assert.match(start, /web-vitals\/attribution/);
assert.match(start, /reportAllChanges: false/);
assert.match(start, /reportSoftNavs: true/);
assert.match(start, /generateTarget: generateAttributionCategory/);
assert.equal(start.includes("metric.id"), false);
assert.equal(start.includes("reportAllChanges: true"), false);
assert.match(start, /routeFamilyFromPath\(documentPath\)/);
assert.match(start, /metric.entries.length === 0/);

const privacy = read("src/app/privacy-policy/page.tsx");
assert.match(privacy, /Core Web Vitals measurements/);
assert.match(privacy, /coarse route family/);
assert.match(privacy, /do not include page URLs/);

assert.equal(generateAttributionCategory(null), "other");
assert.equal(typeof attributionCategoryFromNode, "function");

const ga = read("src/components/analytics/GoogleAnalytics.tsx");
assert.match(ga, /NEXT_PUBLIC_GA_MEASUREMENT_ID/);
assert.equal(ga.includes("web_vital"), false);

console.log("webVitals.verify: pass");
