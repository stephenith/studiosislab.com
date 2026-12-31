/**
 * Phone standalone line length resizing.
 * Run: npx tsx src/lib/editor/mobileLineLength.verify.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Line } from "fabric";
import {
  applyMobileLineEndpointDrag,
  beginMobileLineEndpointDrag,
  elementResizeMode,
  findEditableTargetAtContainerPoint,
  isStandaloneMobileLine,
  MOBILE_LINE_FRAME_MIN_PX,
  MOBILE_LINE_HIT_TOLERANCE_PX,
  MOBILE_LINE_MIN_LENGTH_SCENE,
  mobileLineSceneEndpoints,
  serializeCanvasForSave,
} from "./mobileEditorUtils";

assert.equal(MOBILE_LINE_MIN_LENGTH_SCENE, 16);
assert.equal(MOBILE_LINE_HIT_TOLERANCE_PX, 18);
assert.equal(MOBILE_LINE_FRAME_MIN_PX, 8);
assert.equal(elementResizeMode({ type: "line", width: 300, height: 0 }), "none");

function dist(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function makeLine(input: {
  left: number;
  top: number;
  scaleX?: number;
  angle?: number;
  stroke?: string;
  strokeWidth?: number;
  group?: unknown;
}) {
  const line = new Line([-150, 0, 150, 0], {
    left: input.left,
    top: input.top,
    originX: "left",
    originY: "top",
    scaleX: input.scaleX ?? 1,
    scaleY: 1,
    angle: input.angle ?? 0,
    stroke: input.stroke ?? "#112233",
    strokeWidth: input.strokeWidth ?? 1,
    strokeUniform: true,
    strokeLineCap: "butt",
  });
  if (input.group) (line as any).group = input.group;
  line.setCoords();
  return line;
}

function endpointsOf(line: Line) {
  const endpoints = mobileLineSceneEndpoints(line);
  assert.ok(endpoints);
  return endpoints!;
}

function dragEndpoint(
  line: Line,
  endpoint: 0 | 1,
  clientDX: number,
  clientDY: number,
  scenePerPixel = 1,
  page: { left: number; top: number; width: number; height: number } | null = { left: 0, top: 0, width: 794, height: 1123 }
) {
  const drag = beginMobileLineEndpointDrag(line, endpoint, 100, 100, page);
  assert.ok(drag);
  const changed = applyMobileLineEndpointDrag(line, drag!, 100 + clientDX, 100 + clientDY, scenePerPixel);
  return { drag: drag!, changed };
}

const horizontal = makeLine({ left: 40, top: 200, scaleX: 0.8, strokeWidth: 2, stroke: "#224466" });
const horizontalBefore = endpointsOf(horizontal);
assert.ok(Math.abs(dist(horizontalBefore[0], horizontalBefore[1]) - 240) < 0.01);
const startSnapshot = {
  stroke: horizontal.stroke,
  strokeWidth: horizontal.strokeWidth,
  scaleY: horizontal.scaleY,
  angle: horizontal.angle,
  height: horizontal.height,
  x1: horizontal.x1,
  y1: horizontal.y1,
  x2: horizontal.x2,
  y2: horizontal.y2,
};

const noJump = beginMobileLineEndpointDrag(horizontal, 1, 180, 200, { left: 0, top: 0, width: 794, height: 1123 });
assert.ok(noJump);
assert.equal(applyMobileLineEndpointDrag(horizontal, noJump!, 180, 200, 1), false);
assert.ok(dist(endpointsOf(horizontal)[0], horizontalBefore[0]) < 0.01);
assert.ok(dist(endpointsOf(horizontal)[1], horizontalBefore[1]) < 0.01);

dragEndpoint(horizontal, 1, 40, 0);
const horizontalLonger = endpointsOf(horizontal);
assert.ok(Math.abs(dist(horizontalLonger[0], horizontalLonger[1]) - 280) < 0.05);
assert.ok(dist(horizontalLonger[0], horizontalBefore[0]) < 0.05);
assert.equal(horizontal.stroke, startSnapshot.stroke);
assert.equal(horizontal.strokeWidth, startSnapshot.strokeWidth);
assert.equal(horizontal.scaleY, startSnapshot.scaleY);
assert.equal(horizontal.angle, startSnapshot.angle);
assert.equal(horizontal.height, 0);
assert.equal(horizontal.x1, startSnapshot.x1);
assert.equal(horizontal.x2, startSnapshot.x2);

dragEndpoint(horizontal, 1, -60, 0);
const horizontalShorter = endpointsOf(horizontal);
assert.ok(Math.abs(dist(horizontalShorter[0], horizontalShorter[1]) - 220) < 0.05);
assert.ok(dist(horizontalShorter[0], horizontalBefore[0]) < 0.05);

const horizontalLeft = makeLine({ left: 40, top: 200, scaleX: 0.8 });
const leftBefore = endpointsOf(horizontalLeft);
dragEndpoint(horizontalLeft, 0, -30, 0);
const leftAfter = endpointsOf(horizontalLeft);
assert.ok(Math.abs(dist(leftAfter[0], leftAfter[1]) - 270) < 0.05);
assert.ok(dist(leftAfter[1], leftBefore[1]) < 0.05);

const vertical = makeLine({ left: 352.98, top: 490.207, scaleX: 1.2, angle: 90, strokeWidth: 2 });
const verticalBefore = endpointsOf(vertical);
assert.ok(Math.abs(verticalBefore[0].x - verticalBefore[1].x) < 0.05);
const verticalLen = dist(verticalBefore[0], verticalBefore[1]);
const verticalAxisX = (verticalBefore[1].x - verticalBefore[0].x) / verticalLen;
const verticalAxisY = (verticalBefore[1].y - verticalBefore[0].y) / verticalLen;
dragEndpoint(vertical, 1, verticalAxisX * 50, verticalAxisY * 50);
const verticalLonger = endpointsOf(vertical);
assert.ok(Math.abs(dist(verticalLonger[0], verticalLonger[1]) - (verticalLen + 50)) < 0.08);
assert.ok(dist(verticalLonger[0], verticalBefore[0]) < 0.05);
assert.equal(vertical.angle, 90);
assert.equal(vertical.scaleY, 1);
assert.equal(vertical.strokeWidth, 2);

const verticalShortAxisX = (verticalLonger[0].x - verticalLonger[1].x) / dist(verticalLonger[0], verticalLonger[1]);
const verticalShortAxisY = (verticalLonger[0].y - verticalLonger[1].y) / dist(verticalLonger[0], verticalLonger[1]);
dragEndpoint(vertical, 0, verticalShortAxisX * -40, verticalShortAxisY * -40);
const verticalShorter = endpointsOf(vertical);
assert.ok(dist(verticalShorter[1], verticalLonger[1]) < 0.05);
assert.ok(Math.abs(dist(verticalShorter[0], verticalShorter[1]) - (dist(verticalLonger[0], verticalLonger[1]) - 40)) < 0.08);

const rotated = makeLine({ left: 100, top: 100, scaleX: 0.5, angle: 35 });
const rotatedBefore = endpointsOf(rotated);
const rotatedAxisX = (rotatedBefore[1].x - rotatedBefore[0].x) / dist(rotatedBefore[0], rotatedBefore[1]);
const rotatedAxisY = (rotatedBefore[1].y - rotatedBefore[0].y) / dist(rotatedBefore[0], rotatedBefore[1]);
dragEndpoint(rotated, 1, rotatedAxisX * 40, rotatedAxisY * 40);
const rotatedAfter = endpointsOf(rotated);
assert.ok(Math.abs(dist(rotatedAfter[0], rotatedAfter[1]) - (dist(rotatedBefore[0], rotatedBefore[1]) + 40)) < 0.08);
assert.ok(dist(rotatedAfter[0], rotatedBefore[0]) < 0.05);
assert.equal(rotated.angle, 35);
assert.equal(rotated.strokeWidth, 1);

const zoomed = makeLine({ left: 40, top: 200, scaleX: 0.8 });
const zoomBefore = endpointsOf(zoomed);
dragEndpoint(zoomed, 1, 30, 0, 1 / 0.3);
const zoomAfter = endpointsOf(zoomed);
assert.ok(Math.abs(dist(zoomAfter[0], zoomAfter[1]) - (dist(zoomBefore[0], zoomBefore[1]) + 100)) < 0.08);
assert.ok(dist(zoomAfter[0], zoomBefore[0]) < 0.05);

const minLine = makeLine({ left: 40, top: 200, scaleX: 0.2 });
const minBefore = endpointsOf(minLine);
assert.ok(dist(minBefore[0], minBefore[1]) > MOBILE_LINE_MIN_LENGTH_SCENE);
dragEndpoint(minLine, 1, -200, 0);
const minAfter = endpointsOf(minLine);
assert.ok(Math.abs(dist(minAfter[0], minAfter[1]) - MOBILE_LINE_MIN_LENGTH_SCENE) < 0.05);
assert.ok(dist(minAfter[0], minBefore[0]) < 0.05);

const shortExisting = makeLine({ left: 40, top: 200, scaleX: 12 / 300 });
const shortBefore = endpointsOf(shortExisting);
assert.ok(dist(shortBefore[0], shortBefore[1]) < MOBILE_LINE_MIN_LENGTH_SCENE);
const shortDrag = beginMobileLineEndpointDrag(shortExisting, 1, 10, 10, { left: 0, top: 0, width: 794, height: 1123 });
assert.ok(shortDrag);
assert.equal(applyMobileLineEndpointDrag(shortExisting, shortDrag!, 10, 10, 1), false);
assert.ok(Math.abs(dist(endpointsOf(shortExisting)[0], endpointsOf(shortExisting)[1]) - dist(shortBefore[0], shortBefore[1])) < 0.05);

const edge = makeLine({ left: 700, top: 200, scaleX: 0.3 });
const edgeBefore = endpointsOf(edge);
dragEndpoint(edge, 1, 200, 0, 1, { left: 0, top: 0, width: 794, height: 1123 });
const edgeAfter = endpointsOf(edge);
assert.ok(edgeAfter[1].x <= 794.01);
assert.ok(dist(edgeAfter[0], edgeBefore[0]) < 0.05);
assert.ok(edgeAfter[1].x > edgeBefore[1].x);

const grouped = makeLine({ left: 40, top: 200, scaleX: 0.8, group: { type: "group" } });
assert.equal(isStandaloneMobileLine(grouped), false);
assert.equal(beginMobileLineEndpointDrag(grouped, 1, 10, 10, null), null);
assert.equal(isStandaloneMobileLine(makeLine({ left: 40, top: 200 })), true);

const savedLine = makeLine({ left: 40, top: 200, scaleX: 0.8, stroke: "#abcdef", strokeWidth: 3 });
dragEndpoint(savedLine, 1, 36, 0);
const savedJson = savedLine.toObject();
assert.equal(savedJson.stroke, "#abcdef");
assert.equal(savedJson.strokeWidth, 3);
assert.equal(savedJson.scaleY, 1);
assert.equal(savedJson.angle, 0);
assert.equal(savedJson.height, 0);
const reloaded = new Line([savedJson.x1, savedJson.y1, savedJson.x2, savedJson.y2], savedJson as any);
reloaded.setCoords();
const savedEndpoints = endpointsOf(savedLine);
const reloadedEndpoints = endpointsOf(reloaded);
assert.ok(dist(savedEndpoints[0], reloadedEndpoints[0]) < 0.05);
assert.ok(dist(savedEndpoints[1], reloadedEndpoints[1]) < 0.05);

const snapshot = serializeCanvasForSave({
  toObject: () => ({ version: "6.9.1", objects: [savedJson] }),
} as any);
assert.equal(snapshot.objects[0].strokeWidth, 3);
assert.equal(snapshot.objects[0].stroke, "#abcdef");
assert.ok(Math.abs(Number(snapshot.objects[0].scaleX) - Number(savedJson.scaleX)) < 1e-9);

const hitLine = makeLine({ left: 40, top: 200, scaleX: 1 });
const hitCanvas: any = {
  viewportTransform: [0.3, 0, 0, 0.3, 0, 0],
  upperCanvasEl: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 520 }) },
  getWidth: () => 390,
  getHeight: () => 520,
  getObjects: () => [hitLine],
  _resetTransformEventData() {},
  findTarget: () => undefined,
};
const near = { x: 190 * 0.3, y: 200.5 * 0.3 };
assert.equal(findEditableTargetAtContainerPoint(hitCanvas, {} as HTMLElement, near.x, near.y + 12)?.object, hitLine);

const utils = readFileSync(path.join(__dirname, "mobileEditorUtils.ts"), "utf8");
assert.match(utils, /if \(type === "line"\) return "none"/);
assert.match(utils, /MOBILE_LINE_HIT_TOLERANCE_PX = 18/);
assert.match(utils, /MOBILE_LINE_FRAME_MIN_PX = 8/);
assert.match(utils, /MOBILE_LINE_MIN_LENGTH_SCENE = 16/);
assert.match(utils, /applyMobileLineSceneLength/);
assert.doesNotMatch(utils, /line\.set\?\.\(\{[^}]*x1/);
assert.match(utils, /toObject\(\[\.\.\.FABRIC_JSON_PROPS\]\)/);

const hook = readFileSync(path.join(__dirname, "../../components/editor/mobile/useMobileFabricEditor.ts"), "utf8");
assert.match(hook, /canMoveSelectedMobileObject\(selected\)/);
assert.match(hook, /clampMobileObjectToPage\(obj, gesturePageRectRef\.current\)/);
assert.match(hook, /\(point\.x - gesture\.lastX\) \/ zoom/);
assert.match(hook, /setSelectionResizable\(elementResizeMode\(obj\) !== "none"\)/);
assert.match(hook, /beginMobileLineEndpointDrag/);
assert.match(hook, /applyMobileLineEndpointDrag/);
assert.match(hook, /isStandaloneMobileLine\(selected\)/);
assert.match(hook, /markUnsaved\(\)/);
assert.match(hook, /1 \/ \(\(viewStateRef\.current\.zoom \|\| 1\) \* \(cssScale \|\| 1\)\)/);
const lineResizeStart = hook.indexOf("const resizeLineByEndpoint");
const lineResizeEnd = hook.indexOf("const resizeSelectionByCorner", lineResizeStart);
assert.ok(lineResizeStart > 0 && lineResizeEnd > lineResizeStart);
const lineResizeSource = hook.slice(lineResizeStart, lineResizeEnd);
assert.match(lineResizeSource, /applyMobileLineEndpointDrag/);
assert.doesNotMatch(lineResizeSource, /constrainMobileResizeToPage/);
assert.doesNotMatch(lineResizeSource, /clampMobileObjectToPage/);

const shell = readFileSync(path.join(__dirname, "../../components/editor/mobile/MobileEditorShell.tsx"), "utf8");
assert.match(shell, /data-slb-line-endpoint="true"/);
assert.match(shell, /data-slb-canvas-control="true"/);
assert.match(shell, /touchAction: "none"/);
assert.match(shell, /onPointerCancel=\{\(event\) => onLineEndpointResize/);
assert.match(shell, /aria-label=\{endpoint === 0 \? "Resize line start" : "Resize line end"\}/);
assert.match(shell, /editor\.selectionLineEndpoints/);
assert.match(shell, /showHandles=\{editor\.selectionResizable/);

const exportSource = readFileSync(path.join(__dirname, "mobileExportFabric.browser.ts"), "utf8");
assert.doesNotMatch(exportSource, /MOBILE_LINE_MIN_LENGTH_SCENE/);
assert.doesNotMatch(exportSource, /applyMobileLineEndpointDrag/);

const desktop = readFileSync(path.join(__dirname, "../../components/editor/useFabricEditor.ts"), "utf8");
assert.doesNotMatch(desktop, /applyMobileLineEndpointDrag/);
assert.doesNotMatch(desktop, /MOBILE_LINE_MIN_LENGTH_SCENE/);

console.log("mobileLineLength.verify: PASS");
