import { MOBILE_TAP_MOVE_THRESHOLD_PX } from "./mobileEditorUtils";

/** Second tap must land within this window to enter text editing. */
export const MOBILE_TEXT_DOUBLE_TAP_MS = 350;

export type MobileTextTapRecord = {
  object: unknown;
  time: number;
  x: number;
  y: number;
};

export function isMobileTextDoubleTap(
  previous: MobileTextTapRecord | null | undefined,
  next: MobileTextTapRecord,
  maxIntervalMs = MOBILE_TEXT_DOUBLE_TAP_MS,
  maxDistancePx = MOBILE_TAP_MOVE_THRESHOLD_PX
): boolean {
  if (!previous || previous.object !== next.object) return false;
  const elapsed = next.time - previous.time;
  if (!(elapsed >= 0) || elapsed > maxIntervalMs) return false;
  return Math.hypot(next.x - previous.x, next.y - previous.y) <= maxDistancePx;
}

export function shouldEnterMobileTextEditing(input: {
  alreadyEditing: boolean;
  doubleTap: boolean;
}): boolean {
  return Boolean(input.alreadyEditing || input.doubleTap);
}

export function canMoveSelectedMobileObject(selected: { isEditing?: boolean } | null | undefined): boolean {
  return Boolean(selected) && !selected?.isEditing;
}
