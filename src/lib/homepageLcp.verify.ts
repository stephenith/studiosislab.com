/**
 * Homepage LCP: below-fold dock illustrations lazy-load; hero stays eager.
 * Run: npx --yes tsx src/lib/homepageLcp.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function read(rel: string) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

for (const rel of [
  "src/components/home/HomeSectionResume.tsx",
  "src/components/home/HomeSectionEsign.tsx",
  "src/components/home/HomeSectionDashboard.tsx",
  "src/components/home/HomeSectionInvoice.tsx",
]) {
  const src = read(rel);
  assert.ok(src.includes('loading="lazy"'), `${rel} must lazy-load the illustration`);
  assert.ok(src.includes('decoding="async"'), `${rel} must decode the illustration asynchronously`);
}

const hero = read("src/components/HeroSection.tsx");
assert.ok(hero.includes("HOME_LOGOS_LIGHT.heroLab"));
assert.ok(hero.includes("priority"));
assert.equal(hero.includes('loading="lazy"'), false);

console.log("homepageLcp.verify: pass");
