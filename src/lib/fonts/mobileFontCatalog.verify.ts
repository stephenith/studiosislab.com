import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  mobileFontFamilyOptions,
  mobileFontWeightLabel,
  mobileFontWeightsForFamily,
  nearestMobileFontWeight,
  nextMobileBoldWeight,
  pickMobileFontVariant,
  type MobileFontFamily,
} from "./mobileFontCatalog";

const catalog: MobileFontFamily[] = [
  {
    family: "Poppins",
    variants: [
      { weight: 300, style: "normal" },
      { weight: 400, style: "normal" },
      { weight: 500, style: "normal" },
      { weight: 600, style: "normal" },
      { weight: 700, style: "normal" },
      { weight: 400, style: "italic" },
      { weight: 700, style: "italic" },
    ],
  },
  {
    family: "Abril Fatface",
    variants: [{ weight: 400, style: "normal" }],
  },
];

assert.deepEqual(mobileFontWeightsForFamily(catalog, "Poppins", "normal", 400), [300, 400, 500, 600, 700]);
assert.deepEqual(mobileFontWeightsForFamily(catalog, "Poppins", "italic", 400), [400, 700]);
assert.deepEqual(mobileFontWeightsForFamily(catalog, "Abril Fatface", "normal", 400), [400]);
assert.equal(mobileFontWeightsForFamily(catalog, "Abril Fatface", "normal", 400).includes(300), false);
assert.equal(mobileFontWeightsForFamily(catalog, "Abril Fatface", "normal", 400).includes(700), false);
assert.deepEqual(mobileFontWeightsForFamily(catalog, "Custom Face", "normal", 500), [400, 500, 700]);
assert.equal(nearestMobileFontWeight([400], 700), 400);
assert.equal(nextMobileBoldWeight(400, [400]), 400);
assert.equal(nextMobileBoldWeight(400, [300, 400, 500, 600, 700]), 700);
assert.equal(nextMobileBoldWeight(700, [300, 400, 500, 600, 700]), 400);
assert.equal(mobileFontWeightLabel(600), "Semibold");
assert.equal(pickMobileFontVariant(catalog[0], 700, "italic").style, "italic");
assert.equal(mobileFontFamilyOptions(catalog, "Unknown Sans")[0], "Unknown Sans");
assert.equal(mobileFontFamilyOptions(catalog, "Poppins").includes("Poppins"), true);

const helper = readFileSync(path.join(__dirname, "mobileFontCatalog.ts"), "utf8");
assert.equal(helper.includes('import("@/data/fonts/catalog.json")'), true);
assert.equal(helper.includes("from \"@/data/fonts/catalog.json\""), false);

const shell = readFileSync(
  path.join(__dirname, "../../components/editor/mobile/MobileEditorShell.tsx"),
  "utf8"
);
const panel = shell.slice(shell.indexOf("function TextStyleBar"), shell.indexOf("const RESIZE_CORNERS"));
assert.equal(panel.includes(">TEXT<") || panel.includes(">\n          TEXT"), false);
assert.equal(panel.includes("tracking-wide text-zinc-900"), false);
assert.equal(panel.includes('data-slb-text-toolbar-row="1"'), true);
assert.equal(panel.includes('data-slb-text-toolbar-row="2"'), true);
assert.equal(panel.includes("flex-wrap"), false);
assert.equal(panel.includes('aria-label="Font family"'), true);
assert.equal(panel.includes('aria-label="Font size"'), true);
assert.equal(panel.includes('aria-label="Font weight"'), true);
assert.equal(panel.includes('aria-label="Bold"'), true);
assert.equal(panel.includes('aria-label="Italic"'), true);
assert.equal(panel.includes('aria-label="Underline"'), true);
assert.equal(panel.includes('aria-label="Text alignment"'), true);
assert.equal(panel.includes('aria-label="Text color"'), true);
assert.equal(panel.includes('aria-label="Done text editing"'), false);
assert.equal(panel.includes('type="color"'), true);
assert.equal(panel.includes("font-mono"), false);
assert.equal(panel.includes("loadMobileFontCatalog"), true);
assert.equal(shell.includes('from "@/data/fonts/catalog.json"'), false);

const hook = readFileSync(
  path.join(__dirname, "../../components/editor/mobile/useMobileFabricEditor.ts"),
  "utf8"
);
assert.equal(hook.includes("ensureMobileTextFont"), true);
assert.equal(hook.includes("ensureSnapshotTextFontsLoaded"), true);
assert.equal(hook.includes("initDimensions") || hook.includes("applyMobileTextStyle"), true);

const exportSource = readFileSync(path.join(__dirname, "../editor/mobilePhoneExport.ts"), "utf8");
assert.equal(exportSource.includes("ensureSnapshotTextFontsLoaded"), true);

console.log("mobileFontCatalog.verify: PASS");
