/**
 * The shared selection session is the only selection implementation.
 * Run: npx --yes tsx src/lib/selection/session.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { applySharedTextPolicy } from "./policy";
import { applyCropToBlock, resizedImageFrame, shownImageSize } from "../institutionProjects/cropCommit";
import type { ReportBlock } from "../institutionProjects/types";
import { cropFractionsFromRects, cropFlowHeightMm, cropFrameFromRects, croppedSourceScale, fabricCharSpacing } from "./session";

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
assert.match(editor, /bg-\[#FF991C\]/);
assert.match(editor, /hover:bg-\[#E07A00\]/);
assert.match(editor, /bg-\[#338D11\]/);
assert.match(editor, /Cancel[\s\S]{0,80}quiet|quiet\} flex-1/);
assert.match(editor, /cropActionsRef\.current\?\.apply\(\)/);
assert.match(editor, /cropActionsRef\.current\?\.cancel\(\)/);
assert.doesNotMatch(editor, /applyImageCrop/);
assert.match(read("src/lib/selection/session.ts"), /if \(owned && crop\.active\(\)\) \{\s*publishCropChrome\(\);/);
assert.match(read("src/lib/selection/session.ts"), /if \(frame && image\.selectionId\)/);
assert.match(editor, /applyCropToBlock\(block, edit\)/);
assert.match(editor, /mark\(\(\) => next, \{ report, page: selectedPage, selection: \{ activeId, coverKey, panel \} \}\)/);
assert.doesNotMatch(read("src/lib/editor/imageCrop.ts"), /cropFrameFromRects/);
assert.doesNotMatch(read("src/lib/institutionProjects/layout.ts"), /cropFrameFromRects|applyCropToBlock/);
assert.doesNotMatch(read("src/lib/institutionProjects/exportPdf.ts"), /cropFrameFromRects|applyCropToBlock/);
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

const natural = { width: 200, height: 100 };
const displayed = { left: 20, top: 30, width: 80, height: 40 };
const rightHalf = { left: 60, top: 30, width: 40, height: 40 };
const rightFrame = cropFrameFromRects({ width: 80, height: 40 }, displayed, rightHalf);
const rightCrop = cropFractionsFromRects({ x: 0, y: 0, width: 1, height: 1 }, displayed, rightHalf);
assert.deepEqual(rightCrop, { x: 0.5, y: 0, width: 0.5, height: 1 });
assert.ok(rightFrame);
assert.equal(rightFrame.x, 60);
assert.equal(rightFrame.y, 30);
assert.equal(rightFrame.width, 40);
assert.equal(rightFrame.height, 40);
const rightScale = croppedSourceScale(rightFrame, rightCrop, natural);
assert.equal(rightScale.scaleX, 0.4);
assert.equal(rightScale.scaleY, 0.4);

const insetRect = { left: 30, top: 40, width: 30, height: 15 };
const insetFrame = cropFrameFromRects({ width: 80, height: 40 }, displayed, insetRect);
const insetCrop = cropFractionsFromRects({ x: 0, y: 0, width: 1, height: 1 }, displayed, insetRect);
assert.ok(insetFrame);
assert.equal(insetFrame.x, 30);
assert.equal(insetFrame.y, 40);
assert.equal(insetFrame.width, 30);
assert.equal(insetFrame.height, 15);
assert.equal(insetCrop.x, 0.125);
assert.equal(insetCrop.y, 0.25);
assert.equal(insetCrop.width, 0.375);
assert.equal(insetCrop.height, 0.375);
const insetScale = croppedSourceScale(insetFrame, insetCrop, natural);
assert.equal(insetScale.scaleX, 0.4);
assert.equal(insetScale.scaleY, 0.4);
assert.equal(cropFlowHeightMm({
  previousFlowHeightMm: 40,
  previousTopMm: 30,
  previousHeightMm: 40,
  frame: insetFrame,
}), 25);

const secondRect = { left: 60, top: 30, width: 20, height: 40 };
const secondCrop = cropFractionsFromRects(rightCrop, rightHalf, secondRect);
const secondFrame = cropFrameFromRects({ width: 40, height: 40 }, rightHalf, secondRect);
assert.equal(secondCrop.x, 0.5);
assert.equal(secondCrop.width, 0.25);
assert.equal(secondCrop.height, 1);
assert.ok(secondFrame);
assert.equal(secondFrame.width, 20);
assert.equal(secondFrame.height, 40);
assert.equal(secondFrame.x, 60);
const secondScale = croppedSourceScale(secondFrame, secondCrop, natural);
assert.equal(secondScale.scaleX, 0.4);
assert.equal(secondScale.scaleY, 0.4);

const stretched = croppedSourceScale({ width: 80, height: 40 }, { width: 0.5, height: 1 }, natural);
assert.equal(stretched.scaleX, 0.8);
assert.equal(stretched.scaleY, 0.4);
const healed = cropFrameFromRects({ width: 80, height: 40 }, displayed, { left: 20, top: 30, width: 40, height: 40 });
assert.ok(healed);
const healedCrop = cropFractionsFromRects({ x: 0.5, y: 0, width: 0.5, height: 1 }, displayed, { left: 20, top: 30, width: 40, height: 40 });
const healedScale = croppedSourceScale(healed, healedCrop, natural);
assert.equal(healedScale.scaleX, 0.8);
assert.equal(healedScale.scaleY, 0.4);
assert.equal(cropFrameFromRects({ width: 80, height: 40 }, displayed, displayed), null);
assert.equal(cropFrameFromRects({ width: 80, height: 40 }, displayed, { left: 20.1, top: 30.1, width: 79.9, height: 39.9 }), null);

function photo(extra: Partial<ReportBlock> = {}): ReportBlock {
  return {
    id: "shot",
    kind: "image",
    text: "",
    image: {
      src: "data:image/png;base64,fictional",
      storagePath: "projects/fictional/images/photo",
      widthMm: 80,
      heightMm: 40,
      alt: "Fictional photo",
      attribution: "Fictional archive",
      opacity: 0.8,
    },
    ...extra,
  };
}

const flowing = applyCropToBlock(photo(), {
  pageIndex: 0,
  xMm: rightFrame.x,
  yMm: rightFrame.y,
  widthMm: rightFrame.width,
  heightMm: rightFrame.height,
  previousTopMm: displayed.top,
  previousHeightMm: displayed.height,
  crop: rightCrop,
});
assert.equal(flowing.placement?.pageIndex, 0);
assert.equal(flowing.placement?.xMm, 60);
assert.equal(flowing.placement?.yMm, 30);
assert.equal(flowing.placement?.widthMm, 40);
assert.equal(flowing.placement?.heightMm, 40);
assert.equal(flowing.image?.widthMm, 40);
assert.equal(flowing.image?.heightMm, 40);
assert.deepEqual(flowing.image?.crop, rightCrop);
assert.equal(flowing.image?.opacity, 0.8);
assert.equal(flowing.image?.alt, "Fictional photo");
assert.equal(flowing.image?.attribution, "Fictional archive");
assert.equal(flowing.image?.src, "data:image/png;base64,fictional");
assert.equal(flowing.image?.storagePath, "projects/fictional/images/photo");
assert.equal(photo().image?.widthMm, 80);
assert.equal(photo().placement, undefined);

const placed = applyCropToBlock(photo({ placement: { pageIndex: 1, xMm: 12, yMm: 18, widthMm: 80, heightMm: 40 } }), {
  pageIndex: 1,
  xMm: 32,
  yMm: 18,
  widthMm: 40,
  heightMm: 40,
  previousTopMm: 18,
  previousHeightMm: 40,
  crop: rightCrop,
});
assert.equal(placed.placement?.pageIndex, 1);
assert.equal(placed.placement?.xMm, 32);
assert.equal(placed.placement?.yMm, 18);
assert.equal(placed.placement?.widthMm, 40);
assert.equal(placed.placement?.heightMm, 40);
assert.equal(placed.image?.heightMm, 40);

const insetBlock = applyCropToBlock(photo(), {
  pageIndex: 0,
  xMm: insetFrame.x,
  yMm: insetFrame.y,
  widthMm: insetFrame.width,
  heightMm: insetFrame.height,
  previousTopMm: displayed.top,
  previousHeightMm: displayed.height,
  crop: insetCrop,
});
assert.equal(insetBlock.placement?.heightMm, 15);
assert.equal(insetBlock.image?.heightMm, 25);
assert.deepEqual(shownImageSize(insetBlock), { width: 30, height: 15 });
const grown = resizedImageFrame(insetBlock, 60);
assert.equal(grown?.placement?.widthMm, 60);
assert.equal(grown?.placement?.heightMm, 30);
assert.equal(grown?.image.widthMm, 60);
assert.equal(grown?.image.heightMm, 50);
assert.equal(grown?.image.opacity, 0.8);
const plainResize = resizedImageFrame(photo(), 100);
assert.equal(plainResize?.image.widthMm, 100);
assert.equal(plainResize?.image.heightMm, 50);
assert.equal(plainResize?.placement, undefined);

assert.equal(fabricCharSpacing(0.2, 10), 20, "Fabric 6.9.1 charSpacing is thousandths of font size");
assert.equal(fabricCharSpacing(0, 10), 0);
assert.equal(fabricCharSpacing(1, 0), 0);
const sessionSource = read("src/lib/selection/session.ts");
assert.match(sessionSource, /if \(!transforming\) styleText/);
assert.doesNotMatch(sessionSource, /if \(!obj\.isEditing && !transforming\) styleText/);
assert.match(sessionSource, /if \(!live \|\| diverged\)/);
assert.match(sessionSource, /charSpacing: fabricCharSpacing/);

console.log("session.verify: pass");
