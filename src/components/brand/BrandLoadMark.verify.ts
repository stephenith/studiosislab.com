import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const source = readFileSync(path.join(__dirname, "BrandLoadMark.tsx"), "utf8");
const assets = readFileSync(path.join(__dirname, "../home/homeLogoAssets.ts"), "utf8");
assert.match(source, /export const BRAND_LOAD_DELAY_MS = 200/);
assert.match(source, /aria-live="polite"/);
assert.match(source, /aria-busy="true"/);
assert.match(source, /role="status"/);
assert.match(source, /prefers-reduced-motion/);
assert.match(source, /LOADER_LAB_MARK/);
assert.match(source, /HOME_LOGOS_DARK\.header/);
assert.match(source, /variant === "dark" \? HOME_LOGOS_DARK\.header : LOADER_LAB_MARK/);
assert.equal(source.includes("HOME_LOGOS_LIGHT"), false);
assert.equal(source.includes("Studiosis.Lab"), false);
assert.equal(source.includes("EDITOR_WORDMARK_"), false);
assert.match(source, /border-t-violet-600/);
assert.match(source, /border-violet-200/);
assert.match(source, /h-16 w-16/);
assert.match(source, /h-12 w-12 object-contain/);
assert.match(source, /alt=""/);
assert.match(source, /brand-load-spin 0\.9s linear infinite/);
assert.match(assets, /LOADER_LAB_MARK = "\/LAB-black-logo\.webp"/);
assert.match(assets, /HOME_LOGOS_DARK = \{\s*header: "\/Studiosis\.Lab%20White%20logo\.png"/);

const mobile = readFileSync(
  path.join(__dirname, "../editor/mobile/MobileEditorShell.tsx"),
  "utf8"
);
assert.match(mobile, /BrandLoadMark/);
assert.match(mobile, /Try again/);
assert.match(mobile, /editor\.loadError/);
assert.doesNotMatch(mobile, /variant=["']dark["']/);

const desktop = readFileSync(path.join(__dirname, "../editor/EditorShell.tsx"), "utf8");
assert.match(desktop, /BrandLoadMark/);
assert.match(desktop, /editor\.loadError/);
assert.doesNotMatch(desktop, /variant=["']dark["']/);

const esign = readFileSync(
  path.join(__dirname, "../../app/tools/esign/[documentId]/EsignViewerClient.tsx"),
  "utf8"
);
assert.match(esign, /BrandLoadMark/);
assert.match(esign, /This e‑sign document could not be found/);
assert.doesNotMatch(esign, /variant=["']dark["']/);

const invoice = readFileSync(path.join(__dirname, "../../app/tools/invoice/InvoiceEditor.tsx"), "utf8");
assert.match(invoice, /BrandLoadMark/);
assert.match(invoice, /StorageNotice/);
assert.doesNotMatch(invoice, /variant=["']dark["']/);

const galleryOverlay = readFileSync(
  path.join(__dirname, "../resume/GalleryEditorOpenOverlay.tsx"),
  "utf8"
);
assert.match(galleryOverlay, /BrandLoadMark/);
assert.match(galleryOverlay, /data-slb-gallery-editor-open/);
assert.doesNotMatch(galleryOverlay, /brand-load-arc/);
assert.doesNotMatch(galleryOverlay, /variant=["']dark["']/);

const authGate = readFileSync(path.join(__dirname, "../editor/EditorAuthGate.tsx"), "utf8");
assert.match(authGate, /BrandLoadMark/);
assert.match(authGate, /Opening editor/);
assert.doesNotMatch(authGate, /variant=["']dark["']/);

const mobileGuard = readFileSync(path.join(__dirname, "../editor/EditorMobileGuard.tsx"), "utf8");
assert.match(mobileGuard, /BrandLoadMark/);
assert.match(mobileGuard, /Opening the phone editor/);
assert.doesNotMatch(mobileGuard, /variant=["']dark["']/);

console.log("BrandLoadMark.verify: PASS");
