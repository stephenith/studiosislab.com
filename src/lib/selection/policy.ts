/**
 * Shared selection-handle policy. Text boxes resize from the side handles.
 * Vertical glyph stretching stays off. Rotation is a host choice.
 */

export function applySharedTextPolicy(obj: { type?: string; lockScalingY?: boolean; lockUniScaling?: boolean; setControlsVisibility?: (flags: Record<string, boolean>) => void; setCoords?: () => void } | null, options: { rotation: boolean }) {
  if (!obj) return;
  const type = String(obj.type || "").toLowerCase();
  if (type !== "textbox" && type !== "rect") return;
  obj.lockScalingY = true;
  obj.lockUniScaling = false;
  obj.setControlsVisibility?.({
    mt: false,
    mb: false,
    tl: false,
    tr: false,
    bl: false,
    br: false,
    ml: true,
    mr: true,
    mtr: options.rotation,
  });
  obj.setCoords?.();
}

export function applySharedImagePolicy(obj: { lockUniScaling?: boolean; lockRotation?: boolean; setControlsVisibility?: (flags: Record<string, boolean>) => void; setCoords?: () => void } | null, options: { rotation: boolean }) {
  if (!obj) return;
  obj.lockUniScaling = true;
  obj.lockRotation = !options.rotation;
  obj.setControlsVisibility?.({
    mt: true,
    mb: true,
    tl: true,
    tr: true,
    bl: true,
    br: true,
    ml: true,
    mr: true,
    mtr: options.rotation,
  });
  obj.setCoords?.();
}

export const selectionCanvasDefaults = {
  backgroundColor: "transparent",
  selection: true,
  preserveObjectStacking: true,
  selectionColor: "rgba(59, 130, 246, 0.2)",
  selectionBorderColor: "rgba(59, 130, 246, 0.8)",
  selectionLineWidth: 2,
} as const;
