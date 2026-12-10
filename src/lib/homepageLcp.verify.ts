/**
 * Homepage LCP: the first screen is text plus small app icons.
 * The large hero logo is gone, and below-fold illustrations stay lazy.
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

const page = read("src/app/page.tsx");
assert.match(page, /HOME_LOGOS_LIGHT\.header/);
assert.doesNotMatch(page, /min-h-\[calc\(100dvh-6rem\)\] flex-col">\s*<HeroSection/);

const hero = read("src/components/HeroSection.tsx");
assert.match(hero, /Namaste World!|NamasteWorld/);
assert.match(hero, /Create/);
assert.match(hero, /documents/);
assert.match(hero, /for FREE\./);
assert.equal(hero.includes("HOME_LOGOS_LIGHT.heroLab"), false);
assert.equal(hero.includes("priority"), false);
assert.equal(hero.includes("fetchPriority"), false);
assert.equal(hero.includes("<Dock"), false);
assert.equal(hero.includes('from "./Dock"'), false);

const apps = read("src/components/home/HomeApps.tsx");
assert.ok(apps.includes('href: "/resume/start"'), "apps must link Resume to /resume/start");
assert.equal(apps.includes('href: "/resume"'), false);
for (const href of ["/tools", "/dashboard/login", "/games", "/tools/invoice", "/prompts"]) {
  assert.ok(apps.includes(`href: "${href}"`), `apps must link to ${href}`);
}
assert.match(apps, /Edit free\. Sign in to save\./);
assert.match(apps, /PDF signing needs Google sign-in\./);
assert.match(apps, /Invite-only access\./);
assert.match(apps, /Four games\. No account\./);
assert.match(apps, /Saved in this browser\./);
assert.match(apps, /AI Prompt Library/);
assert.match(apps, /Copy a prompt\. No account\./);
assert.match(apps, /grid-cols-2/);
assert.match(apps, /md:grid-cols-3/);
assert.equal(apps.includes("xl:grid-cols-5"), false);
assert.match(apps, /loading="lazy"/);
assert.match(apps, /fetchPriority="low"/);
assert.equal(apps.includes('fetchPriority="high"'), false);
assert.doesNotMatch(apps, /\bpriority\b/);

console.log("homepageLcp.verify: pass");
