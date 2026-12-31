/**
 * Phone thin-line selection.
 * Run: npx tsx src/lib/editor/mobileLineHit.verify.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Line } from "fabric";
import {
  clampMobileObjectToPage,
  distancePointToSegment,
  elementResizeMode,
  findEditableTargetAtContainerPoint,
  MOBILE_LINE_FRAME_MIN_PX,
  MOBILE_LINE_HIT_TOLERANCE_PX,
  selectionFrameForObject,
  serializeCanvasForSave,
} from "./mobileEditorUtils";

assert.equal(MOBILE_LINE_HIT_TOLERANCE_PX, 18);
assert.equal(MOBILE_LINE_FRAME_MIN_PX, 8);
assert.equal(distancePointToSegment({ x: 10, y: 4 }, { x: 0, y: 0 }, { x: 20, y: 0 }), 4);

type FakeLine = {
  type: "line";
  visible: boolean;
  evented: boolean;
  strokeWidth: number;
  group?: FakeGroup | null;
  calcLinePoints: () => { x1: number; y1: number; x2: number; y2: number };
  calcTransformMatrix: () => number[];
  setCoords: () => void;
  aCoords?: { tl: { x: number; y: number }; tr: { x: number; y: number }; bl: { x: number; y: number }; br: { x: number; y: number } };
  oCoords?: { tl: { x: number; y: number }; tr: { x: number; y: number }; bl: { x: number; y: number }; br: { x: number; y: number } };
};

type FakeGroup = {
  type: "group";
  group?: null;
  _objects: FakeLine[];
  getObjects: () => FakeLine[];
};

function fakeLine(input: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  strokeWidth?: number;
  group?: FakeGroup | null;
  evented?: boolean;
  visible?: boolean;
}): FakeLine {
  const cx = (input.x1 + input.x2) / 2;
  const cy = (input.y1 + input.y2) / 2;
  return {
    type: "line",
    visible: input.visible !== false,
    evented: input.evented !== false,
    strokeWidth: input.strokeWidth ?? 1,
    group: input.group || null,
    calcLinePoints: () => ({
      x1: input.x1 - cx,
      y1: input.y1 - cy,
      x2: input.x2 - cx,
      y2: input.y2 - cy,
    }),
    calcTransformMatrix: () => [1, 0, 0, 1, cx, cy],
    setCoords() {
      /* endpoints come from the transform helpers */
    },
  };
}

function fakeCanvas(input: {
  objects: any[];
  zoom: number;
  panX?: number;
  panY?: number;
  hit?: any;
  width?: number;
  height?: number;
}) {
  const width = input.width ?? 390;
  const height = input.height ?? 520;
  const canvas: any = {
    viewportTransform: [input.zoom, 0, 0, input.zoom, input.panX ?? 0, input.panY ?? 0],
    upperCanvasEl: {
      getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
    },
    getWidth: () => width,
    getHeight: () => height,
    getObjects: () => input.objects,
    _resetTransformEventData() {
      /* Fabric pointer cache */
    },
    findTarget: () => input.hit,
  };
  return canvas;
}

function sceneToClient(x: number, y: number, zoom: number, panX = 0, panY = 0) {
  return { x: x * zoom + panX, y: y * zoom + panY };
}

const container = {} as HTMLElement;
const horizontal = fakeLine({ x1: 40, y1: 200, x2: 340, y2: 200, strokeWidth: 1 });
const thick = fakeLine({ x1: 40, y1: 260, x2: 340, y2: 260, strokeWidth: 2 });
const vertical = fakeLine({ x1: 80, y1: 80, x2: 80, y2: 280, strokeWidth: 1 });
const rotated = fakeLine({ x1: 120, y1: 320, x2: 220, y2: 380, strokeWidth: 1 });

for (const zoom of [0.3, 1.2]) {
  const horizontalCanvas = fakeCanvas({ objects: [horizontal], zoom, panX: 12, panY: 18 });
  const nearH = sceneToClient(190, 200, zoom, 12, 18);
  const hitH = findEditableTargetAtContainerPoint(horizontalCanvas, container, nearH.x, nearH.y + 12);
  assert.equal(hitH?.type, "object");
  assert.equal(hitH?.object, horizontal);
  assert.equal(findEditableTargetAtContainerPoint(horizontalCanvas, container, nearH.x, nearH.y + 28), null);

  const thickCanvas = fakeCanvas({ objects: [thick], zoom, panX: 12, panY: 18 });
  const nearThick = sceneToClient(190, 260, zoom, 12, 18);
  assert.equal(findEditableTargetAtContainerPoint(thickCanvas, container, nearThick.x, nearThick.y - 10)?.object, thick);

  const verticalCanvas = fakeCanvas({ objects: [vertical], zoom, panX: 12, panY: 18 });
  const nearV = sceneToClient(80, 180, zoom, 12, 18);
  assert.equal(findEditableTargetAtContainerPoint(verticalCanvas, container, nearV.x + 11, nearV.y)?.object, vertical);

  const rotatedCanvas = fakeCanvas({ objects: [rotated], zoom, panX: 12, panY: 18 });
  const midR = sceneToClient(170, 350, zoom, 12, 18);
  assert.equal(findEditableTargetAtContainerPoint(rotatedCanvas, container, midR.x, midR.y + 9)?.object, rotated);
}

const lower = fakeLine({ x1: 40, y1: 200, x2: 340, y2: 200 });
const upper = fakeLine({ x1: 40, y1: 214, x2: 340, y2: 214 });
const two = fakeCanvas({ objects: [lower, upper], zoom: 1, panX: 0, panY: 0 });
assert.equal(findEditableTargetAtContainerPoint(two, container, 180, 203)?.object, lower);
assert.equal(findEditableTargetAtContainerPoint(two, container, 180, 211)?.object, upper);
assert.equal(findEditableTargetAtContainerPoint(two, container, 180, 207)?.object, upper);

const text = { type: "textbox", text: "Contact", evented: true };
const textCanvas = fakeCanvas({ objects: [horizontal, text], zoom: 0.3, hit: text });
const textHit = findEditableTargetAtContainerPoint(textCanvas, container, 80, 70);
assert.equal(textHit?.type, "text");
assert.equal(textHit?.object, text);

const fabricLineHit = fakeCanvas({ objects: [horizontal], zoom: 0.3, hit: horizontal });
assert.equal(findEditableTargetAtContainerPoint(fabricLineHit, container, 10, 10)?.object, horizontal);

const group: FakeGroup = {
  type: "group",
  group: null,
  _objects: [],
  getObjects() {
    return this._objects;
  },
};
const groupedLine = fakeLine({ x1: 50, y1: 90, x2: 250, y2: 90, group });
group._objects = [groupedLine];
const groupedCanvas = fakeCanvas({ objects: [group], zoom: 1 });
const groupedHit = findEditableTargetAtContainerPoint(groupedCanvas, container, 140, 100);
assert.equal(groupedHit?.type, "object");
assert.equal(groupedHit?.object, group);

const hidden = fakeLine({ x1: 40, y1: 200, x2: 340, y2: 200, visible: false });
assert.equal(findEditableTargetAtContainerPoint(fakeCanvas({ objects: [hidden], zoom: 1 }), container, 180, 208), null);

const thinHorizontalFrame = selectionFrameForObject({
  type: "line",
  oCoords: { tl: { x: 20, y: 40 }, tr: { x: 180, y: 40 }, bl: { x: 20, y: 40.3 }, br: { x: 180, y: 40.3 } },
  setCoords() {
    /* frame uses supplied oCoords */
  },
});
assert.ok(thinHorizontalFrame);
assert.equal(thinHorizontalFrame!.width, 160);
assert.equal(thinHorizontalFrame!.height, MOBILE_LINE_FRAME_MIN_PX);
assert.ok(Math.abs(thinHorizontalFrame!.top + thinHorizontalFrame!.height / 2 - 40.15) < 0.001);

const thinVerticalFrame = selectionFrameForObject({
  type: "Line",
  oCoords: { tl: { x: 50, y: 10 }, tr: { x: 50.4, y: 10 }, bl: { x: 50, y: 140 }, br: { x: 50.4, y: 140 } },
  setCoords() {
    /* frame uses supplied oCoords */
  },
});
assert.ok(thinVerticalFrame);
assert.equal(thinVerticalFrame!.width, MOBILE_LINE_FRAME_MIN_PX);
assert.equal(thinVerticalFrame!.height, 130);

assert.equal(
  selectionFrameForObject({
    type: "textbox",
    oCoords: { tl: { x: 0, y: 0 }, tr: { x: 40, y: 0 }, bl: { x: 0, y: 0.4 }, br: { x: 40, y: 0.4 } },
    setCoords() {
      /* ordinary thin boxes stay rejected */
    },
  }),
  null
);

const ordinary = selectionFrameForObject({
  type: "rect",
  oCoords: { tl: { x: 8, y: 9 }, tr: { x: 48, y: 9 }, bl: { x: 8, y: 39 }, br: { x: 48, y: 39 } },
  setCoords() {
    /* ordinary frames stay exact */
  },
});
assert.deepEqual(ordinary, { left: 8, top: 9, width: 40, height: 30 });

assert.equal(elementResizeMode({ type: "line", width: 300, height: 0 }), "none");
assert.equal(elementResizeMode({ type: "rect", width: 80, height: 40 }), "free");
assert.equal(elementResizeMode({ type: "textbox", text: "Headline", width: 200, height: 40 }), "text");
assert.equal(elementResizeMode({ type: "image", width: 120, height: 80 }), "uniform");

const moved = {
  type: "line",
  left: 180,
  top: 10,
  width: 40,
  height: 0,
  scaleX: 1,
  scaleY: 1,
  aCoords: { tl: { x: 180, y: 9.5 }, tr: { x: 220, y: 9.5 }, bl: { x: 180, y: 10.5 }, br: { x: 220, y: 10.5 } },
  set(patch: Record<string, number>) {
    Object.assign(moved, patch);
  },
  setCoords() {
    moved.aCoords = {
      tl: { x: moved.left, y: moved.top - 0.5 },
      tr: { x: moved.left + 40, y: moved.top - 0.5 },
      bl: { x: moved.left, y: moved.top + 0.5 },
      br: { x: moved.left + 40, y: moved.top + 0.5 },
    };
  },
};
assert.equal(clampMobileObjectToPage(moved, { left: 0, top: 0, width: 200, height: 100 }), true);
assert.equal(moved.left, 160);

const fabricLine = new Line([-150, 0, 150, 0], {
  strokeWidth: 1,
  strokeUniform: true,
  strokeLineCap: "butt",
  left: 40,
  top: 200,
  originX: "left",
  originY: "top",
});
fabricLine.setCoords();
assert.equal(fabricLine.height, 0);
assert.ok(Math.abs((fabricLine.aCoords.br.y - fabricLine.aCoords.tl.y) - 1) < 0.01);
const fabricCanvas = fakeCanvas({ objects: [fabricLine], zoom: 0.3, panX: 0, panY: 0 });
const fabricNear = sceneToClient(190, 200.5, 0.3);
assert.equal(findEditableTargetAtContainerPoint(fabricCanvas, container, fabricNear.x, fabricNear.y + 12)?.object, fabricLine);

const snapshot = {
  version: "6.9.1",
  objects: [
    {
      type: "Line",
      left: 40,
      top: 200,
      width: 300,
      height: 0,
      strokeWidth: 1,
      x1: -150,
      y1: 0,
      x2: 150,
      y2: 0,
    },
  ],
};
const saved = serializeCanvasForSave({
  toObject: () => snapshot,
} as any);
assert.deepEqual(saved.objects[0], snapshot.objects[0]);
assert.equal("padding" in saved.objects[0], false);

const utils = readFileSync(path.join(__dirname, "mobileEditorUtils.ts"), "utf8");
assert.match(utils, /findTarget\?\.\(synthetic, false\)/);
assert.match(utils, /if \(target\) return classifyEditableTarget\(target\)/);
assert.match(utils, /findNearestMobileLineAtClientPoint/);
assert.match(utils, /MOBILE_LINE_HIT_TOLERANCE_PX = 18/);
assert.doesNotMatch(utils, /targetFindTolerance/);
assert.match(utils, /toObject\(\[\.\.\.FABRIC_JSON_PROPS\]\)/);

const hook = readFileSync(path.join(__dirname, "../../components/editor/mobile/useMobileFabricEditor.ts"), "utf8");
assert.match(hook, /canMoveSelectedMobileObject\(selected\)/);
assert.match(hook, /clampMobileObjectToPage\(obj, gesturePageRectRef\.current\)/);
assert.match(hook, /\(point\.x - gesture\.lastX\) \/ zoom/);
assert.match(hook, /setSelectionResizable\(elementResizeMode\(obj\) !== "none"\)/);
assert.match(hook, /markUnsaved\(\)/);

const exportSource = readFileSync(path.join(__dirname, "mobileExportFabric.browser.ts"), "utf8");
assert.doesNotMatch(exportSource, /MOBILE_LINE_HIT_TOLERANCE_PX/);
assert.doesNotMatch(exportSource, /MOBILE_LINE_FRAME_MIN_PX/);

const desktop = readFileSync(path.join(__dirname, "../../components/editor/useFabricEditor.ts"), "utf8");
assert.doesNotMatch(desktop, /MOBILE_LINE_HIT_TOLERANCE_PX/);
assert.doesNotMatch(desktop, /findNearestMobileLineAtClientPoint/);

console.log("mobileLineHit.verify: PASS");
