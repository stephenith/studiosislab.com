import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  canMoveSelectedMobileObject,
  isMobileTextDoubleTap,
  MOBILE_TEXT_DOUBLE_TAP_MS,
  shouldEnterMobileTextEditing,
} from "./mobileTextGesture";
import { elementResizeMode, MOBILE_TAP_MOVE_THRESHOLD_PX } from "./mobileEditorUtils";

const textA = { id: "a" };
const textB = { id: "b" };
const first = { object: textA, time: 1000, x: 40, y: 80 };

assert.equal(MOBILE_TEXT_DOUBLE_TAP_MS, 350);
assert.equal(MOBILE_TAP_MOVE_THRESHOLD_PX, 18);

assert.equal(
  isMobileTextDoubleTap(first, { object: textA, time: 1000 + 350, x: 40, y: 80 }),
  true
);
assert.equal(
  isMobileTextDoubleTap(first, { object: textA, time: 1000 + 351, x: 40, y: 80 }),
  false
);
assert.equal(
  isMobileTextDoubleTap(first, { object: textA, time: 1200, x: 40 + 18, y: 80 }),
  true
);
assert.equal(
  isMobileTextDoubleTap(first, { object: textA, time: 1200, x: 40 + 19, y: 80 }),
  false
);
assert.equal(
  isMobileTextDoubleTap(first, { object: textB, time: 1200, x: 40, y: 80 }),
  false
);
assert.equal(isMobileTextDoubleTap(null, first), false);

assert.equal(shouldEnterMobileTextEditing({ alreadyEditing: false, doubleTap: false }), false);
assert.equal(shouldEnterMobileTextEditing({ alreadyEditing: false, doubleTap: true }), true);
assert.equal(shouldEnterMobileTextEditing({ alreadyEditing: true, doubleTap: false }), true);

assert.equal(canMoveSelectedMobileObject({ isEditing: false }), true);
assert.equal(canMoveSelectedMobileObject({ isEditing: true }), false);
assert.equal(canMoveSelectedMobileObject(null), false);

assert.equal(elementResizeMode({ type: "textbox", text: "Headline", width: 200, height: 40 }), "text");

const hook = readFileSync(
  path.join(__dirname, "../../components/editor/mobile/useMobileFabricEditor.ts"),
  "utf8"
);
const textBranch = hook.slice(hook.indexOf('hit?.type === "text"'), hook.indexOf('hit?.type === "object"'));
assert.equal(textBranch.includes("shouldEnterMobileTextEditing("), true);
assert.equal(textBranch.includes("isMobileTextDoubleTap("), true);
assert.equal(textBranch.includes("focusCanvasText("), true);
assert.match(textBranch, /if \(enterEditing\) \{[\s\S]*focusCanvasText\(/);
assert.equal(textBranch.includes("discardActiveObject"), true);

assert.equal(hook.includes("finishTextEditing"), true);
const finishStart = hook.indexOf("const finishTextEditing = useCallback");
const finishEnd = hook.indexOf("const clearSelection = useCallback");
const finishBody = hook.slice(finishStart, finishEnd);
assert.equal(finishBody.includes("discardActiveObject"), true);
assert.equal(finishBody.includes("selectObject(null"), false);
assert.equal(finishBody.includes("hiddenTextarea") || finishBody.includes("exitCanvasText"), true);
assert.match(hook, /const clearSelection = useCallback\(\(\) => \{[\s\S]*selectObject\(null, null\)/);
assert.equal(textBranch.includes("hit.object.selected = false"), true);
assert.equal(textBranch.includes("event.preventDefault()"), true);
assert.match(hook, /const addTextBox = useCallback\(\(\) => \{[\s\S]*focusCanvasText\(canvas, obj\)/);
assert.match(hook, /const updateSelectedText = useCallback\([\s\S]*selectedTextRef\.current/);
assert.match(hook, /canMoveSelectedMobileObject\(selected\)/);
assert.match(hook, /clampMobileObjectToPage\(obj, gesturePageRectRef\.current\)/);
assert.match(hook, /\(point\.x - gesture\.lastX\) \/ zoom/);

const shell = readFileSync(
  path.join(__dirname, "../../components/editor/mobile/MobileEditorShell.tsx"),
  "utf8"
);
assert.equal(shell.includes("onClose={editor.finishTextEditing}"), false);
assert.equal(shell.includes("onClose={editor.clearSelection}"), false);
assert.equal(shell.includes('aria-label="Done text editing"'), false);
assert.equal(shell.includes("finishTextEditingRef.current()"), true);
assert.match(
  hook,
  /hit\?\.type === "object"[\s\S]*else \{[\s\S]*selectObject\(null, null\);[\s\S]*setTextStyle\(null\);/
);
assert.match(shell, /data-slb-resize-handle="true"/);

console.log("mobileTextGesture.verify: PASS");
