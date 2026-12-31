/**
 * Pure helpers for the mobile resume editor.
 * Kept separate from useFabricEditor to avoid touching the desktop editor.
 */

import type { Canvas } from "fabric";
import { Rect, Shadow } from "fabric";
import { normalizeToFabricJson } from "@/lib/editor/fabricJson";
import { rewriteTemplateImageSrc } from "@/lib/editor/templateImageSrc";
import { applyTextBoxNoStretch } from "@/lib/editor/textTools";
import { ensureObjectId } from "@/components/editor/editor/utils/fabricHelpers";
import { isSkillBar, resolveSkillBarFromTarget } from "@/lib/editor/skillBar/skillBarDetection";
import { normalizeSkillBars } from "@/lib/editor/skillBar/skillBarFactory";
import { isStarRating, resolveStarRatingFromTarget } from "@/lib/editor/starRating/starRatingDetection";
import { normalizeStarRatings } from "@/lib/editor/starRating/starRatingFactory";
import { omitImageCropChromeFromSnapshot } from "@/lib/editor/imageCrop";
import { isMobilePageSurface } from "@/lib/editor/mobilePageStack";
import { CANVAS_BG, PAGE_SIZES, type PageSize } from "@/types/editor";

export type EditableTarget =
  | { type: "text"; object: any; host: any | null }
  | { type: "object"; object: any; host: null }
  | { type: "skill-bar"; object: any }
  | { type: "star-rating"; object: any };

export const FABRIC_JSON_PROPS = [
  "excludeFromExport",
  "selectable",
  "evented",
  "role",
  "data",
  "name",
  "id",
  "slbId",
  "slbAssetId",
  "slbSource",
  "isPageBg",
  "locked",
  "hidden",
] as const;

const TEMPLATE_IMAGE_FALLBACK_SRC = "/templates/t004.png";

export function isTextObject(obj: any): boolean {
  const type = String(obj?.type || "").toLowerCase();
  return type === "textbox" || type === "i-text" || type === "text";
}

export function isPageBackgroundObject(obj: any, pageW?: number, pageH?: number): boolean {
  if (!obj) return false;
  if (obj?.data?.role === "pageBackground") return true;
  if (obj?.role === "pageBackground") return true;
  if (obj?.role === "page-bg") return true;
  if (obj?.role === "page") return true;
  if (obj?.data?.kind === "page-bg") return true;
  if (obj?.isPageBg === true) return true;
  const name = typeof obj?.name === "string" ? obj.name.toLowerCase().trim() : "";
  if (name === "page background") return true;
  if (name === "page-bg") return true;
  const id = obj?.id || obj?.data?.id;
  if (id === "page_bg") return true;
  if (obj?.type === "rect" && obj.left === 0 && obj.top === 0 && pageW && pageH) {
    const w = obj.getScaledWidth?.() ?? obj.width ?? 0;
    const h = obj.getScaledHeight?.() ?? obj.height ?? 0;
    return Math.abs(w - pageW) < 2 && Math.abs(h - pageH) < 2;
  }
  return false;
}

export function findPageObject(c: Canvas, pageW?: number, pageH?: number): any | null {
  const objs = c.getObjects?.() || [];
  const direct = objs.find((o: any) => isPageBackgroundObject(o, pageW, pageH));
  if (direct) return direct;
  if (!pageW || !pageH) return null;
  const tol = 5;
  let best: any = null;
  let bestScore = -Infinity;
  for (const o of objs) {
    if (!o) continue;
    if ((o as any)?.role === "grid") continue;
    const w = o.getScaledWidth?.() ?? o.width ?? 0;
    const h = o.getScaledHeight?.() ?? o.height ?? 0;
    if (!w || !h) continue;
    if (Math.abs(w - pageW) > tol || Math.abs(h - pageH) > tol) continue;
    let score = 0;
    if (o.type === "rect") score += 2;
    if (o.fill) score += 1;
    const left = Number(o.left ?? 0);
    const top = Number(o.top ?? 0);
    if (Math.abs(left) <= tol) score += 1;
    if (Math.abs(top) <= tol) score += 1;
    score += (w * h) / (pageW * pageH);
    if (score > bestScore) {
      bestScore = score;
      best = o;
    }
  }
  return best;
}

function walkFabricLikeTree(root: any, onNode: (node: any) => void): void {
  const seen = new WeakSet<object>();
  const visit = (value: any) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (seen.has(value)) return;
    seen.add(value);
    onNode(value);
    for (const nested of Object.values(value)) {
      if (nested && typeof nested === "object") visit(nested);
    }
  };
  visit(root);
}

function isPortableImageSrc(src: string): boolean {
  const normalized = String(src || "").trim().toLowerCase();
  if (!normalized) return false;
  if (normalized.startsWith("data:")) return true;
  if (normalized.startsWith("http://")) return true;
  if (normalized.startsWith("https://")) return true;
  if (normalized.startsWith("/")) return true;
  return false;
}

export function sanitizeImageSourcesForLoad(payload: any): void {
  walkFabricLikeTree(payload, (node) => {
    if (!node || typeof node !== "object") return;
    const type = String((node as any).type || "").toLowerCase();
    if (type !== "image") return;
    const src = rewriteTemplateImageSrc(String((node as any).src || "").trim());
    if (src !== String((node as any).src || "").trim()) {
      (node as any).src = src;
    }
    if (src === TEMPLATE_IMAGE_FALLBACK_SRC) return;
    if (!src || src.toLowerCase().startsWith("blob:") || !isPortableImageSrc(src)) {
      (node as any).src = TEMPLATE_IMAGE_FALLBACK_SRC;
    }
    delete (node as any).slbSource;
    delete (node as any).slbAssetId;
  });
}

export function fabricSavePayloadHasDataImageSrc(payload: unknown): boolean {
  try {
    return /"src"\s*:\s*"data:/.test(JSON.stringify(payload));
  } catch {
    return true;
  }
}

export function applyPageBackgroundProps(pageObj: any, pageW: number, pageH: number, fill: string): void {
  pageObj.set?.({
    width: pageW,
    height: pageH,
    left: 0,
    top: 0,
    originX: "left",
    originY: "top",
    scaleX: 1,
    scaleY: 1,
    fill,
    stroke: "#e5e7eb",
    shadow: new Shadow({
      color: "rgba(0,0,0,0.10)",
      blur: 18,
      offsetX: 0,
      offsetY: 8,
    }),
    selectable: false,
    evented: false,
    hasControls: false,
    hasBorders: false,
    lockMovementX: true,
    lockMovementY: true,
    lockScalingX: true,
    lockScalingY: true,
    lockRotation: true,
    hoverCursor: "default",
    excludeFromExport: false,
  });
  pageObj.role = "pageBackground";
  pageObj.name = "Page Background";
  pageObj.set?.("isPageBg", true);
  if (!pageObj.data) pageObj.data = {};
  pageObj.data.role = "pageBackground";
  pageObj.data.kind = "page-bg";
  pageObj.data.system = true;
  pageObj.setCoords?.();
}

export function ensurePageBackground(c: Canvas, pageW: number, pageH: number, fill: string): any {
  c.set({ backgroundColor: CANVAS_BG });
  let pageObj = findPageObject(c, pageW, pageH);
  const shouldReplace = !pageObj || !(pageObj instanceof Rect) || typeof pageObj?.set !== "function";
  if (pageObj && shouldReplace) {
    try {
      c.remove(pageObj);
    } catch {
      /* ignore */
    }
    pageObj = null;
  }
  if (!pageObj) {
    pageObj = new Rect({
      width: pageW,
      height: pageH,
      left: 0,
      top: 0,
      fill,
      stroke: "#e5e7eb",
      shadow: new Shadow({
        color: "rgba(0,0,0,0.10)",
        blur: 18,
        offsetX: 0,
        offsetY: 8,
      }),
      selectable: false,
      evented: false,
      hasControls: false,
      hasBorders: false,
      excludeFromExport: false,
    });
    c.add(pageObj);
  } else {
    applyPageBackgroundProps(pageObj, pageW, pageH, fill);
    if (!c.getObjects().includes(pageObj)) {
      c.add(pageObj);
    }
  }
  if ((c as any).sendToBack) {
    (c as any).sendToBack(pageObj);
  } else if (pageObj.moveTo) {
    pageObj.moveTo(0);
  }
  return pageObj;
}

export function normalizeTemplateScale(c: Canvas, targetW: number, targetH: number): void {
  const allObjs = c.getObjects?.() || [];
  const biggest = allObjs
    .map((o: any) => {
      const w = o?.getScaledWidth?.() ?? o?.width ?? 0;
      const h = o?.getScaledHeight?.() ?? o?.height ?? 0;
      return { o, w: Number(w) || 0, h: Number(h) || 0, a: (Number(w) || 0) * (Number(h) || 0) };
    })
    .filter((x) => x.o && x.w > 0 && x.h > 0)
    .sort((a, b) => b.a - a.a)[0];

  if (!biggest || biggest.w <= targetW * 1.5 || biggest.h <= targetH * 1.5) return;

  const s = Math.min(targetW / biggest.w, targetH / biggest.h);
  for (const o of allObjs) {
    if (!o) continue;
    o.set?.({
      left: Number(o.left ?? 0) * s,
      top: Number(o.top ?? 0) * s,
      scaleX: Number(o.scaleX ?? 1) * s,
      scaleY: Number(o.scaleY ?? 1) * s,
    });
    o.setCoords?.();
  }

  const bgLeft = Number(biggest.o.left ?? 0);
  const bgTop = Number(biggest.o.top ?? 0);
  if (bgLeft || bgTop) {
    for (const o of allObjs) {
      if (!o) continue;
      o.set?.({
        left: Number(o.left ?? 0) - bgLeft,
        top: Number(o.top ?? 0) - bgTop,
      });
      o.setCoords?.();
    }
  }
}

function walkCanvasObjects(objects: any[], visitor: (obj: any) => void): void {
  for (const obj of objects) {
    visitor(obj);
    const nested = (obj as any)?._objects ?? obj?.getObjects?.() ?? [];
    if (Array.isArray(nested) && nested.length > 0) {
      walkCanvasObjects(nested, visitor);
    }
  }
}

/** Phase 1: only text objects are tappable; everything else is locked. */
export function applyMobileInteractionLocks(c: Canvas, pageW: number, pageH: number): void {
  c.selection = false;
  c.skipTargetFind = false;
  (c as any).interactive = true;

  const visit = (obj: any) => {
    if (!obj) return;
    ensureObjectId(obj);
    applyTextBoxNoStretch(obj);

    if (isMobilePageSurface(obj) || isPageBackgroundObject(obj, pageW, pageH) || obj?.role === "grid") {
      obj.set?.({
        selectable: false,
        evented: false,
        hasControls: false,
        hasBorders: false,
        lockMovementX: true,
        lockMovementY: true,
        lockScalingX: true,
        lockScalingY: true,
        lockRotation: true,
      });
      return;
    }

    const type = String(obj.type || "").toLowerCase();
    if (type === "group") {
      if (isSkillBar(obj) || isStarRating(obj)) {
        obj.set?.({
          selectable: false,
          evented: true,
          hasControls: false,
          hasBorders: false,
          subTargetCheck: false,
          interactive: false,
        });
        const nested = obj.getObjects?.() || obj._objects || [];
        for (const child of nested) {
          child?.set?.({
            selectable: false,
            evented: false,
            editable: false,
            hasControls: false,
            hasBorders: false,
          });
        }
        return;
      }

      obj.set?.({
        selectable: false,
        evented: true,
        hasControls: false,
        hasBorders: false,
        subTargetCheck: true,
        interactive: true,
      });
      return;
    }

    if (isTextObject(obj)) {
      obj.set?.({
        selectable: false,
        evented: true,
        editable: true,
        hasControls: false,
        hasBorders: false,
        lockMovementX: true,
        lockMovementY: true,
        lockScalingX: true,
        lockScalingY: true,
        lockRotation: true,
        hoverCursor: "text",
      });
      return;
    }

    obj.set?.({
      selectable: false,
      evented: true,
      hasControls: false,
      hasBorders: false,
      lockMovementX: true,
      lockMovementY: true,
      lockScalingX: true,
      lockScalingY: true,
      lockRotation: true,
    });
  };

  walkCanvasObjects(c.getObjects(), visit);
  c.discardActiveObject();
}

export type FitCanvasResult = {
  scaledW: number;
  scaledH: number;
  baseZoom: number;
  state: MobileViewportState;
};

export type MobileViewportState = {
  zoom: number;
  panX: number;
  panY: number;
};

/** Screen pixels kept under a fitted page so its controls sit above the zoom cluster. */
export const MOBILE_PAGE_CONTROL_CLEARANCE = 112;
/** Smallest Fit slot used only to decide when a short stage must give space back to the page. */
export const MOBILE_MIN_FIT_PAGE_SLOT_PX = 48;

export type ResizeCorner = "tl" | "tr" | "bl" | "br";

export type ResizeBounds = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type ElementResizeMode = "none" | "text" | "uniform" | "free";

/** Page surfaces, skill bars, star ratings, and zero-height lines are not corner-resized. */
export function elementResizeMode(obj: any): ElementResizeMode {
  if (!obj || isMobilePageSurface(obj) || isSkillBar(obj) || isStarRating(obj)) return "none";
  const type = String(obj.type || "").toLowerCase();
  if (type === "line") return "none";
  if (type === "textbox" || type === "i-text" || type === "text") return "text";
  if (type === "image" || obj.lockUniScaling || obj.slbAssetId) return "uniform";
  return "free";
}

export type MobileSceneRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

/** Axis-aligned scene box from Fabric `aCoords`, with a left/top/scale fallback for tests. */
export function mobileObjectSceneAabb(obj: any): MobileSceneRect | null {
  if (!obj) return null;
  obj.setCoords?.();
  const coords = obj.aCoords;
  const points = coords ? [coords.tl, coords.tr, coords.bl, coords.br] : [];
  const usable = points.filter((point: any) => point && Number.isFinite(point.x) && Number.isFinite(point.y));
  if (usable.length >= 4) {
    const xs = usable.map((point: any) => point.x);
    const ys = usable.map((point: any) => point.y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const width = Math.max(...xs) - left;
    const height = Math.max(...ys) - top;
    if (width < 0.5 || height < 0.5) return null;
    return { left, top, width, height };
  }
  const left = Number(obj.left);
  const top = Number(obj.top);
  const width = Math.abs(Number(obj.width) || 0) * Math.abs(Number(obj.scaleX) || 1);
  const height = Math.abs(Number(obj.height) || 0) * Math.abs(Number(obj.scaleY) || 1);
  if (!Number.isFinite(left) || !Number.isFinite(top) || width < 0.5 || height < 0.5) return null;
  return { left, top, width, height };
}

export function mobileAabbFitsInPage(aabb: MobileSceneRect, page: MobileSceneRect, epsilon = 0.51): boolean {
  return (
    aabb.width <= page.width + epsilon &&
    aabb.height <= page.height + epsilon &&
    aabb.left >= page.left - epsilon &&
    aabb.top >= page.top - epsilon &&
    aabb.left + aabb.width <= page.left + page.width + epsilon &&
    aabb.top + aabb.height <= page.top + page.height + epsilon
  );
}

/**
 * Slide an AABB as far onto `page` as it can go.
 * If it is already wider or taller than the page, pin that axis to the page origin
 * (max overlap) instead of scaling.
 */
export function translationToKeepAabbOnPage(aabb: MobileSceneRect, page: MobileSceneRect): { dx: number; dy: number } {
  let nextLeft = aabb.left;
  let nextTop = aabb.top;
  if (aabb.width >= page.width) nextLeft = page.left;
  else nextLeft = Math.max(page.left, Math.min(page.left + page.width - aabb.width, aabb.left));
  if (aabb.height >= page.height) nextTop = page.top;
  else nextTop = Math.max(page.top, Math.min(page.top + page.height - aabb.height, aabb.top));
  return { dx: nextLeft - aabb.left, dy: nextTop - aabb.top };
}

export function clampMobileObjectToPage(obj: any, page: MobileSceneRect | null | undefined): boolean {
  if (!obj || !page || isMobilePageSurface(obj)) return false;
  const aabb = mobileObjectSceneAabb(obj);
  if (!aabb) return false;
  const { dx, dy } = translationToKeepAabbOnPage(aabb, page);
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return false;
  obj.set?.({ left: (Number(obj.left) || 0) + dx, top: (Number(obj.top) || 0) + dy });
  obj.setCoords?.();
  return true;
}

/**
 * After a user resize, keep a previously on-page object fully on the page.
 * Oversized existing objects are only translated (max overlap), never auto-scaled.
 */
export function constrainMobileResizeToPage(
  obj: any,
  page: MobileSceneRect | null | undefined,
  mode: ElementResizeMode,
  startFitted: boolean
): void {
  if (!obj || !page || isMobilePageSurface(obj)) return;
  if (!startFitted) {
    clampMobileObjectToPage(obj, page);
    return;
  }
  const aabb = mobileObjectSceneAabb(obj);
  if (!aabb) return;
  const overflowW = aabb.width - page.width;
  const overflowH = aabb.height - page.height;
  if (overflowW > 0.51 || overflowH > 0.51) {
    if (mode === "text") {
      const scaleX = Math.abs(Number(obj.scaleX) || 1) || 1;
      const maxWidth = Math.max(24, page.width / scaleX);
      obj.set?.({ width: Math.min(Number(obj.width) || maxWidth, maxWidth) });
      applyTextBoxNoStretch(obj);
      obj.initDimensions?.();
    } else if (mode === "uniform") {
      const factor = Math.min(1, page.width / aabb.width, page.height / aabb.height);
      obj.set?.({
        scaleX: (Number(obj.scaleX) || 1) * factor,
        scaleY: (Number(obj.scaleY) || 1) * factor,
      });
    } else {
      if (overflowW > 0.51) {
        const factor = page.width / aabb.width;
        obj.set?.({ scaleX: (Number(obj.scaleX) || 1) * factor });
      }
      if (overflowH > 0.51) {
        const next = mobileObjectSceneAabb(obj);
        const height = next?.height || aabb.height;
        if (height > page.height + 0.51) {
          obj.set?.({ scaleY: (Number(obj.scaleY) || 1) * (page.height / height) });
        }
      }
    }
    obj.setCoords?.();
  }
  clampMobileObjectToPage(obj, page);
}

/**
 * New object bounds after dragging one corner.
 * `width` and `height` are the displayed size. Text keeps its top and height so the box reflows by width.
 * Uniform mode keeps the starting aspect ratio.
 */
export function resizeBoundsForCorner(
  start: ResizeBounds,
  corner: ResizeCorner,
  dx: number,
  dy: number,
  mode: ElementResizeMode
): ResizeBounds {
  const min = 24;
  const anchorRight = corner === "tl" || corner === "bl";
  const anchorBottom = corner === "tl" || corner === "tr";
  const anchorX = anchorRight ? start.left + start.width : start.left;
  const anchorY = anchorBottom ? start.top + start.height : start.top;
  let width = anchorRight ? start.width - dx : start.width + dx;
  let height = anchorBottom ? start.height - dy : start.height + dy;
  if (mode === "uniform") {
    const sx = width / Math.max(1, start.width);
    const sy = height / Math.max(1, start.height);
    let scale = Math.abs(sx - 1) >= Math.abs(sy - 1) ? sx : sy;
    const minScale = min / Math.max(start.width, start.height, 1);
    if (!Number.isFinite(scale) || scale < minScale) scale = minScale;
    width = start.width * scale;
    height = start.height * scale;
  } else if (mode === "text") {
    width = Math.max(min, width);
    height = start.height;
  } else {
    width = Math.max(min, width);
    height = Math.max(min, height);
  }
  return {
    left: anchorRight ? anchorX - width : start.left,
    top: mode === "text" ? start.top : anchorBottom ? anchorY - height : start.top,
    width,
    height,
  };
}

export const MOBILE_TAP_MOVE_THRESHOLD_PX = 18;
export const MOBILE_TAP_MAX_DURATION_MS = 600;
export const MOBILE_ZOOM_MAX_MULTIPLIER = 3;
export const MOBILE_VIEWPORT_PADDING = 16;
export const MOBILE_FIT_ZOOM_EPSILON = 0.004;
export const MOBILE_ZOOM_PERCENT_MIN = 100;
export const MOBILE_ZOOM_PERCENT_MAX = 100 * MOBILE_ZOOM_MAX_MULTIPLIER;
export const MOBILE_STAGE_WIDTH_REFIT_PX = 48;
export const MOBILE_STAGE_HEIGHT_SYNC_PX = 40;
export const MOBILE_PAGE_VISIBLE_MIN_PX = 8;

/**
 * Keep the normal 112 px control clearance on tall stages. When the stage is too
 * short for that reserve, shrink the clearance so Fit cannot collapse the page.
 */
export function mobileFitClearance(stageHeight: number): number {
  const height = Math.max(0, stageHeight);
  const full = MOBILE_PAGE_CONTROL_CLEARANCE;
  const availWithFull = height - MOBILE_VIEWPORT_PADDING * 2 - full;
  if (availWithFull >= MOBILE_MIN_FIT_PAGE_SLOT_PX) return full;
  const inner = Math.max(0, height - MOBILE_VIEWPORT_PADDING * 2);
  if (inner <= MOBILE_MIN_FIT_PAGE_SLOT_PX) return 0;
  return Math.max(0, Math.min(full, inner - MOBILE_MIN_FIT_PAGE_SLOT_PX));
}

export function mobileFitAvailHeight(stageHeight: number): number {
  return Math.max(1, stageHeight - MOBILE_VIEWPORT_PADDING * 2 - mobileFitClearance(stageHeight));
}

export function computeMobileFitLayout(
  containerWidth: number,
  containerHeight: number,
  pageBounds: { left: number; top: number; width: number; height: number }
): FitCanvasResult {
  const padding = MOBILE_VIEWPORT_PADDING;
  const availW = Math.max(1, containerWidth - padding * 2);
  const availH = mobileFitAvailHeight(containerHeight);
  const pageW = Math.max(1, pageBounds.width);
  const pageH = Math.max(1, pageBounds.height);
  const baseZoom = Math.min(availW / pageW, availH / pageH);
  const scaledW = Math.round(pageW * baseZoom);
  const scaledH = Math.round(pageH * baseZoom);
  const panX = (containerWidth - scaledW) / 2 - pageBounds.left * baseZoom;
  const panY = padding + (availH - scaledH) / 2 - pageBounds.top * baseZoom;
  return {
    scaledW,
    scaledH,
    baseZoom,
    state: { zoom: baseZoom, panX, panY },
  };
}

export function mobileActivePageVisible(
  state: MobileViewportState,
  stage: { width: number; height: number },
  page: { top: number; width: number; height: number }
): boolean {
  const zoom = state.zoom || 1;
  const left = state.panX;
  const top = state.panY + page.top * zoom;
  const right = left + Math.max(1, page.width) * zoom;
  const bottom = top + Math.max(1, page.height) * zoom;
  const visW = Math.min(stage.width, right) - Math.max(0, left);
  const visH = Math.min(stage.height, bottom) - Math.max(0, top);
  return visW >= MOBILE_PAGE_VISIBLE_MIN_PX && visH >= MOBILE_PAGE_VISIBLE_MIN_PX;
}

/**
 * Force Fit only on first layout, or while still in Fit mode (user has not zoomed)
 * and the stage width changed enough that orientation/layout needs a new base zoom.
 * After the user zooms, a later resize must not snap back to Fit.
 */
export function shouldForceFitOnStageResize(input: {
  lastWidth: number;
  nextWidth: number;
  nextHeight: number;
  userAdjusted: boolean;
}): boolean {
  if (!(input.nextWidth > 0) || !(input.nextHeight > 0)) return false;
  if (!(input.lastWidth > 0)) return true;
  if (input.userAdjusted) return false;
  return Math.abs(input.nextWidth - input.lastWidth) >= MOBILE_STAGE_WIDTH_REFIT_PX;
}

/**
 * Fit-mode recovery after a settled stage change. Width changes still refit.
 * Height-only changes refit only when the short-stage clearance regime changes,
 * so Safari chrome and keyboard resizes keep the current Fit zoom.
 */
export function shouldRefitFitModeOnSettledStage(input: {
  lastWidth: number;
  lastHeight: number;
  nextWidth: number;
  nextHeight: number;
  userAdjusted: boolean;
}): boolean {
  if (
    shouldForceFitOnStageResize({
      lastWidth: input.lastWidth,
      nextWidth: input.nextWidth,
      nextHeight: input.nextHeight,
      userAdjusted: input.userAdjusted,
    })
  ) {
    return true;
  }
  if (input.userAdjusted) return false;
  if (!(input.lastHeight > 0) || !(input.nextHeight > 0)) return false;
  if (Math.abs(input.nextHeight - input.lastHeight) < MOBILE_STAGE_HEIGHT_SYNC_PX) return false;
  return mobileFitClearance(input.lastHeight) !== mobileFitClearance(input.nextHeight);
}

export type MobileStackBounds = {
  pageTops: number[];
  pageSizes: Array<{ w: number; h: number }>;
};

export function isFitZoom(zoom: number, baseZoom: number, epsilon = MOBILE_FIT_ZOOM_EPSILON): boolean {
  const base = baseZoom || 1;
  return (zoom || base) <= base * (1 + epsilon);
}

export function zoomPercentFromState(zoom: number, baseZoom: number): number {
  const base = baseZoom || zoom || 1;
  const percent = Math.round(((zoom || base) / base) * 100);
  return Math.max(MOBILE_ZOOM_PERCENT_MIN, Math.min(MOBILE_ZOOM_PERCENT_MAX, percent));
}

export function zoomFromPercent(percent: number, baseZoom: number): number {
  const clamped = Math.max(MOBILE_ZOOM_PERCENT_MIN, Math.min(MOBILE_ZOOM_PERCENT_MAX, percent));
  return clampMobileZoom((baseZoom || 1) * (clamped / 100), baseZoom || 1);
}

/**
 * Keep the page stack on-stage: centered at fit zoom, vertically reachable
 * across pages, and inspectable when zoomed in without free gray-stage drag.
 */
export function clampMobileViewport(
  state: MobileViewportState,
  input: {
    viewportWidth: number;
    viewportHeight: number;
    baseZoom: number;
    stack: MobileStackBounds | null | undefined;
  }
): MobileViewportState {
  const zoom = clampMobileZoom(state.zoom, input.baseZoom || 1);
  const vw = input.viewportWidth;
  const vh = input.viewportHeight;
  if (!(vw > 0) || !(vh > 0)) return { ...state, zoom };
  const pages =
    input.stack?.pageSizes?.length && input.stack.pageTops?.length
      ? input.stack
      : { pageTops: [0], pageSizes: [{ w: 1, h: 1 }] };
  const stackW = Math.max(
    1,
    ...pages.pageSizes.map((size) => Math.round(Math.max(1, size.w) * zoom))
  );
  let panX = state.panX;
  if (stackW <= vw) panX = (vw - stackW) / 2;
  else panX = Math.max(vw - stackW, Math.min(0, state.panX));

  const availH = mobileFitAvailHeight(vh);
  const contentTop = MOBILE_VIEWPORT_PADDING;
  const contentBottom = MOBILE_VIEWPORT_PADDING + availH;
  let panYMin = Infinity;
  let panYMax = -Infinity;
  pages.pageTops.forEach((top, index) => {
    const height = Math.max(1, pages.pageSizes[index]?.h || 1) * zoom;
    const fitted = contentTop + (availH - height) / 2 - top * zoom;
    panYMin = Math.min(panYMin, fitted, contentBottom - (top * zoom + height));
    panYMax = Math.max(panYMax, fitted, contentTop - top * zoom);
  });
  if (!Number.isFinite(panYMin) || !Number.isFinite(panYMax)) {
    return { zoom, panX, panY: state.panY };
  }
  const panY =
    panYMin > panYMax
      ? (panYMin + panYMax) / 2
      : Math.max(panYMin, Math.min(panYMax, state.panY));
  return { zoom, panX, panY };
}

export function applyMobileViewportTransform(c: Canvas, state: MobileViewportState): void {
  c.setViewportTransform([state.zoom, 0, 0, state.zoom, state.panX, state.panY]);
  c.calcOffset?.();
  c.requestRenderAll();
}

export function clampMobileZoom(zoom: number, baseZoom: number): number {
  const min = baseZoom;
  const max = baseZoom * MOBILE_ZOOM_MAX_MULTIPLIER;
  return Math.max(min, Math.min(max, zoom));
}

/** Zoom the viewport around a point in container-local coordinates. */
export function zoomViewportAroundPoint(
  state: MobileViewportState,
  newZoom: number,
  pointX: number,
  pointY: number,
  baseZoom: number
): MobileViewportState {
  const zoom = clampMobileZoom(newZoom, baseZoom);
  const oldZoom = state.zoom || 1;
  const panX = pointX - ((pointX - state.panX) * zoom) / oldZoom;
  const panY = pointY - ((pointY - state.panY) * zoom) / oldZoom;
  return { zoom, panX, panY };
}

/**
 * Fit the whole resume page inside the phone stage, keeping its real aspect ratio.
 * The canvas backing size matches the stage, so the viewport transform is the only
 * scale. A CSS-only resize would shrink that drawing a second time.
 */
export function fitCanvasToViewport(
  c: Canvas,
  containerWidth: number,
  containerHeight: number,
  pageBounds: { left: number; top: number; width: number; height: number }
): FitCanvasResult {
  const layout = computeMobileFitLayout(containerWidth, containerHeight, pageBounds);

  c.setDimensions({
    width: Math.max(1, Math.round(containerWidth)),
    height: Math.max(1, Math.round(containerHeight)),
  });
  applyMobileViewportTransform(c, layout.state);

  return layout;
}

/** Screen-pixel reach for a thin line after Fabric reports no target. */
export const MOBILE_LINE_HIT_TOLERANCE_PX = 18;

/** Minimum on-screen selection ring for a thin line. Does not change object geometry. */
export const MOBILE_LINE_FRAME_MIN_PX = 8;

/** Minimum scene length while dragging a standalone line endpoint. */
export const MOBILE_LINE_MIN_LENGTH_SCENE = 16;

export type MobileLineEndpointId = 0 | 1;

export type MobileScenePoint = { x: number; y: number };

export type MobileLineEndpointDrag = {
  endpoint: MobileLineEndpointId;
  fixed: MobileScenePoint;
  moving: MobileScenePoint;
  axisX: number;
  axisY: number;
  startLength: number;
  startClientX: number;
  startClientY: number;
  page: MobileSceneRect | null;
};

type CssPoint = MobileScenePoint;

function isMobileLineObject(obj: any): boolean {
  return String(obj?.type || "").toLowerCase() === "line";
}

/** Standalone lines can receive endpoint handles. Grouped children stay group-selected. */
export function isStandaloneMobileLine(obj: any): boolean {
  return Boolean(obj) && isMobileLineObject(obj) && !obj.group;
}

function applyAffine(x: number, y: number, matrix: number[] | null | undefined): CssPoint | null {
  if (!matrix || matrix.length < 6) return null;
  const nextX = matrix[0] * x + matrix[2] * y + matrix[4];
  const nextY = matrix[1] * x + matrix[3] * y + matrix[5];
  if (!Number.isFinite(nextX) || !Number.isFinite(nextY)) return null;
  return { x: nextX, y: nextY };
}

function canvasCssMetrics(c: Canvas): { left: number; top: number; scaleX: number; scaleY: number } {
  const canvas = c as any;
  const element = canvas.upperCanvasEl || canvas.lowerCanvasEl || canvas.getElement?.();
  const rect = element?.getBoundingClientRect?.();
  const logicalWidth = Number(canvas.getWidth?.() || element?.width || rect?.width || 1) || 1;
  const logicalHeight = Number(canvas.getHeight?.() || element?.height || rect?.height || 1) || 1;
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) {
    return { left: 0, top: 0, scaleX: 1, scaleY: 1 };
  }
  return {
    left: rect.left,
    top: rect.top,
    scaleX: rect.width / logicalWidth,
    scaleY: rect.height / logicalHeight,
  };
}

function scenePointToCanvasCss(c: Canvas, point: CssPoint, metrics: { scaleX: number; scaleY: number }): CssPoint {
  const vpt = ((c as any).viewportTransform || [1, 0, 0, 1, 0, 0]) as number[];
  const viewport = applyAffine(point.x, point.y, vpt) || point;
  return { x: viewport.x * metrics.scaleX, y: viewport.y * metrics.scaleY };
}

export function mobileLineSceneEndpoints(line: any): [CssPoint, CssPoint] | null {
  if (!line) return null;
  line.setCoords?.();
  if (typeof line.calcLinePoints === "function" && typeof line.calcTransformMatrix === "function") {
    const local = line.calcLinePoints();
    const matrix = line.calcTransformMatrix();
    const start = applyAffine(Number(local?.x1), Number(local?.y1), matrix);
    const end = applyAffine(Number(local?.x2), Number(local?.y2), matrix);
    if (start && end) return [start, end];
  }
  const coords = line.aCoords;
  if (coords?.tl && coords?.tr && coords?.bl && coords?.br) {
    const width = Math.hypot(coords.tr.x - coords.tl.x, coords.tr.y - coords.tl.y);
    const height = Math.hypot(coords.bl.x - coords.tl.x, coords.bl.y - coords.tl.y);
    if (width >= height) {
      return [
        { x: (coords.tl.x + coords.bl.x) / 2, y: (coords.tl.y + coords.bl.y) / 2 },
        { x: (coords.tr.x + coords.br.x) / 2, y: (coords.tr.y + coords.br.y) / 2 },
      ];
    }
    return [
      { x: (coords.tl.x + coords.tr.x) / 2, y: (coords.tl.y + coords.tr.y) / 2 },
      { x: (coords.bl.x + coords.br.x) / 2, y: (coords.bl.y + coords.br.y) / 2 },
    ];
  }
  return null;
}

function sceneDistance(a: CssPoint, b: CssPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pointInsidePage(point: CssPoint, page: MobileSceneRect, epsilon = 0.01): boolean {
  return (
    point.x >= page.left - epsilon &&
    point.x <= page.left + page.width + epsilon &&
    point.y >= page.top - epsilon &&
    point.y <= page.top + page.height + epsilon
  );
}

function maxLengthAlongAxisOnPage(fixed: CssPoint, axisX: number, axisY: number, page: MobileSceneRect): number {
  let maxLength = Infinity;
  const right = page.left + page.width;
  const bottom = page.top + page.height;
  if (axisX > 1e-12) maxLength = Math.min(maxLength, (right - fixed.x) / axisX);
  else if (axisX < -1e-12) maxLength = Math.min(maxLength, (page.left - fixed.x) / axisX);
  if (axisY > 1e-12) maxLength = Math.min(maxLength, (bottom - fixed.y) / axisY);
  else if (axisY < -1e-12) maxLength = Math.min(maxLength, (page.top - fixed.y) / axisY);
  return maxLength;
}

function restoreFixedMobileLineEndpoint(line: any, endpoint: MobileLineEndpointId, fixed: CssPoint): void {
  const endpoints = mobileLineSceneEndpoints(line);
  if (!endpoints) return;
  const currentFixed = endpoints[endpoint === 0 ? 1 : 0];
  const dx = fixed.x - currentFixed.x;
  const dy = fixed.y - currentFixed.y;
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return;
  line.set?.({
    left: (Number(line.left) || 0) + dx,
    top: (Number(line.top) || 0) + dy,
  });
  line.setCoords?.();
}

function applyMobileLineSceneLength(line: any, nextLength: number): boolean {
  const baseWidth = Math.abs(Number(line.width) || 0) || Math.abs(Number(line.x2) - Number(line.x1)) || 1;
  if (!(baseWidth > 0) || !(nextLength > 0)) return false;
  const sign = Number(line.scaleX) < 0 ? -1 : 1;
  line.set?.({ scaleX: sign * (nextLength / baseWidth) });
  line.setCoords?.();
  return true;
}

/** Record a standalone line endpoint drag without changing geometry. */
export function beginMobileLineEndpointDrag(
  line: any,
  endpoint: MobileLineEndpointId,
  clientX: number,
  clientY: number,
  page: MobileSceneRect | null | undefined
): MobileLineEndpointDrag | null {
  if (!isStandaloneMobileLine(line)) return null;
  const endpoints = mobileLineSceneEndpoints(line);
  if (!endpoints) return null;
  const moving = endpoints[endpoint];
  const fixed = endpoints[endpoint === 0 ? 1 : 0];
  const startLength = sceneDistance(fixed, moving);
  if (!(startLength > 0)) return null;
  return {
    endpoint,
    fixed: { x: fixed.x, y: fixed.y },
    moving: { x: moving.x, y: moving.y },
    axisX: (moving.x - fixed.x) / startLength,
    axisY: (moving.y - fixed.y) / startLength,
    startLength,
    startClientX: clientX,
    startClientY: clientY,
    page: page || null,
  };
}

/**
 * Resize a standalone line by dragging one endpoint.
 * Length changes through scaleX; the opposite endpoint stays fixed.
 * Stroke, scaleY, angle, and endpoint locals stay unchanged.
 */
export function applyMobileLineEndpointDrag(
  line: any,
  drag: MobileLineEndpointDrag,
  clientX: number,
  clientY: number,
  scenePerPixel: number
): boolean {
  if (!isStandaloneMobileLine(line) || !drag) return false;
  const scale = Number.isFinite(scenePerPixel) && scenePerPixel > 0 ? scenePerPixel : 1;
  const projected =
    (clientX - drag.startClientX) * scale * drag.axisX + (clientY - drag.startClientY) * scale * drag.axisY;
  let nextLength = drag.startLength + projected;
  const minLength = drag.startLength < MOBILE_LINE_MIN_LENGTH_SCENE ? drag.startLength : MOBILE_LINE_MIN_LENGTH_SCENE;
  if (nextLength < minLength) nextLength = minLength;
  if (drag.page && pointInsidePage(drag.fixed, drag.page)) {
    const maxLength = maxLengthAlongAxisOnPage(drag.fixed, drag.axisX, drag.axisY, drag.page);
    if (Number.isFinite(maxLength) && maxLength >= minLength && nextLength > maxLength) {
      nextLength = maxLength;
    }
  }
  const current = mobileLineSceneEndpoints(line);
  const currentLength = current ? sceneDistance(current[0], current[1]) : drag.startLength;
  if (Math.abs(nextLength - currentLength) < 1e-6) {
    restoreFixedMobileLineEndpoint(line, drag.endpoint, drag.fixed);
    return false;
  }
  if (!applyMobileLineSceneLength(line, nextLength)) return false;
  restoreFixedMobileLineEndpoint(line, drag.endpoint, drag.fixed);
  return true;
}

export function distancePointToSegment(point: CssPoint, start: CssPoint, end: CssPoint): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSq = dx * dx + dy * dy;
  if (!(lengthSq > 0)) return Math.hypot(point.x - start.x, point.y - start.y);
  const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSq));
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

function collectEligibleMobileLines(c: Canvas): any[] {
  const lines: any[] = [];
  const visit = (obj: any) => {
    if (!obj) return;
    if (
      isMobileLineObject(obj) &&
      obj.visible !== false &&
      obj.evented !== false &&
      !isMobilePageSurface(obj) &&
      !isPageBackgroundObject(obj)
    ) {
      lines.push(obj);
    }
    const nested = obj._objects ?? obj.getObjects?.() ?? [];
    if (Array.isArray(nested) && nested.length > 0) {
      for (const child of nested) visit(child);
    }
  };
  for (const obj of (c as any).getObjects?.() || []) visit(obj);
  return lines;
}

function findNearestMobileLineAtClientPoint(
  c: Canvas,
  clientX: number,
  clientY: number,
  tolerancePx = MOBILE_LINE_HIT_TOLERANCE_PX
): any | null {
  const metrics = canvasCssMetrics(c);
  const tap = { x: clientX - metrics.left, y: clientY - metrics.top };
  let best: any = null;
  let bestDistance = Infinity;
  let bestOrder = -1;
  collectEligibleMobileLines(c).forEach((line, order) => {
    const endpoints = mobileLineSceneEndpoints(line);
    if (!endpoints) return;
    const start = scenePointToCanvasCss(c, endpoints[0], metrics);
    const end = scenePointToCanvasCss(c, endpoints[1], metrics);
    const distance = distancePointToSegment(tap, start, end);
    if (distance > tolerancePx) return;
    if (distance + 0.01 < bestDistance || (Math.abs(distance - bestDistance) <= 0.01 && order > bestOrder)) {
      best = line;
      bestDistance = distance;
      bestOrder = order;
    }
  });
  return best;
}

function classifyEditableTarget(target: any): EditableTarget | null {
  if (!target) return null;

  const skillBar = resolveSkillBarFromTarget(target);
  if (skillBar) return { type: "skill-bar", object: skillBar };

  const starRating = resolveStarRatingFromTarget(target);
  if (starRating) return { type: "star-rating", object: starRating };

  let host = target;
  while (host?.group) host = host.group;
  if (isMobilePageSurface(host) || isMobilePageSurface(target) || isPageBackgroundObject(host) || isPageBackgroundObject(target)) {
    return null;
  }

  const text = isTextObject(target) ? target : isTextObject(host) ? host : null;
  if (text && !resolveSkillBarFromTarget(text) && !resolveStarRatingFromTarget(text)) {
    const textHost = text.group ? host : null;
    return { type: "text", object: text, host: textHost && textHost !== text ? textHost : null };
  }

  if (host && host !== target && !isPageBackgroundObject(host)) {
    return { type: "object", object: host, host: null };
  }
  return { type: "object", object: target, host: null };
}

/** Resolve a Fabric target at container-local touch coordinates. */
export function findEditableTargetAtContainerPoint(
  c: Canvas,
  _containerEl: HTMLElement,
  clientX: number,
  clientY: number
): EditableTarget | null {
  (c as any)._resetTransformEventData?.();

  const synthetic = {
    clientX,
    clientY,
    touches: [{ clientX, clientY }],
    target: c.upperCanvasEl,
  };
  const target = (c as any).findTarget?.(synthetic, false);
  if (target) return classifyEditableTarget(target);

  const line = findNearestMobileLineAtClientPoint(c, clientX, clientY);
  return classifyEditableTarget(line);
}

/** @deprecated Use findEditableTargetAtContainerPoint */
export function findTextTargetAtContainerPoint(
  c: Canvas,
  containerEl: HTMLElement,
  clientX: number,
  clientY: number
): any | null {
  const hit = findEditableTargetAtContainerPoint(c, containerEl, clientX, clientY);
  if (!hit || hit.type !== "text") return null;
  return hit.object;
}

export function getPageBounds(c: Canvas, pageSize: PageSize = "A4") {
  const fallback = PAGE_SIZES[pageSize];
  const pageObj = findPageObject(c, fallback.w, fallback.h);
  if (pageObj) {
    const left = pageObj.left ?? 0;
    const top = pageObj.top ?? 0;
    const width = pageObj.getScaledWidth?.() ?? pageObj.width ?? fallback.w;
    const height = pageObj.getScaledHeight?.() ?? pageObj.height ?? fallback.h;
    return { left, top, width, height, fabricObj: pageObj };
  }
  return { left: 0, top: 0, width: fallback.w, height: fallback.h, fabricObj: null };
}

export async function loadSnapshotOntoCanvas(
  c: Canvas,
  snap: any,
  pageW: number,
  pageH: number,
  opts?: { isTemplateLoad?: boolean; preserveUserImages?: boolean; preservePageBox?: boolean }
): Promise<void> {
  const json = normalizeToFabricJson(snap);
  if (!json || !Array.isArray(json.objects)) {
    throw new Error("Invalid template JSON: expected { objects: [] }");
  }
  const preservePageBox = opts?.preservePageBox === true;
  if (!opts?.preserveUserImages) {
    sanitizeImageSourcesForLoad(json);
  }

  const result = (c as any).loadFromJSON(json);
  if (result && typeof result.then === "function") {
    await result;
  }

  const allBefore = c.getObjects();
  allBefore.forEach((o: any) => {
    ensureObjectId(o);
    applyTextBoxNoStretch(o);
  });

  if (opts?.isTemplateLoad !== false && !preservePageBox) {
    normalizeTemplateScale(c, pageW, pageH);
  }

  const pageObj = findPageObject(c, pageW, pageH);
  const jsonAny = json as { objects: any[]; background?: string };
  const fill =
    (pageObj?.fill as string) ||
    (typeof jsonAny.background === "string" ? jsonAny.background : "#ffffff");
  if (!preservePageBox || !pageObj) {
    ensurePageBackground(c, pageW, pageH, fill || "#ffffff");
  }
  normalizeSkillBars(c);
  normalizeStarRatings(c);
  applyMobileInteractionLocks(c, pageW, pageH);
  c.requestRenderAll();
}

export function serializeCanvasForSave(c: Canvas): any {
  // Fabric 6 Canvas.toJSON() ignores extra properties. toObject(...) keeps slbAssetId/data/id.
  return omitImageCropChromeFromSnapshot((c as any).toObject([...FABRIC_JSON_PROPS]));
}

export type MobileSelectionFrame = {
  left: number;
  top: number;
  width: number;
  height: number;
};

/** Viewport-pixel box for a selected object. Does not change the object. */
export function selectionFrameForObject(obj: any): MobileSelectionFrame | null {
  if (!obj) return null;
  obj.setCoords?.();
  const coords = obj.lineCoords || obj.oCoords || obj.aCoords;
  const points = coords ? [coords.tl, coords.tr, coords.bl, coords.br] : [];
  const usable = points.filter((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y));
  if (usable.length < 4) return null;
  const xs = usable.map((point) => point.x);
  const ys = usable.map((point) => point.y);
  let left = Math.min(...xs);
  let top = Math.min(...ys);
  let width = Math.max(...xs) - left;
  let height = Math.max(...ys) - top;
  if (isMobileLineObject(obj)) {
    if (width < MOBILE_LINE_FRAME_MIN_PX) {
      left -= (MOBILE_LINE_FRAME_MIN_PX - width) / 2;
      width = MOBILE_LINE_FRAME_MIN_PX;
    }
    if (height < MOBILE_LINE_FRAME_MIN_PX) {
      top -= (MOBILE_LINE_FRAME_MIN_PX - height) / 2;
      height = MOBILE_LINE_FRAME_MIN_PX;
    }
    return { left, top, width, height };
  }
  if (width < 1 || height < 1) return null;
  return { left, top, width, height };
}
