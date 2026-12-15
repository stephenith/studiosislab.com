import { jsPDF } from "jspdf";
import { coverWaves, layoutReport, type LaidImage, type LaidLine, type LaidPage, type ReportLayout } from "./layout";
import type { InstitutionReport } from "./types";

function drawLine(pdf: jsPDF, line: LaidLine) {
  pdf.setFont(line.fontFamily || "helvetica", line.fontStyle);
  pdf.setFontSize(line.fontSizePt);
  pdf.setTextColor(20);
  const options = line.charSpaceMm ? { charSpace: line.charSpaceMm } : undefined;
  pdf.text(line.text, line.x, line.y, options);
  if (line.underline && line.text) {
    const underlineY = line.y + 0.6;
    pdf.setDrawColor(20);
    pdf.setLineWidth(0.15);
    pdf.line(line.x, underlineY, line.x + line.widthMm, underlineY);
  }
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
  try {
    pdf.addImage(image.src, imageFormat(image.src), image.x, image.y, image.widthMm, image.heightMm);
  } catch {
    pdf.setDrawColor(180);
    pdf.rect(image.x, image.y, image.widthMm, image.heightMm);
  }
}

export function renderLayoutToPdf(layout: ReportLayout): jsPDF {
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: false });
  layout.pages.forEach((page, index) => {
    if (index > 0) pdf.addPage();
    drawCoverArt(pdf, page);
    for (const image of page.images) drawImage(pdf, image);
    for (const line of page.lines) drawLine(pdf, line);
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
