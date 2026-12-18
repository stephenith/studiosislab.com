import { jsPDF } from "jspdf";
import { coverWaves, layoutReport, type LaidImage, type LaidLine, type LaidPage, type ReportLayout } from "./layout";
import { BORDER_DASH_MM, GUIDE_COLOR, GUIDE_STROKE_MM, borderFrames, guideLines } from "./pageChrome";
import { registerLayoutFonts, selectPdfFont } from "./projectFonts";
import type { InstitutionReport } from "./types";

function rgbOf(color: string | undefined): [number, number, number] {
  const match = /^#([0-9a-fA-F]{6})$/.exec(color || "");
  if (!match) return [20, 20, 20];
  return [parseInt(match[1].slice(0, 2), 16), parseInt(match[1].slice(2, 4), 16), parseInt(match[1].slice(4, 6), 16)];
}

function withOpacity(pdf: jsPDF, opacity: number | undefined, draw: () => void) {
  const faded = opacity != null && opacity < 1;
  if (faded) {
    pdf.saveGraphicsState();
    const state = new (pdf as jsPDF & { GState: new (options: { opacity: number }) => object }).GState({ opacity: Math.max(0, Math.min(1, opacity)) });
    (pdf as jsPDF & { setGState: (state: object) => void }).setGState(state);
  }
  draw();
  if (faded) pdf.restoreGraphicsState();
}

function drawLine(pdf: jsPDF, line: LaidLine) {
  const custom = Boolean(line.color);
  const [red, green, blue] = rgbOf(line.color);
  withOpacity(pdf, line.opacity, () => {
    selectPdfFont(pdf, line.fontFamily || "helvetica", line.fontStyle);
    pdf.setFontSize(line.fontSizePt);
    if (custom) pdf.setTextColor(red, green, blue);
    else pdf.setTextColor(20);
    const options = line.charSpaceMm ? { charSpace: line.charSpaceMm } : undefined;
    pdf.text(line.text, line.x, line.y, options);
    if (line.underline && line.text) {
      const underlineY = line.y + 0.6;
      if (custom) pdf.setDrawColor(red, green, blue);
      else pdf.setDrawColor(20);
      pdf.setLineWidth(0.15);
      pdf.line(line.x, underlineY, line.x + line.widthMm, underlineY);
    }
  });
}

function drawCoverArt(pdf: jsPDF, page: LaidPage) {
  if (page.kind !== "cover") return;
  for (const wave of coverWaves()) {
    const [first, ...rest] = wave.points;
    if (!first) continue;
    const relative = rest.map((point, index) => {
      const previous = index === 0 ? first : rest[index - 1];
      return [point[0] - previous[0], point[1] - previous[1]];
    });
    pdf.setFillColor(wave.rgb[0], wave.rgb[1], wave.rgb[2]);
    pdf.lines(relative, first[0], first[1], [1, 1], "F", true);
  }
  pdf.setDrawColor(51, 141, 17);
  pdf.setLineWidth(0.35);
  for (const rule of page.rules) {
    pdf.line(rule.x, rule.y, rule.x + rule.widthMm, rule.y);
  }
}

function imageFormat(src: string): "PNG" | "JPEG" | "WEBP" {
  const lower = src.slice(0, 40).toLowerCase();
  if (lower.includes("image/jpeg") || lower.includes("image/jpg")) return "JPEG";
  if (lower.includes("image/webp")) return "WEBP";
  return "PNG";
}

function drawImage(pdf: jsPDF, image: LaidImage) {
  if (!image.src) return;
  withOpacity(pdf, image.opacity, () => {
    const crop = image.crop;
    const cropped = crop && crop.width > 0 && crop.height > 0 && (crop.x > 0.001 || crop.y > 0.001 || crop.width < 0.999 || crop.height < 0.999);
    try {
      if (!cropped || !crop) {
        pdf.addImage(image.src, imageFormat(image.src), image.x, image.y, image.widthMm, image.heightMm);
        return;
      }
      pdf.saveGraphicsState();
      pdf.rect(image.x, image.y, image.widthMm, image.heightMm);
      pdf.clip();
      const fullWidth = image.widthMm / crop.width;
      const fullHeight = image.heightMm / crop.height;
      pdf.addImage(image.src, imageFormat(image.src), image.x - crop.x * fullWidth, image.y - crop.y * fullHeight, fullWidth, fullHeight);
      pdf.restoreGraphicsState();
    } catch {
      pdf.setDrawColor(180);
      pdf.rect(image.x, image.y, image.widthMm, image.heightMm);
    }
  });
}

function drawPageChrome(pdf: jsPDF, page: LaidPage, layout: ReportLayout, layer: "guides" | "border") {
  if (layer === "guides") {
    if (!page.chrome.guides) return;
    const [red, green, blue] = rgbOf(GUIDE_COLOR);
    pdf.setDrawColor(red, green, blue);
    pdf.setLineWidth(GUIDE_STROKE_MM);
    withOpacity(pdf, page.chrome.guideOpacity, () => {
      for (const line of guideLines(layout.pageWidthMm, layout.pageHeightMm, layout.marginsMm)) {
        pdf.line(line.x1, line.y, line.x2, line.y);
      }
    });
    return;
  }
  const frames = borderFrames(layout.pageWidthMm, layout.pageHeightMm, page.chrome);
  if (!frames.length) return;
  const [red, green, blue] = rgbOf(page.chrome.borderColor);
  pdf.setDrawColor(red, green, blue);
  pdf.setLineWidth(page.chrome.borderThicknessMm);
  withOpacity(pdf, page.chrome.borderOpacity, () => {
    for (const frame of frames) {
      pdf.setLineDashPattern(frame.dotted ? [...BORDER_DASH_MM] : [], 0);
      pdf.rect(frame.x, frame.y, frame.width, frame.height, "S");
    }
    pdf.setLineDashPattern([], 0);
  });
}

export function renderLayoutToPdf(layout: ReportLayout): jsPDF {
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: false });
  const lines = layout.pages.flatMap((page) => [
    ...page.lines,
    ...page.overlays.filter((item) => item.kind === "line").map((item) => item.line),
  ]);
  registerLayoutFonts(pdf, lines);
  layout.pages.forEach((page, index) => {
    if (index > 0) pdf.addPage();
    drawPageChrome(pdf, page, layout, "guides");
    drawCoverArt(pdf, page);
    for (const image of page.images) if (!image.positioned) drawImage(pdf, image);
    for (const line of page.lines) if (!line.positioned) drawLine(pdf, line);
    for (const item of page.overlays) {
      if (item.kind === "image") drawImage(pdf, item.image);
      else drawLine(pdf, item.line);
    }
    drawPageChrome(pdf, page, layout, "border");
  });
  return pdf;
}

export function exportReportPdf(report: InstitutionReport): Blob {
  const layout = layoutReport(report);
  return renderLayoutToPdf(layout).output("blob");
}

export function exportReportPdfBytes(report: InstitutionReport): Uint8Array {
  const layout = layoutReport(report);
  const buffer = renderLayoutToPdf(layout).output("arraybuffer");
  return new Uint8Array(buffer);
}
