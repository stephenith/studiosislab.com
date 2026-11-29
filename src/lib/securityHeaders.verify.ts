/**
 * Public response headers: always-on security headers, Preview-only CSP Report-Only.
 * Run: npx --yes tsx src/lib/securityHeaders.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "path";
import {
  CSP_REPORT_ONLY_EXPECTED_VIOLATIONS,
  CSP_REPORT_ONLY_HEADER,
  CSP_REPORT_ONLY_VALUE,
  shouldAttachCspReportOnly,
} from "./cspReportOnly";

const config = fs.readFileSync(path.join(process.cwd(), "next.config.ts"), "utf8");
assert.ok(config.includes('X-Content-Type-Options", value: "nosniff"'));
assert.ok(config.includes('Referrer-Policy", value: "strict-origin-when-cross-origin"'));
assert.ok(config.includes('X-Frame-Options", value: "SAMEORIGIN"'));
assert.ok(config.includes("Permissions-Policy"));
assert.ok(config.includes("camera=()"));
assert.ok(config.includes("microphone=()"));
assert.ok(config.includes("geolocation=()"));
assert.ok(config.includes("payment=()"));
assert.equal(config.includes("clipboard-write"), false);
assert.equal(config.includes("Strict-Transport-Security"), false);
assert.equal(
  config.includes('key: "Content-Security-Policy"'),
  false,
  "enforcing Content-Security-Policy must not be set"
);
assert.ok(config.includes("shouldAttachCspReportOnly"));
assert.ok(config.includes("CSP_REPORT_ONLY_HEADER"));
assert.ok(config.includes("headersForThisBuild"));

assert.equal(shouldAttachCspReportOnly({}), false);
assert.equal(shouldAttachCspReportOnly({ VERCEL_ENV: "preview" }), false);
assert.equal(shouldAttachCspReportOnly({ VERCEL: "1", VERCEL_ENV: "production" }), false);
assert.equal(shouldAttachCspReportOnly({ VERCEL: "1", VERCEL_ENV: "development" }), false);
assert.equal(shouldAttachCspReportOnly({ VERCEL: "1" }), false);
assert.equal(shouldAttachCspReportOnly({ VERCEL: "1", VERCEL_ENV: "preview" }), true);

assert.equal(CSP_REPORT_ONLY_HEADER, "Content-Security-Policy-Report-Only");
assert.equal(CSP_REPORT_ONLY_VALUE.includes("unsafe-inline"), false);
assert.equal(CSP_REPORT_ONLY_VALUE.includes("unsafe-eval"), false);
assert.equal(CSP_REPORT_ONLY_VALUE.includes("report-uri"), false);
assert.equal(CSP_REPORT_ONLY_VALUE.includes("report-to"), false);
assert.ok(CSP_REPORT_ONLY_VALUE.includes("https://www.googletagmanager.com"));
assert.ok(CSP_REPORT_ONLY_VALUE.includes("https://apis.google.com"));
assert.ok(CSP_REPORT_ONLY_VALUE.includes("worker-src 'self' blob:"));
assert.ok(CSP_REPORT_ONLY_EXPECTED_VIOLATIONS.length >= 4);

assert.equal(
  process.env.VERCEL_ENV === "production" && shouldAttachCspReportOnly(process.env),
  false,
  "a Production process env must not attach Report-Only"
);

void (async () => {
  const { default: nextConfig } = await import("../../next.config.ts");
  const routes = await nextConfig.headers!();
  const keys = routes[0]!.headers.map((header) => header.key);
  assert.ok(keys.includes("X-Content-Type-Options"));
  assert.ok(keys.includes("X-Frame-Options"));
  assert.ok(keys.includes("Referrer-Policy"));
  assert.ok(keys.includes("Permissions-Policy"));
  assert.equal(keys.includes("Content-Security-Policy"), false);
  assert.equal(keys.includes(CSP_REPORT_ONLY_HEADER), shouldAttachCspReportOnly(process.env));
  console.log("securityHeaders.verify: pass");
})();
