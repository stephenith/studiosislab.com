import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  isMobileTextFormattingFocus,
  MOBILE_KEYBOARD_DISMISS_SETTLE_MS,
  shouldFinishMobileTextEditingAfterKeyboardDismiss,
  shouldShowMobileEditorDock,
} from "./mobileTextEditing";

assert.equal(MOBILE_KEYBOARD_DISMISS_SETTLE_MS >= 250, true);
assert.equal(shouldShowMobileEditorDock(false), true);
assert.equal(shouldShowMobileEditorDock(true), false);

assert.equal(
  shouldFinishMobileTextEditingAfterKeyboardDismiss({
    textEditing: false,
    keyboardOpen: false,
    keyboardWasOpen: true,
    formattingFocused: false,
  }),
  false
);
assert.equal(
  shouldFinishMobileTextEditingAfterKeyboardDismiss({
    textEditing: true,
    keyboardOpen: true,
    keyboardWasOpen: true,
    formattingFocused: false,
  }),
  false
);
assert.equal(
  shouldFinishMobileTextEditingAfterKeyboardDismiss({
    textEditing: true,
    keyboardOpen: false,
    keyboardWasOpen: false,
    formattingFocused: false,
  }),
  false
);
assert.equal(
  shouldFinishMobileTextEditingAfterKeyboardDismiss({
    textEditing: true,
    keyboardOpen: false,
    keyboardWasOpen: true,
    formattingFocused: true,
  }),
  false
);
assert.equal(
  shouldFinishMobileTextEditingAfterKeyboardDismiss({
    textEditing: true,
    keyboardOpen: false,
    keyboardWasOpen: true,
    formattingFocused: false,
  }),
  true
);

assert.equal(isMobileTextFormattingFocus(null), false);

const shell = readFileSync(
  path.join(__dirname, "../../components/editor/mobile/MobileEditorShell.tsx"),
  "utf8"
);
assert.equal(shell.includes("shouldShowMobileEditorDock(editor.textEditing)"), true);
assert.equal(shell.includes("{showDock ? ("), true);
assert.equal(shell.includes('aria-label="Editor tools"'), true);
assert.equal(shell.includes("data-slb-text-formatting"), true);
assert.equal(shell.includes("shouldFinishMobileTextEditingAfterKeyboardDismiss"), true);
assert.equal(shell.includes("editor.finishTextEditing"), true);
assert.equal(shell.includes("window.innerHeight - height > 80"), true);
assert.equal(/opacity-0[\s\S]{0,80}Editor tools/.test(shell), false);

const hook = readFileSync(
  path.join(__dirname, "../../components/editor/mobile/useMobileFabricEditor.ts"),
  "utf8"
);
assert.equal(hook.includes("const [textEditing, setTextEditing] = useState(false)"), true);
assert.equal(hook.includes('canvas.on("text:editing:entered"'), true);
assert.equal(hook.includes('canvas.on("text:editing:exited"'), true);
assert.equal(hook.includes("textEditing,"), true);
assert.equal(hook.includes("setTextEditing(Boolean(started && hit.object?.isEditing))"), true);
assert.match(hook, /const finishTextEditing = useCallback\(\(\) => \{[\s\S]*setTextEditing\(false\)/);
assert.match(hook, /const finishTextEditing = useCallback\(\(\) => \{[\s\S]*discardActiveObject/);
const finishStart = hook.indexOf("const finishTextEditing = useCallback");
const finishEnd = hook.indexOf("const clearSelection = useCallback");
assert.equal(hook.slice(finishStart, finishEnd).includes("selectObject(null"), false);

console.log("mobileTextEditing.verify: PASS");
