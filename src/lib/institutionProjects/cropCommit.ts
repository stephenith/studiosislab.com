import { cropFlowHeightMm } from "@/lib/selection/session";
import type { ImageCrop, ReportBlock } from "./types";

export type CropCommit = {
  pageIndex: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  previousTopMm: number;
  previousHeightMm: number;
  crop: ImageCrop;
};

/** Stores the crop rectangle as the painted frame and keeps the flow slot clear of it. */
export function applyCropToBlock(block: ReportBlock, edit: CropCommit): ReportBlock {
  if (!block.image) return block;
  const heightMm = cropFlowHeightMm({
    previousFlowHeightMm: block.image.heightMm,
    previousTopMm: edit.previousTopMm,
    previousHeightMm: edit.previousHeightMm,
    frame: { y: edit.yMm, height: edit.heightMm },
  });
  return {
    ...block,
    placement: {
      pageIndex: edit.pageIndex,
      xMm: edit.xMm,
      yMm: edit.yMm,
      widthMm: edit.widthMm,
      heightMm: edit.heightMm,
    },
    image: {
      ...block.image,
      widthMm: edit.widthMm,
      heightMm,
      crop: edit.crop,
    },
  };
}

/** Size shown for the width control. A crop’s painted frame wins over its flow slot. */
export function shownImageSize(block: ReportBlock): { width: number; height: number } | null {
  const image = block.image;
  if (!image) return null;
  if (image.crop && block.placement?.widthMm && block.placement.heightMm) {
    return { width: block.placement.widthMm, height: block.placement.heightMm };
  }
  return { width: image.widthMm, height: image.heightMm };
}

export function resizedImageFrame(block: ReportBlock, requestedWidthMm: number) {
  const image = block.image;
  const shown = shownImageSize(block);
  if (!image || !shown) return null;
  const ratio = shown.height / Math.max(0.1, shown.width);
  const width = Math.min(170, Math.max(20, requestedWidthMm));
  const heightMm = Math.round(width * ratio * 10) / 10;
  const flowScale = image.heightMm / Math.max(0.1, shown.height);
  const flowHeight = Math.round(heightMm * flowScale * 10) / 10;
  return {
    image: { ...image, widthMm: width, heightMm: flowHeight },
    placement: block.placement ? { ...block.placement, widthMm: width, heightMm } : undefined,
  };
}
