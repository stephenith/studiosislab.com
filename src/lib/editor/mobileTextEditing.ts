/** Wait for iOS/Android keyboard and native picker transitions before treating a close as Done. */
export const MOBILE_KEYBOARD_DISMISS_SETTLE_MS = 320;

export function isMobileTextFormattingFocus(target: EventTarget | null | undefined): boolean {
  if (!target || typeof (target as Element).closest !== "function") return false;
  return Boolean((target as Element).closest("[data-slb-text-formatting]"));
}

export function shouldShowMobileEditorDock(textEditing: boolean): boolean {
  return !textEditing;
}

export function shouldFinishMobileTextEditingAfterKeyboardDismiss(input: {
  textEditing: boolean;
  keyboardOpen: boolean;
  keyboardWasOpen: boolean;
  formattingFocused: boolean;
}): boolean {
  return Boolean(
    input.textEditing && input.keyboardWasOpen && !input.keyboardOpen && !input.formattingFocused
  );
}
