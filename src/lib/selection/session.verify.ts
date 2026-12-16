/**
 * The shared selection session is the only selection implementation.
 * Run: npx --yes tsx src/lib/selection/session.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { applySharedTextPolicy } from "./policy";
import { cropFractionsFromRects } from "./session";

const root = process.cwd();
function read(rel: string) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

const resume = read("src/components/editor/useFabricEditor.ts");
const projects = read("src/components/institutionProjects/ReportCanvas.tsx");
const surface = read("src/components/selection/ProjectSelectionSurface.tsx");
const home = read("src/app/page.tsx");

assert.match(resume, /mountSelectionSession\(/);
assert.match(surface, /mountSelectionSession\(/);
assert.match(projects, /ProjectSelectionSurface/);
assert.doesNotMatch(projects, /gestureRef/);
assert.doesNotMatch(projects, /function ObjectOverlay/);
assert.doesNotMatch(home, /mountSelectionSession|fabric/);
assert.match(read("src/lib/editor/textTools.ts"), /applySharedTextPolicy/);
assert.match(read("src/components/editor/FloatingSelectionToolbar.tsx"), /SelectionToolbarActions/);
assert.match(read("src/components/editor/useFloatingToolbarPosition.ts"), /selectionToolbarAnchor/);
assert.doesNotMatch(surface, /useFabricEditor/);
assert.doesNotMatch(surface, /applyImageCrop/);
assert.match(surface, /if \(!cropping\) return;/);
assert.match(surface, /event\.key !== "Enter" && event\.key !== "Escape"/);
assert.match(surface, /session\?\.applyFractionCrop\(\)/);
assert.match(surface, /session\?\.cancelCrop\(\)/);
assert.match(surface, /closest\("input, textarea, select, button"\)/);
assert.match(surface, /holder\.current = \{/);
assert.doesNotMatch(surface, /aria-label="Apply crop"/);
const editor = read("src/components/institutionProjects/ProjectEditor.tsx");
assert.match(editor, /Apply crop/);
assert.match(editor, /cropActionsRef\.current\?\.apply\(\)/);
assert.match(editor, /cropActionsRef\.current\?\.cancel\(\)/);
assert.doesNotMatch(editor, /applyImageCrop/);
assert.match(read("src/lib/selection/session.ts"), /if \(owned && crop\.active\(\)\) \{\s*publishCropChrome\(\);/);
const shell = read("src/components/editor/EditorShell.tsx");
assert.match(shell, /editor\.applyImageCrop\?\.\(\)/);
assert.match(shell, /editor\.cancelImageCrop\?\.\(\)/);
assert.match(read("src/lib/institutionProjects/exportPdf.ts"), /pdf\.text\(/);

const flags: Record<string, boolean> = {};
const text = {
  type: "textbox",
  lockScalingY: false,
  lockUniScaling: true,
  setControlsVisibility(next: Record<string, boolean>) {
    Object.assign(flags, next);
  },
  setCoords() {},
};
applySharedTextPolicy(text, { rotation: false });
assert.equal(text.lockScalingY, true);
assert.equal(flags.ml, true);
assert.equal(flags.mr, true);
assert.equal(flags.mt, false);
assert.equal(flags.mtr, false);

const crop = cropFractionsFromRects(
  { x: 0, y: 0, width: 1, height: 1 },
  { left: 10, top: 20, width: 100, height: 50 },
  { left: 30, top: 20, width: 50, height: 50 }
);
assert.equal(crop.x, 0.2);
assert.equal(crop.width, 0.5);
assert.equal(crop.height, 1);

console.log("session.verify: pass");
