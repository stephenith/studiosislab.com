import { Rect, type Canvas } from "fabric";
import {
  IMAGE_CROP_DIM_ROLE,
  IMAGE_CROP_RECT_ROLE,
  computeAxisAlignedImageCrop,
  imageCropBlockedReason,
  type ImageCropPatch,
} from "@/lib/editor/imageCrop";

export type CropSessionState = {
  image: any;
  canvas: Canvas;
  dimTop: any;
  dimBottom: any;
  dimLeft: any;
  dimRight: any;
  cropRect: any;
  handlers: { moving: () => void; scaling: () => void; modified: () => void };
};

export type CropController = {
  begin(image?: any): { ok: true } | { ok: false; error: string };
  read(): { ok: true; image: any; patch: ImageCropPatch } | { ok: false; error: string };
  bounds(): { image: any; imageRect: { left: number; top: number; width: number; height: number }; cropRect: { left: number; top: number; width: number; height: number } } | null;
  end(restoreSelection: boolean): void;
  active(): boolean;
};

function normalizeCropRectScale(cropRect: any) {
  const scaleX = Number(cropRect.scaleX || 1);
  const scaleY = Number(cropRect.scaleY || 1);
  if (Math.abs(scaleX - 1) < 0.0001 && Math.abs(scaleY - 1) < 0.0001) return;
  cropRect.set({
    width: Math.max(1, Number(cropRect.width || 1) * scaleX),
    height: Math.max(1, Number(cropRect.height || 1) * scaleY),
    scaleX: 1,
    scaleY: 1,
  });
}

function updateCropDimRects(cropRect: any, dims: { dimTop: any; dimBottom: any; dimLeft: any; dimRight: any }, pageW: number, pageH: number) {
  const left = Math.max(0, Number(cropRect.left || 0));
  const top = Math.max(0, Number(cropRect.top || 0));
  const width = Math.max(1, Number(cropRect.width || 1));
  const height = Math.max(1, Number(cropRect.height || 1));
  const right = Math.min(pageW, left + width);
  const bottom = Math.min(pageH, top + height);
  dims.dimTop.set({ left: 0, top: 0, width: pageW, height: Math.max(0, top) });
  dims.dimBottom.set({ left: 0, top: Math.max(0, bottom), width: pageW, height: Math.max(0, pageH - bottom) });
  dims.dimLeft.set({ left: 0, top: Math.max(0, top), width: Math.max(0, left), height: Math.max(0, bottom - top) });
  dims.dimRight.set({ left: Math.max(0, right), top: Math.max(0, top), width: Math.max(0, pageW - right), height: Math.max(0, bottom - top) });
}

function clampCropRectToImageBounds(cropRect: any, image: any) {
  const imageRect = image.getBoundingRect?.(true, true);
  if (!imageRect) return;
  normalizeCropRectScale(cropRect);
  const minSize = 8;
  const maxW = Math.max(minSize, Number(imageRect.width || minSize));
  const maxH = Math.max(minSize, Number(imageRect.height || minSize));
  let width = Math.min(Math.max(minSize, Number(cropRect.width || minSize)), maxW);
  let height = Math.min(Math.max(minSize, Number(cropRect.height || minSize)), maxH);
  let left = Number(cropRect.left || imageRect.left);
  let top = Number(cropRect.top || imageRect.top);
  left = Math.max(imageRect.left, Math.min(left, imageRect.left + imageRect.width - width));
  top = Math.max(imageRect.top, Math.min(top, imageRect.top + imageRect.height - height));
  cropRect.set({ left, top, width, height, scaleX: 1, scaleY: 1 });
  cropRect.setCoords?.();
}

/**
 * The Resume image-crop rectangle: dashed frame, dimmed outside, Apply via
 * `read`, Cancel via `end`. Institution Projects uses the same rectangle.
 */
export function createCropController(options: {
  getCanvas: () => Canvas | null;
  getPageSize: () => { w: number; h: number };
  getActiveImage?: () => any;
  setApplying?: (value: boolean) => void;
  stateRef: { current: CropSessionState | null };
}): CropController {
  const end = (restoreSelection: boolean) => {
    const state = options.stateRef.current;
    if (!state) return;
    const { cropRect, dimTop, dimBottom, dimLeft, dimRight, image, handlers, canvas } = state;
    try {
      cropRect?.off?.("moving", handlers.moving);
      cropRect?.off?.("scaling", handlers.scaling);
      cropRect?.off?.("modified", handlers.modified);
    } catch {
      /* listener already gone */
    }
    options.setApplying?.(true);
    try {
      canvas?.remove?.(dimTop, dimBottom, dimLeft, dimRight, cropRect);
      if (restoreSelection && canvas && image) canvas.setActiveObject(image);
    } finally {
      options.setApplying?.(false);
    }
    options.stateRef.current = null;
    canvas?.requestRenderAll?.();
  };

  return {
    active: () => Boolean(options.stateRef.current),
    begin(imageArg?: any) {
      const canvas = options.getCanvas();
      if (!canvas || options.stateRef.current) return { ok: false, error: "Crop is already open." };
      const image = imageArg || options.getActiveImage?.();
      if (!image) return { ok: false, error: "Select an image before cropping." };
      const imageRect = image.getBoundingRect?.(true, true);
      if (!imageRect) return { ok: false, error: "Crop could not be calculated." };
      const blocked = imageCropBlockedReason(image);
      if (blocked) return { ok: false, error: blocked };
      const makeDim = () =>
        new Rect({
          left: 0,
          top: 0,
          width: 0,
          height: 0,
          fill: "rgba(15,23,42,0.18)",
          selectable: false,
          evented: false,
          excludeFromExport: true,
        }) as any;
      const mark = (obj: any, role: string) => {
        obj.role = role;
        obj.excludeFromExport = true;
        obj.data = { ...(obj.data || {}), role };
      };
      const dimTop = makeDim();
      const dimBottom = makeDim();
      const dimLeft = makeDim();
      const dimRight = makeDim();
      mark(dimTop, IMAGE_CROP_DIM_ROLE);
      mark(dimBottom, IMAGE_CROP_DIM_ROLE);
      mark(dimLeft, IMAGE_CROP_DIM_ROLE);
      mark(dimRight, IMAGE_CROP_DIM_ROLE);
      const cropRect = new Rect({
        left: imageRect.left,
        top: imageRect.top,
        width: imageRect.width,
        height: imageRect.height,
        fill: "rgba(59,130,246,0.06)",
        stroke: "#2563eb",
        strokeDashArray: [8, 6],
        strokeWidth: 2,
        hasRotatingPoint: false,
        lockRotation: true,
        transparentCorners: false,
        cornerColor: "#2563eb",
        cornerStrokeColor: "#ffffff",
        borderColor: "#2563eb",
        cornerSize: 10,
        originX: "left",
        originY: "top",
        excludeFromExport: true,
      }) as any;
      mark(cropRect, IMAGE_CROP_RECT_ROLE);
      const dims = { dimTop, dimBottom, dimLeft, dimRight };
      const sync = () => {
        const page = options.getPageSize();
        clampCropRectToImageBounds(cropRect, image);
        updateCropDimRects(cropRect, dims, page.w, page.h);
        canvas.requestRenderAll();
      };
      const handlers = { moving: sync, scaling: sync, modified: sync };
      cropRect.on("moving", handlers.moving);
      cropRect.on("scaling", handlers.scaling);
      cropRect.on("modified", handlers.modified);
      options.setApplying?.(true);
      try {
        canvas.add(dimTop);
        canvas.add(dimBottom);
        canvas.add(dimLeft);
        canvas.add(dimRight);
        canvas.add(cropRect);
        canvas.setActiveObject(cropRect);
        sync();
        cropRect.moveTo?.(Math.max(0, canvas.getObjects().length - 1));
      } finally {
        options.setApplying?.(false);
      }
      options.stateRef.current = { image, canvas, dimTop, dimBottom, dimLeft, dimRight, cropRect, handlers };
      canvas.requestRenderAll();
      return { ok: true };
    },
    read() {
      const state = options.stateRef.current;
      if (!state) return { ok: false, error: "Crop is not open." };
      clampCropRectToImageBounds(state.cropRect, state.image);
      const result = computeAxisAlignedImageCrop(state.image, state.cropRect);
      if (!result.ok) return result;
      return { ok: true, image: state.image, patch: result.patch };
    },
    bounds() {
      const state = options.stateRef.current;
      if (!state) return null;
      clampCropRectToImageBounds(state.cropRect, state.image);
      const imageRect = state.image.getBoundingRect?.(true, true);
      if (!imageRect) return null;
      return {
        image: state.image,
        imageRect: { left: imageRect.left, top: imageRect.top, width: imageRect.width, height: imageRect.height },
        cropRect: {
          left: Number(state.cropRect.left),
          top: Number(state.cropRect.top),
          width: Number(state.cropRect.width),
          height: Number(state.cropRect.height),
        },
      };
    },
    end,
  };
}
