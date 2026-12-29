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
  "src/components/home/HomeSectionInvoice.tsx",
]) {
  const src = read(rel);
  assert.ok(src.includes('loading="lazy"'), `${rel} must lazy-load the illustration`);
  assert.ok(src.includes('decoding="async"'), `${rel} must decode the illustration asynchronously`);
}

const page = read("src/app/page.tsx");
assert.match(page, /HOME_LOGOS_LIGHT\.header/);
assert.doesNotMatch(page, /min-h-\[calc\(100dvh-6rem\)\] flex-col">\s*<HeroSection/);
assert.equal(page.includes("HomeSectionDashboard"), false);
assert.equal(page.includes("/dashboard/login"), false);
assert.equal(page.includes("/games"), false);
assert.equal(page.includes("/prompts"), false);

const hero = read("src/components/HeroSection.tsx");
assert.match(hero, /Namaste World!|NamasteWorld/);
const greeting = read("src/components/home/NamasteWorld.tsx");
assert.match(greeting, /Namaste World!/);
assert.match(greeting, /FestiveNamasteHat/);
const hat = read("src/components/home/FestiveNamasteHat.tsx");
assert.match(hat, /aria-hidden="true"/);
assert.match(hat, /pointer-events-none/);
assert.equal(hat.includes("http://") || hat.includes("https://"), false);
assert.match(hero, /Create/);
assert.match(hero, /Docs/);
assert.match(hero, /for FREE\./);
assert.equal(hero.includes("HOME_LOGOS_LIGHT.heroLab"), false);
assert.equal(hero.includes("priority"), false);
assert.equal(hero.includes("fetchPriority"), false);
assert.equal(hero.includes("<Dock"), false);
assert.equal(hero.includes('from "./Dock"'), false);

const apps = read("src/components/home/HomeApps.tsx");
assert.ok(apps.includes('href: "/resume/start"'), "apps must link Resume to /resume/start");
assert.equal(apps.includes('href: "/resume"'), false);
for (const href of ["/tools", "/tools/invoice", "/projects"]) {
  assert.ok(apps.includes(`href: "${href}"`), `apps must link to ${href}`);
}
for (const href of ["/dashboard/login", "/games", "/prompts"]) {
  assert.equal(apps.includes(`href: "${href}"`), false, `apps must not link to ${href}`);
}
assert.match(apps, /80\+ ATS-conscious layouts templates/);
assert.match(apps, /Sign a PDF, then share it to countersign\./);
assert.match(apps, /Create & Manage, customised Invoice for your enterprise\./);
assert.match(apps, /Institution Projects/);
assert.match(apps, /Create and share academic project reports\./);
assert.match(apps, /\/dock\/projects\.webp/);
assert.match(apps, /#FFF1E6/);
assert.match(apps, /border-black\/5/);
assert.equal(apps.includes("#F6B26B"), false);
assert.match(apps, /#1F2937/);
assert.equal(apps.includes("bg-green-50"), false);
assert.equal(apps.includes("/dock/projects.svg"), false);
assert.match(apps, /grid-cols-2/);
assert.match(apps, /md:grid-cols-3/);
assert.equal(apps.includes("xl:grid-cols-5"), false);
assert.match(apps, /loading="lazy"/);
assert.match(apps, /fetchPriority="low"/);
assert.equal(apps.includes('fetchPriority="high"'), false);
assert.doesNotMatch(apps, /\bpriority\b/);

console.log("homepageLcp.verify: pass");
