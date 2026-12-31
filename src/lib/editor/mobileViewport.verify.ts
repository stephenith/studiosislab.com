import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  clampMobileViewport,
  computeMobileFitLayout,
  isFitZoom,
  mobileActivePageVisible,
  mobileFitAvailHeight,
  mobileFitClearance,
  MOBILE_MIN_FIT_PAGE_SLOT_PX,
  MOBILE_PAGE_CONTROL_CLEARANCE,
  MOBILE_VIEWPORT_PADDING,
  MOBILE_ZOOM_PERCENT_MAX,
  shouldForceFitOnStageResize,
  shouldRefitFitModeOnSettledStage,
  zoomFromPercent,
  zoomPercentFromState,
} from "./mobileEditorUtils";
import { pageActionRowStyle, pageFrameInWrap } from "./mobileImageCrop";

const a4 = { w: 794, h: 1123 };
const viewport = { viewportWidth: 390, viewportHeight: 520, baseZoom: 0.3 };
const fit = clampMobileViewport(
  { zoom: 0.3, panX: 80, panY: 40 },
  { ...viewport, stack: { pageTops: [0], pageSizes: [a4] } }
);
assert.equal(fit.zoom, 0.3);
assert.equal(fit.panX, (390 - Math.round(794 * 0.3)) / 2);
assert.equal(isFitZoom(fit.zoom, 0.3), true);
const dragged = clampMobileViewport(
  { zoom: 0.3, panX: fit.panX + 120, panY: fit.panY - 80 },
  { ...viewport, stack: { pageTops: [0], pageSizes: [a4] } }
);
assert.equal(dragged.panX, fit.panX);
assert.equal(dragged.panY, fit.panY);

const twoPages = {
  pageTops: [0, 1303],
  pageSizes: [a4, a4],
};
const page0 = clampMobileViewport(
  { zoom: 0.3, panX: 0, panY: 0 },
  { ...viewport, stack: twoPages }
);
const page1 = clampMobileViewport(
  { zoom: 0.3, panX: page0.panX, panY: page0.panY - 400 },
  { ...viewport, stack: twoPages }
);
assert.equal(page1.panX, page0.panX);
assert.ok(page1.panY < page0.panY);
const tooFar = clampMobileViewport(
  { zoom: 0.3, panX: page0.panX, panY: page0.panY - 8000 },
  { ...viewport, stack: twoPages }
);
const farther = clampMobileViewport(
  { zoom: 0.3, panX: page0.panX, panY: page0.panY - 20000 },
  { ...viewport, stack: twoPages }
);
assert.equal(tooFar.panY, farther.panY);
assert.ok(tooFar.panY <= page1.panY);
assert.equal(tooFar.panX, page0.panX);

const zoomed = clampMobileViewport(
  { zoom: 0.9, panX: -200, panY: -150 },
  { ...viewport, stack: { pageTops: [0], pageSizes: [a4] } }
);
assert.equal(isFitZoom(zoomed.zoom, 0.3), false);
assert.ok(zoomed.panX <= 0);
assert.ok(zoomed.panX + 794 * 0.9 >= 390);
assert.ok(zoomed.panY + 1123 * 0.9 > MOBILE_VIEWPORT_PADDING);

assert.equal(zoomPercentFromState(0.3, 0.3), 100);
assert.equal(zoomPercentFromState(0.6, 0.3), 200);
assert.equal(zoomPercentFromState(1.2, 0.3), MOBILE_ZOOM_PERCENT_MAX);
assert.equal(zoomFromPercent(100, 0.3), 0.3);
assert.equal(zoomFromPercent(200, 0.3), 0.6);
assert.equal(zoomPercentFromState(zoomFromPercent(400, 0.3), 0.3), 300);

const hook = readFileSync(
  path.join(__dirname, "../../components/editor/mobile/useMobileFabricEditor.ts"),
  "utf8"
);
assert.match(hook, /clampMobileViewport/);
assert.match(hook, /setZoomPercent: applyZoomPercent/);
assert.match(hook, /zoomPercentFromState/);
assert.match(hook, /shouldRefitFitModeOnSettledStage/);
assert.match(hook, /resetView/);
assert.equal(hook.includes("else userAdjustedViewRef.current = false"), false);
assert.equal(MOBILE_PAGE_CONTROL_CLEARANCE > 0, true);

assert.equal(
  shouldForceFitOnStageResize({ lastWidth: 0, nextWidth: 390, nextHeight: 520, userAdjusted: false }),
  true
);
assert.equal(
  shouldForceFitOnStageResize({ lastWidth: 390, nextWidth: 844, nextHeight: 390, userAdjusted: false }),
  true
);
assert.equal(
  shouldForceFitOnStageResize({ lastWidth: 390, nextWidth: 844, nextHeight: 390, userAdjusted: true }),
  false
);
assert.equal(
  shouldForceFitOnStageResize({ lastWidth: 390, nextWidth: 390, nextHeight: 400, userAdjusted: true }),
  false
);
assert.equal(
  shouldForceFitOnStageResize({ lastWidth: 390, nextWidth: 392, nextHeight: 520, userAdjusted: false }),
  false
);

function fitPage(stageW: number, stageH: number) {
  return computeMobileFitLayout(stageW, stageH, { left: 0, top: 0, width: a4.w, height: a4.h });
}

function assertVisibleFit(stageW: number, stageH: number, label: string) {
  const layout = fitPage(stageW, stageH);
  assert.equal(Number.isFinite(layout.baseZoom), true, `${label} zoom finite`);
  assert.ok(layout.baseZoom > 0, `${label} zoom positive`);
  assert.ok(layout.scaledW > 1, `${label} width`);
  assert.ok(layout.scaledH > 1, `${label} height`);
  assert.equal(
    mobileActivePageVisible(layout.state, { width: stageW, height: stageH }, { top: 0, width: a4.w, height: a4.h }),
    true,
    `${label} visible`
  );
  return layout;
}

// 1. Portrait Fit at normal stage height keeps the original 112 px clearance.
assert.equal(mobileFitClearance(520), MOBILE_PAGE_CONTROL_CLEARANCE);
assert.equal(mobileFitAvailHeight(520), 520 - MOBILE_VIEWPORT_PADDING * 2 - MOBILE_PAGE_CONTROL_CLEARANCE);
const portraitFit = assertVisibleFit(390, 520, "portrait");
assert.equal(portraitFit.scaledH, 376);
assert.equal(portraitFit.scaledW, 266);

// 2-3. Landscape Fit at previously usable stage heights keeps normal clearance.
assert.equal(mobileFitClearance(243), MOBILE_PAGE_CONTROL_CLEARANCE);
assert.equal(mobileFitClearance(211), MOBILE_PAGE_CONTROL_CLEARANCE);
const landscape243 = assertVisibleFit(844, 243, "landscape-243");
const landscape211 = assertVisibleFit(844, 211, "landscape-211");
assert.equal(landscape243.scaledH, 99);
assert.equal(landscape211.scaledH, 67);

// 4-7. Short stages no longer collapse to 1 px when usable space exists.
for (const height of [161, 144, 120, 90]) {
  const layout = assertVisibleFit(844, height, `short-${height}`);
  assert.ok(layout.scaledH >= Math.min(MOBILE_MIN_FIT_PAGE_SLOT_PX, Math.max(2, height - MOBILE_VIEWPORT_PADDING * 2)), `short-${height} slot`);
  assert.ok(mobileFitClearance(height) < MOBILE_PAGE_CONTROL_CLEARANCE, `short-${height} reduced clearance`);
}

// 8. Finite Fit zoom and no artificial 1 px collapse.
assert.ok(fitPage(844, 144).scaledH > 1);
assert.ok(fitPage(844, 90).baseZoom > 0.01);

// 9. Normal portrait clearance stays unchanged.
assert.equal(mobileFitClearance(560), 112);
assert.equal(mobileFitClearance(480), 112);

// 10. Fit recovery when height grows after an intermediate short stage.
assert.equal(
  shouldRefitFitModeOnSettledStage({
    lastWidth: 844,
    lastHeight: 120,
    nextWidth: 844,
    nextHeight: 211,
    userAdjusted: false,
  }),
  true
);
const recovered = assertVisibleFit(844, 211, "recovered-landscape");
assert.ok(recovered.scaledH > fitPage(844, 120).scaledH);

// 11. Portrait -> landscape -> portrait.
assert.equal(
  shouldRefitFitModeOnSettledStage({
    lastWidth: 390,
    lastHeight: 520,
    nextWidth: 844,
    nextHeight: 211,
    userAdjusted: false,
  }),
  true
);
assert.equal(
  shouldRefitFitModeOnSettledStage({
    lastWidth: 844,
    lastHeight: 211,
    nextWidth: 390,
    nextHeight: 520,
    userAdjusted: false,
  }),
  true
);
assertVisibleFit(390, 520, "back-portrait");

// 12. Rapid repeated dimension changes still resolve to a visible Fit page.
for (const stage of [
  [390, 520],
  [844, 120],
  [844, 211],
  [390, 520],
  [844, 161],
  [390, 520],
] as Array<[number, number]>) {
  assertVisibleFit(stage[0], stage[1], `rapid-${stage[0]}x${stage[1]}`);
}

// 13. Genuine orientation change with user-adjusted zoom preserves zoom and reclamps.
assert.equal(
  shouldRefitFitModeOnSettledStage({
    lastWidth: 390,
    lastHeight: 520,
    nextWidth: 844,
    nextHeight: 211,
    userAdjusted: true,
  }),
  false
);
const portraitZoomed = { zoom: portraitFit.baseZoom * 2, panX: -80, panY: 16 };
const landscapeClamped = clampMobileViewport(portraitZoomed, {
  viewportWidth: 844,
  viewportHeight: 211,
  baseZoom: portraitFit.baseZoom,
  stack: { pageTops: [0], pageSizes: [a4] },
});
assert.equal(landscapeClamped.zoom, portraitZoomed.zoom);
assert.equal(
  mobileActivePageVisible(landscapeClamped, { width: 844, height: 211 }, { top: 0, width: a4.w, height: a4.h }),
  true
);

// 14. Ordinary browser toolbar height change preserves user zoom.
assert.equal(
  shouldRefitFitModeOnSettledStage({
    lastWidth: 390,
    lastHeight: 520,
    nextWidth: 390,
    nextHeight: 470,
    userAdjusted: true,
  }),
  false
);
assert.equal(
  shouldForceFitOnStageResize({ lastWidth: 390, nextWidth: 390, nextHeight: 470, userAdjusted: true }),
  false
);

// 15. Keyboard open/close does not force Fit.
assert.equal(
  shouldRefitFitModeOnSettledStage({
    lastWidth: 390,
    lastHeight: 520,
    nextWidth: 390,
    nextHeight: 300,
    userAdjusted: false,
  }),
  false
);
assert.equal(
  shouldRefitFitModeOnSettledStage({
    lastWidth: 390,
    lastHeight: 300,
    nextWidth: 390,
    nextHeight: 520,
    userAdjusted: false,
  }),
  false
);

// 16. Multi-page active-page visibility after landscape Fit of page 2.
const page2Fit = computeMobileFitLayout(844, 211, { left: 0, top: 1303, width: a4.w, height: a4.h });
assert.equal(
  mobileActivePageVisible(page2Fit.state, { width: 844, height: 211 }, { top: 1303, width: a4.w, height: a4.h }),
  true
);

// 17. Existing page control alignment still follows the fitted page frame.
const fitView = {
  canvasOffsetX: 0,
  canvasOffsetY: 0,
  scaleX: 1,
  scaleY: 1,
  panX: landscape211.state.panX,
  panY: landscape211.state.panY,
  zoom: landscape211.state.zoom,
};
const landscapeFrame = pageFrameInWrap(0, 0, a4, fitView);
const landscapeRow = pageActionRowStyle(landscapeFrame);
assert.equal(landscapeRow.left, landscapeFrame.left + landscapeFrame.width / 2);
assert.equal(landscapeRow.top, landscapeFrame.top + landscapeFrame.height + 8);

// 18. Line endpoint handles remain mapped through the same viewport transform after rotation.
assert.match(hook, /refreshSelectionFrame/);
assert.match(hook, /selectionLineEndpoints/);
assert.match(hook, /applyMobileViewportTransform\(canvas, state\)/);

// 19-20. Orientation/resize path does not serialize or mark the document dirty.
const resizeStart = hook.indexOf("const observer = new ResizeObserver");
const resizeEnd = hook.indexOf("observer.observe(viewport)", resizeStart);
assert.ok(resizeStart > 0 && resizeEnd > resizeStart);
const resizeSource = hook.slice(resizeStart, resizeEnd);
assert.doesNotMatch(resizeSource, /markUnsaved/);
assert.doesNotMatch(resizeSource, /serializeCanvasForSave/);
assert.doesNotMatch(resizeSource, /save\(/);
const syncStart = hook.indexOf("const syncStageSize");
const syncEnd = hook.indexOf("const revealSelectedText", syncStart);
const syncSource = hook.slice(syncStart, syncEnd);
assert.doesNotMatch(syncSource, /markUnsaved/);
assert.doesNotMatch(syncSource, /serializeCanvasForSave/);

// 21. Settled resize reads the live stage rect and ignores stale generations.
assert.match(resizeSource, /viewportRef\.current/);
assert.match(resizeSource, /getBoundingClientRect\(\)/);
assert.match(resizeSource, /resizeGenerationRef/);
assert.match(hook, /resizeGenerationRef\.current \+= 1/);

console.log("mobileViewport.verify: PASS");
