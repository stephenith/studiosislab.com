/**
 * Confirmed public response headers (no CSP in this pass).
 * Run: npx --yes tsx src/lib/securityHeaders.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "path";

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
assert.equal(config.includes("Content-Security-Policy"), false);
assert.equal(config.includes("Strict-Transport-Security"), false);

console.log("securityHeaders.verify: pass");
