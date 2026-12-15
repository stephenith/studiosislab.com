import { jsPDF } from "jspdf";
import { layoutReport, type LaidImage, type LaidLine, type ReportLayout } from "./layout";
import type { InstitutionReport } from "./types";

function drawLine(pdf: jsPDF, line: LaidLine) {
  pdf.setFont("helvetica", line.fontStyle);
  pdf.setFontSize(line.fontSizePt);
  pdf.setTextColor(20);
  pdf.text(line.text, line.x, line.y);
  if (line.underline && line.text) {
    const underlineY = line.y + 0.6;
    pdf.setDrawColor(20);
    pdf.setLineWidth(0.15);
    pdf.line(line.x, underlineY, line.x + line.widthMm, underlineY);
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
