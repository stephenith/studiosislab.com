import { ActiveSelection, Canvas, FabricImage, Textbox } from "fabric";
import type { SelectionItem, SelectionSession, SelectionSessionOptions, SelectionToolbarChrome } from "./contract";
import { createCropController, type CropSessionState } from "./cropController";
import { applySharedImagePolicy, applySharedTextPolicy, selectionCanvasDefaults } from "./policy";
import { selectionToolbarAnchor } from "./toolbarPosition";

type AnyObject = {
  selectionId?: string;
  selectionKind?: "text" | "image";
  selectionCrop?: { x: number; y: number; width: number; height: number };
  selectionBox?: { x: number; y: number; width: number; height: number };
  type?: string;
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  scaleX?: number;
  scaleY?: number;
  text?: string;
  isEditing?: boolean;
  dirty?: boolean;
  styleKey?: string;
  selectionStart?: number;
  selectionEnd?: number;
  hiddenTextarea?: { setSelectionRange: (start: number, end: number) => void } | null;
  initDimensions?: () => void;
  set: (patch: Record<string, unknown>) => void;
  setCoords?: () => void;
  getOriginalSize?: () => { width: number; height: number };
  getBoundingRect?: (absolute?: boolean, calculate?: boolean) => { left: number; top: number; width: number; height: number };
  getObjects?: () => AnyObject[];
  isType?: (name: string) => boolean;
  on?: (name: string, handler: (event?: { target?: unknown }) => void) => void;
  off?: (name: string, handler: (event?: { target?: unknown }) => void) => void;
};

/**
 * Fabric 6.9.1 adds `(fontSize * charSpacing) / 1000` in `_getWidthOfCharSpacing`.
 * Session font size and letter spacing are both millimetres, so the ratio is the thousandths value Fabric expects.
 */
export function fabricCharSpacing(letterSpacingMm: number, fontSizeMm: number): number {
  if (!letterSpacingMm || !fontSizeMm) return 0;
  return (letterSpacingMm / fontSizeMm) * 1000;
}

class ReportText extends Textbox {
  listKind?: "bullet" | "number";
  listStart = 1;
  listIndent = 0;

  override _wrapText(lines: string[], desiredWidth: number) {
    const width = this.listIndent > 0 ? Math.max(10, desiredWidth - this.listIndent) : desiredWidth;
    return super._wrapText(lines, width);
  }

  override _getLineLeftOffset(lineIndex: number) {
    const base = super._getLineLeftOffset(lineIndex);
    if (!this.listIndent || this.textAlign === "center" || this.textAlign === "right") return base;
    return base + this.listIndent;
  }

  override _renderTextLine(
    method: "fillText" | "strokeText",
    ctx: CanvasRenderingContext2D,
    line: string[],
    left: number,
    top: number,
    lineIndex: number,
  ) {
    const map = this._styleMap?.[lineIndex];
    if (this.listKind && this.listIndent && map?.offset === 0) {
      const prefix = this.listKind === "number" ? `${this.listStart + map.line}. ` : "• ";
      ctx.save();
      ctx.font = this._getFontDeclaration();
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      if (typeof this.fill === "string") ctx.fillStyle = this.fill;
      ctx.fillText(prefix, left - this.listIndent, top);
      ctx.restore();
    }
    super._renderTextLine(method, ctx, line, left, top, lineIndex);
  }
}

function clampFraction(value: number) {
  return Math.min(1, Math.max(0, value));
}

function sceneBox(obj: AnyObject) {
  const scaleX = Number(obj.scaleX || 1);
  const scaleY = Number(obj.scaleY || 1);
  return {
    x: Number(obj.left || 0),
    y: Number(obj.top || 0),
    width: Math.max(1, Number(obj.width || 1) * scaleX),
    height: Math.max(1, Number(obj.height || 1) * scaleY),
  };
}

/** Ids of an ActiveSelection with at least two members. A text box in editing mode is not a group. */
export function selectionGroupIds(active: { type?: string; isEditing?: boolean; isType?: (name: string) => boolean; getObjects?: () => Array<{ selectionId?: string; isEditing?: boolean }> } | null | undefined): string[] | null {
  if (!active || active.isEditing) return null;
  const type = String(active.type || "").toLowerCase();
  const grouped = type === "activeselection" || active.isType?.("ActiveSelection") === true;
  if (!grouped) return null;
  const members = active.getObjects?.() || [];
  if (members.some((item) => item.isEditing)) return null;
  const ids = members.map((item) => item.selectionId).filter((id): id is string => Boolean(id));
  return ids.length >= 2 ? ids : null;
}

function publishChrome(canvas: Canvas, onChrome?: (chrome: SelectionToolbarChrome | null) => void) {
  if (!onChrome) return;
  const active = canvas.getActiveObject() as AnyObject | undefined;
  const groupIds = selectionGroupIds(active);
  const id = groupIds ? groupIds[0] : active?.selectionId;
  const kind = groupIds ? "text" : active?.selectionKind;
  if (!active || !id || !kind) {
    onChrome(null);
    return;
  }
  const bounds = groupIds ? active.getBoundingRect?.() : undefined;
  const box = bounds ? { x: bounds.left, y: bounds.top, width: bounds.width } : sceneBox(active);
  const element = canvas.getElement?.() || (canvas as Canvas & { lowerCanvasEl?: HTMLCanvasElement }).lowerCanvasEl;
  if (!element) {
    onChrome(null);
    return;
  }
  const rect = element.getBoundingClientRect();
  const zoom = canvas.getZoom?.() || 1;
  const vpt = canvas.viewportTransform || [1, 0, 0, 1, 0, 0];
  const anchor = selectionToolbarAnchor({
    objectLeft: box.x,
    objectTop: box.y,
    objectWidth: box.width,
    zoom,
    viewportX: vpt[4] || 0,
    viewportY: vpt[5] || 0,
    canvasLeft: rect.left,
    canvasTop: rect.top,
    scrollLeft: 0,
    scrollTop: 0,
  });
  onChrome({ left: anchor.left, top: anchor.top, kind, id, ...(groupIds ? { ids: groupIds } : {}) });
}

/**
 * One selection implementation for Resume and Institution Projects.
 * Pass `canvas` to adopt a Resume canvas. Pass `element` to mount the active
 * project page. Both paths use these listeners, policies, and crop controls.
 */
export function mountSelectionSession(options: SelectionSessionOptions): SelectionSession {
  const owned = !options.canvas;
  const canvas = options.canvas || new Canvas(options.element as HTMLCanvasElement, {
    ...selectionCanvasDefaults,
    width: options.width || 210,
    height: options.height || 297,
  });
  const objects = new Map<string, AnyObject>();
  let transforming = false;
  let disposed = false;
  const loading = new Set<string>();
  const localCropState: { current: CropSessionState | null } = { current: null };
  const cropStateRef = options.cropStateRef || localCropState;
  const crop = createCropController({
    getCanvas: () => canvas,
    getPageSize: () => options.getPageSize?.() || { w: options.width || 210, h: options.height || 297 },
    getActiveImage: () => {
      const active = canvas.getActiveObject() as AnyObject | undefined;
      return active?.selectionKind === "image" ? active : null;
    },
    setApplying: options.setApplying,
    stateRef: cropStateRef,
  });

  const onCreated = () => {
    options.onSelectionCreated?.();
    const active = canvas.getActiveObject() as AnyObject | undefined;
    const groupIds = selectionGroupIds(active);
    if (groupIds) options.onSelectIds?.(groupIds);
    else if (active?.selectionId) options.onSelect?.(active.selectionId);
    publishChrome(canvas, options.onChrome);
  };
  let cropOpening = false;
  const publishCropChrome = () => {
    const image = crop.bounds()?.image as AnyObject | undefined;
    if (!image?.selectionId || image.selectionKind !== "image") return;
    const box = sceneBox(image);
    const element = canvas.getElement?.() || (canvas as Canvas & { lowerCanvasEl?: HTMLCanvasElement }).lowerCanvasEl;
    if (!element) {
      options.onChrome?.(null);
      return;
    }
    const rect = element.getBoundingClientRect();
    const zoom = canvas.getZoom?.() || 1;
    const vpt = canvas.viewportTransform || [1, 0, 0, 1, 0, 0];
    const anchor = selectionToolbarAnchor({
      objectLeft: box.x,
      objectTop: box.y,
      objectWidth: box.width,
      zoom,
      viewportX: vpt[4] || 0,
      viewportY: vpt[5] || 0,
      canvasLeft: rect.left,
      canvasTop: rect.top,
      scrollLeft: 0,
      scrollTop: 0,
    });
    options.onChrome?.({ left: anchor.left, top: anchor.top, kind: "image", id: image.selectionId });
  };
  const onUpdated = () => {
    if (owned && (cropOpening || crop.active())) {
      publishCropChrome();
      return;
    }
    options.onSelectionUpdated?.();
    const active = canvas.getActiveObject() as AnyObject | undefined;
    const groupIds = selectionGroupIds(active);
    if (groupIds) options.onSelectIds?.(groupIds);
    else {
      options.onSelectIds?.(null);
      options.onSelect?.(active?.selectionId || null);
    }
    publishChrome(canvas, options.onChrome);
  };
  let missed: { x: number; y: number } | null = null;
  const onPointerDown = (event: { target?: unknown; e?: Event }) => {
    if (event.target || !event.e) {
      missed = null;
      return;
    }
    const point = canvas.getScenePoint(event.e as never);
    missed = { x: point.x, y: point.y };
  };
  const onCleared = () => {
    if (owned && cropOpening) return;
    if (owned && crop.active()) {
      crop.end(false);
      options.onCropping?.(false);
    }
    if (owned && missed && options.onMiss?.(missed)) {
      missed = null;
      options.onChrome?.(null);
      return;
    }
    missed = null;
    options.onSelectionCleared?.();
    if (owned) {
      options.onSelectIds?.(null);
      options.onSelect?.(null);
      options.onChrome?.(null);
    }
  };
  const onRotating = () => options.onRotating?.();
  const onModified = (event?: { target?: unknown }) => {
    transforming = false;
    const target = event?.target as AnyObject | undefined;
    if (crop.active()) return;
    options.onModified?.(event || {});
    if (target?.selectionId && target.selectionKind) {
      const next = sceneBox(target);
      const previous = target.selectionBox;
      const heightMoved = target.selectionKind === "image" && (!previous || Math.abs(previous.height - next.height) > 0.2);
      const moved = !previous || Math.abs(previous.x - next.x) > 0.2 || Math.abs(previous.y - next.y) > 0.2 || Math.abs(previous.width - next.width) > 0.2 || heightMoved;
      if (moved) {
        target.selectionBox = next;
        options.onTransform?.({ id: target.selectionId, ...next });
      }
    }
    publishChrome(canvas, options.onChrome);
  };
  const onMoving = () => {
    transforming = true;
    if (owned && crop.active()) {
      publishCropChrome();
      return;
    }
    publishChrome(canvas, options.onChrome);
  };
  const onTextChanged = () => {
    const active = canvas.getActiveObject() as AnyObject | undefined;
    if (!active?.selectionId || active.selectionKind !== "text") return;
    options.onText?.({ id: active.selectionId, text: String(active.text || "") });
  };

  canvas.on("mouse:down", onPointerDown as (event: { target?: unknown }) => void);
  canvas.on("selection:created", onCreated);
  canvas.on("selection:updated", onUpdated);
  canvas.on("selection:cleared", onCleared);
  canvas.on("object:rotating", onRotating);
  canvas.on("object:modified", onModified as (event: { target?: unknown }) => void);
  canvas.on("object:moving", onMoving);
  canvas.on("object:scaling", onMoving);
  canvas.on("text:changed", onTextChanged);

  function styleText(obj: AnyObject, item: SelectionItem) {
    const text = item.text;
    if (!text) return;
    const live = Boolean(obj.isEditing);
    const manual = text.align === "justify" ? 0 : text.letterSpacingMm || 0;
    const indent = text.list?.indentMm || 0;
    const width = Math.max(8, item.width + indent);
    const key = [
      text.fontSize,
      text.fontFamily,
      text.fontWeight,
      text.fontStyle,
      text.underline ? 1 : 0,
      text.align || "left",
      text.fill || "#141414",
      text.opacity ?? 1,
      text.lineHeight || 1.35,
      manual,
      text.list?.kind || "",
      text.list?.start ?? 1,
      indent,
      width,
      live ? "" : `${item.x}|${item.y}|${text.value}`,
    ].join("\u001f");
    const diverged = live && obj.text !== text.value;
    if (obj.styleKey !== key || diverged) {
      const start = obj.selectionStart;
      const end = obj.selectionEnd;
      const box = obj as ReportText;
      box.listKind = text.list?.kind;
      box.listStart = text.list?.start ?? 1;
      box.listIndent = indent;
      const patch: Record<string, unknown> = {
        fontSize: text.fontSize,
        fontFamily: text.fontFamily,
        fontWeight: text.fontWeight,
        fontStyle: text.fontStyle,
        underline: Boolean(text.underline),
        textAlign: text.align || "left",
        fill: text.fill || "#141414",
        opacity: text.opacity ?? 1,
        lineHeight: text.lineHeight || 1.35,
        charSpacing: fabricCharSpacing(manual, text.fontSize || 1),
        width,
      };
      if (!live || diverged) {
        patch.text = text.value;
        if (!live) {
          patch.left = item.x;
          patch.top = item.y;
        }
      }
      obj.set(patch);
      if (live && typeof start === "number" && typeof end === "number") {
        obj.selectionStart = start;
        obj.selectionEnd = end;
        obj.hiddenTextarea?.setSelectionRange(start, end);
      }
      obj.styleKey = key;
      obj.dirty = true;
    }
    applySharedTextPolicy(obj, { rotation: Boolean(item.rotation) && options.allowTextRotation });
    obj.selectionBox = {
      x: live ? Number(obj.left ?? item.x) : item.x,
      y: live ? Number(obj.top ?? item.y) : item.y,
      width,
      height: item.height,
    };
    obj.setCoords?.();
  }

  async function ensure(item: SelectionItem) {
    let obj = objects.get(item.id);
    if (item.kind === "text") {
      if (!obj) {
        const created = new ReportText(item.text?.value || "", {
          left: item.x,
          top: item.y,
          width: Math.max(8, item.width),
          originX: "left",
          originY: "top",
          objectCaching: false,
        });
        created.editable = options.canEdit;
        obj = created as unknown as AnyObject;
        obj.selectionId = item.id;
        obj.selectionKind = "text";
        canvas.add(obj as never);
        objects.set(item.id, obj);
      }
      if (!transforming) styleText(obj, item);
      return;
    }
    const source = item.image;
    if (!source?.src) return;
    if (!obj) {
      if (loading.has(item.id)) return;
      loading.add(item.id);
      const loaded = await FabricImage.fromURL(source.src, { crossOrigin: "anonymous" });
      loading.delete(item.id);
      if (disposed || objects.has(item.id)) return;
      obj = loaded as unknown as AnyObject;
      obj.selectionId = item.id;
      obj.selectionKind = "image";
      canvas.add(obj as never);
      objects.set(item.id, obj);
    }
    if (transforming || crop.active()) return;
    const original = obj.getOriginalSize?.();
    const naturalW = Math.max(1, Number(original?.width || obj.width || 1));
    const naturalH = Math.max(1, Number(original?.height || obj.height || 1));
    const cropBox = source.crop && source.crop.width > 0 && source.crop.height > 0 ? source.crop : { x: 0, y: 0, width: 1, height: 1 };
    const cropW = Math.max(1, cropBox.width * naturalW);
    const cropH = Math.max(1, cropBox.height * naturalH);
    const scale = croppedSourceScale({ width: item.width, height: item.height }, cropBox, { width: naturalW, height: naturalH });
    obj.selectionCrop = cropBox;
    obj.set({
      left: item.x,
      top: item.y,
      originX: "left",
      originY: "top",
      cropX: cropBox.x * naturalW,
      cropY: cropBox.y * naturalH,
      width: cropW,
      height: cropH,
      scaleX: scale.scaleX,
      scaleY: scale.scaleY,
      opacity: source.opacity ?? 1,
      lockRotation: true,
    });
    applySharedImagePolicy(obj, { rotation: false });
    obj.selectionBox = { x: item.x, y: item.y, width: item.width, height: item.height };
    obj.setCoords?.();
  }

  function update(items: SelectionItem[]) {
    if (owned) {
      const ids = new Set(items.map((item) => item.id));
      for (const [id, obj] of objects) {
        if (!ids.has(id)) {
          canvas.remove(obj as never);
          objects.delete(id);
        }
      }
      const pending = items.map((item) => ensure(item));
      if (!transforming) canvas.requestRenderAll();
      void Promise.all(pending).then(() => {
        if (!transforming) canvas.requestRenderAll();
        if (crop.active()) {
          publishCropChrome();
          return;
        }
        publishChrome(canvas, options.onChrome);
      });
    }
  }

  if (options.items) update(options.items);

  return {
    update,
    beginCrop() {
      cropOpening = true;
      let result: { ok: true } | { ok: false; error: string };
      try {
        result = crop.begin();
      } finally {
        cropOpening = false;
      }
      options.onCropping?.(result.ok);
      if (result.ok && owned) publishCropChrome();
      return result;
    },
    readCrop() {
      return crop.read();
    },
    applyFractionCrop() {
      const measured = crop.bounds();
      if (!measured) return { ok: false, error: "Crop is not open." };
      const image = measured.image as AnyObject;
      const base = image.selectionCrop || { x: 0, y: 0, width: 1, height: 1 };
      const box = image.selectionBox;
      const old = {
        width: box?.width ?? measured.imageRect.width,
        height: box?.height ?? measured.imageRect.height,
      };
      const frame = cropFrameFromRects(old, measured.imageRect, measured.cropRect);
      const next = frame ? cropFractionsFromRects(base, measured.imageRect, measured.cropRect) : base;
      crop.end(true);
      options.onCropping?.(false);
      transforming = false;
      if (frame && image.selectionId) {
        options.onCropApply?.({
          id: image.selectionId,
          crop: next,
          frame: {
            x: frame.x,
            y: frame.y,
            width: frame.width,
            height: frame.height,
            previousTop: box?.y ?? measured.imageRect.top,
            previousHeight: old.height,
          },
        });
      }
      return { ok: true };
    },
    endCrop(restoreSelection: boolean) {
      crop.end(restoreSelection);
      options.onCropping?.(false);
      publishChrome(canvas, options.onChrome);
    },
    cancelCrop() {
      crop.end(true);
      options.onCropping?.(false);
      publishChrome(canvas, options.onChrome);
    },
    selectIds(ids: string[]) {
      let tries = 0;
      const attempt = () => {
        if (disposed) return;
        const members = ids.map((id) => objects.get(id)).filter((item): item is AnyObject => Boolean(item));
        if (members.length === ids.length && members.length >= 2) {
          const selection = new ActiveSelection(members as never[], { canvas });
          canvas.setActiveObject(selection);
          canvas.requestRenderAll();
          return;
        }
        if (tries++ < 20) window.setTimeout(attempt, 50);
      };
      attempt();
    },
    resize(width: number, height: number) {
      const zoom = width / Math.max(1, options.width || 210);
      canvas.setDimensions({ width, height });
      canvas.setZoom(zoom);
      canvas.requestRenderAll();
      if (owned && crop.active()) publishCropChrome();
      else publishChrome(canvas, options.onChrome);
    },
    destroy() {
      disposed = true;
      crop.end(false);
      canvas.off("mouse:down", onPointerDown as (event: { target?: unknown }) => void);
      canvas.off("selection:created", onCreated);
      canvas.off("selection:updated", onUpdated);
      canvas.off("selection:cleared", onCleared);
      canvas.off("object:rotating", onRotating);
      canvas.off("object:modified", onModified as (event: { target?: unknown }) => void);
      canvas.off("object:moving", onMoving);
      canvas.off("object:scaling", onMoving);
      canvas.off("text:changed", onTextChanged);
      if (owned) canvas.dispose();
    },
  };
}

export const CROP_FRAME_EPSILON_MM = 0.2;

type PageRect = { left: number; top: number; width: number; height: number };

/** Page frame for a committed crop. Null when the rectangle still matches the image. */
export function cropFrameFromRects(
  old: { width: number; height: number },
  imageRect: PageRect,
  cropRect: PageRect,
): { x: number; y: number; width: number; height: number } | null {
  const unchanged =
    Math.abs(cropRect.left - imageRect.left) <= CROP_FRAME_EPSILON_MM &&
    Math.abs(cropRect.top - imageRect.top) <= CROP_FRAME_EPSILON_MM &&
    Math.abs(cropRect.width - imageRect.width) <= CROP_FRAME_EPSILON_MM &&
    Math.abs(cropRect.height - imageRect.height) <= CROP_FRAME_EPSILON_MM;
  if (unchanged) return null;
  const width = Math.max(1e-6, imageRect.width);
  const height = Math.max(1e-6, imageRect.height);
  return {
    x: cropRect.left,
    y: cropRect.top,
    width: old.width * (cropRect.width / width),
    height: old.height * (cropRect.height / height),
  };
}

/**
 * Flow-slot height after a crop. The painted frame stays the crop rectangle.
 * The slot keeps enough of the previous height that following content still
 * starts at or below the crop bottom under the existing cursor rule.
 */
export function cropFlowHeightMm(input: {
  previousFlowHeightMm: number;
  previousTopMm: number;
  previousHeightMm: number;
  frame: { y: number; height: number };
}): number {
  const oldBottom = input.previousTopMm + input.previousHeightMm;
  const newBottom = input.frame.y + input.frame.height;
  const released = Math.max(0, oldBottom - newBottom);
  return Math.max(input.frame.height, input.previousFlowHeightMm - released);
}

/** Millimetres per source pixel when a crop is drawn into a page frame. */
export function croppedSourceScale(
  frame: { width: number; height: number },
  crop: { width: number; height: number },
  natural: { width: number; height: number },
) {
  const cropW = Math.max(1, crop.width * Math.max(1, natural.width));
  const cropH = Math.max(1, crop.height * Math.max(1, natural.height));
  return { scaleX: frame.width / cropW, scaleY: frame.height / cropH };
}

export function cropFractionsFromRects(
  base: { x: number; y: number; width: number; height: number },
  imageRect: { left: number; top: number; width: number; height: number },
  cropRect: { left: number; top: number; width: number; height: number }
) {
  const width = Math.max(1, imageRect.width);
  const height = Math.max(1, imageRect.height);
  const next = {
    x: base.x + ((cropRect.left - imageRect.left) / width) * base.width,
    y: base.y + ((cropRect.top - imageRect.top) / height) * base.height,
    width: base.width * (cropRect.width / width),
    height: base.height * (cropRect.height / height),
  };
  const x = clampFraction(next.x);
  const y = clampFraction(next.y);
  return {
    x,
    y,
    width: Math.max(0.05, Math.min(next.width, 1 - x)),
    height: Math.max(0.05, Math.min(next.height, 1 - y)),
  };
}
