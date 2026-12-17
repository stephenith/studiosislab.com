import { layoutReport } from "./layout";
import { insertReportBlock } from "./pageActions";
import { A4_MM, type InstitutionReport, type PageMarginsMm, type ReportBlock } from "./types";

/** Widest default image. The body is wider than this at the standard 20 mm margins. */
export const IMAGE_MAX_WIDTH_MM = 160;

const PROBE_SRC = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export type ImageFrameLimits = {
  contentWidthMm: number;
  contentHeightMm: number;
  maxWidthMm: number;
  maxHeightMm: number;
  minHeightMm: number;
};

/** Default frame for a newly inserted image, derived from the page's content box. */
export function imageFrameLimits(margins: PageMarginsMm): ImageFrameLimits {
  const contentWidthMm = Math.max(20, A4_MM.width - margins.left - margins.right);
  const contentHeightMm = Math.max(20, A4_MM.height - margins.top - margins.bottom);
  const maxWidthMm = Math.min(IMAGE_MAX_WIDTH_MM, contentWidthMm);
  const preferredHeight = Math.round(contentHeightMm * 0.4 * 10) / 10;
  const maxHeightMm = Math.min(110, contentHeightMm, Math.max(Math.min(100, contentHeightMm), preferredHeight));
  const minHeightMm = Math.min(40, maxHeightMm);
  return { contentWidthMm, contentHeightMm, maxWidthMm, maxHeightMm, minHeightMm };
}

function roundMm(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Proportional size at 96 dpi. Never stretches or upscales, and stays inside the page cap. */
export function cappedImageMm(widthPx: number, heightPx: number, margins: PageMarginsMm): { widthMm: number; heightMm: number } {
  const limits = imageFrameLimits(margins);
  const naturalW = (Math.max(0, widthPx) * 25.4) / 96;
  const naturalH = (Math.max(0, heightPx) * 25.4) / 96;
  if (naturalW < 1 || naturalH < 1) return { widthMm: 80, heightMm: 50 };
  const scale = Math.min(1, limits.maxWidthMm / naturalW, limits.maxHeightMm / naturalH);
  return { widthMm: roundMm(naturalW * scale), heightMm: roundMm(naturalH * scale) };
}

/**
 * Size a new image for the insertion point.
 * Stored millimetres are the size layout paints, so the width control matches the page.
 * An older report is not rewritten; only the returned size changes.
 */
export function fittedImageMm(
  report: InstitutionReport,
  pageIndex: number,
  afterBlockId: string | null,
  natural: { widthPx: number; heightPx: number },
): { widthMm: number; heightMm: number } {
  const capped = cappedImageMm(natural.widthPx, natural.heightPx, report.marginsMm);
  const limits = imageFrameLimits(report.marginsMm);
  try {
    const probe: ReportBlock = {
      id: "image-fit-probe",
      kind: "image",
      text: "",
      image: { src: PROBE_SRC, storagePath: null, widthMm: 1, heightMm: 1, alt: "" },
    };
    const drafted = insertReportBlock(report, pageIndex, probe, afterBlockId);
    const placed = layoutReport(drafted).pages.flatMap((page) => page.images).find((image) => image.blockId === probe.id);
    if (!placed) return capped;
    const gap = A4_MM.height - report.marginsMm.bottom - placed.y;
    let width = capped.widthMm;
    let height = capped.heightMm;
    if (height > gap + 0.05 && gap + 0.05 >= limits.minHeightMm) {
      const fittedHeight = Math.floor(gap * 10) / 10;
      const fit = Math.min(limits.maxWidthMm / width, fittedHeight / height, 1);
      width = roundMm(width * fit);
      height = roundMm(height * fit);
      if (height > gap) height = fittedHeight;
    } else if (width > limits.maxWidthMm) {
      const fit = limits.maxWidthMm / width;
      width = roundMm(width * fit);
      height = roundMm(height * fit);
    }
    return { widthMm: Math.max(1, width), heightMm: Math.max(1, height) };
  } catch {
    return capped;
  }
}
