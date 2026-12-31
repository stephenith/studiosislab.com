import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const shell = readFileSync(
  path.join(__dirname, "../../components/editor/mobile/MobileEditorShell.tsx"),
  "utf8"
);
const panel = shell.slice(shell.indexOf("function TextStyleBar"), shell.indexOf("const RESIZE_CORNERS"));
const row1 = panel.slice(panel.indexOf('data-slb-text-toolbar-row="1"'), panel.indexOf('data-slb-text-toolbar-row="2"'));
const row2 = panel.slice(panel.indexOf('data-slb-text-toolbar-row="2"'));

assert.equal(panel.includes('data-slb-text-toolbar-row="1"'), true);
assert.equal(panel.includes('data-slb-text-toolbar-row="2"'), true);
assert.equal(panel.includes('data-slb-text-toolbar-row="3"'), false);
assert.equal(row1.includes('aria-label="Font family"'), true);
assert.equal(row1.includes('aria-label="Font size"'), true);
assert.equal(row1.includes('aria-label="Text color"'), true);
assert.equal(row1.includes("overflow-x-auto"), false);
assert.equal(row1.includes("Close text editing"), false);
assert.equal(row2.includes('aria-label="Text color"'), false);
assert.equal(row2.includes("overflow-x-auto"), true);
assert.equal(row2.includes('aria-label="Bold"'), true);
assert.equal(row2.includes('aria-label="Italic"'), true);
assert.equal(row2.includes('aria-label="Underline"'), true);
assert.equal(row2.includes('aria-label="Text alignment"'), true);
assert.equal(row2.includes('aria-label="Font weight"'), true);
assert.equal(row2.includes('aria-label="Done text editing"'), false);
assert.equal(panel.includes(">Done<"), false);
assert.equal(panel.includes("onClose"), false);
assert.equal(shell.includes("onClose={editor.finishTextEditing}"), false);
assert.equal(shell.includes("finishTextEditingRef.current()"), true);
assert.equal(shell.includes("shouldFinishMobileTextEditingAfterKeyboardDismiss"), true);

assert.equal(panel.includes("createPortal"), true);
assert.equal(panel.includes("document.body"), true);
assert.equal(panel.includes("absolute bottom-full"), false);
assert.equal(panel.includes('data-slb-text-color-palette="true"'), true);
assert.equal(panel.includes("placeMobileTextColorPalette"), true);
assert.equal(panel.includes("visualViewport"), true);
assert.equal(panel.includes('type="color"'), true);
assert.equal(panel.includes('aria-label="Custom text color"'), true);
assert.equal(panel.includes("onChange({ fill: color })"), true);
assert.equal(panel.includes("setPaletteOpen((open) => !open)"), true);
assert.equal(shell.includes('const COLORS = ["#111827", "#374151", "#7C3AED", "#1d4ed8", "#b91c1c", "#15803d"]'), true);
assert.equal(shell.includes("shouldShowMobileEditorDock(editor.textEditing)"), true);
assert.equal(shell.includes("data-slb-text-formatting"), true);

const hook = readFileSync(
  path.join(__dirname, "../../components/editor/mobile/useMobileFabricEditor.ts"),
  "utf8"
);
assert.equal(hook.includes("applyMobileTextStyle(obj, nextProps)"), true);
assert.equal(hook.includes("editingObjectRef.current || selectedTextRef.current"), true);
assert.match(hook, /const finishTextEditing = useCallback\(\(\) => \{[\s\S]*setTextEditing\(false\)/);
const finishStart = hook.indexOf("const finishTextEditing = useCallback");
const finishEnd = hook.indexOf("const clearSelection = useCallback");
assert.equal(hook.slice(finishStart, finishEnd).includes("selectObject(null"), false);

const gesture = readFileSync(path.join(__dirname, "mobileTextGesture.ts"), "utf8");
assert.equal(gesture.includes("MOBILE_TEXT_DOUBLE_TAP_MS"), true);
assert.equal(gesture.includes("canMoveSelectedMobileObject"), true);

console.log("mobileTextColor.verify: PASS");
