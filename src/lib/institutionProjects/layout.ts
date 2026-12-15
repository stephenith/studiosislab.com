import { jsPDF } from "jspdf";
import {
  A4_MM,
  type FontStyleName,
  type InstitutionReport,
  type ReportBlock,
  type TextAlign,
} from "./types";

const PT_TO_MM = 25.4 / 72;

export type LaidLine = {
  blockId: string;
  text: string;
  sourceText: string;
  x: number;
  y: number;
  fontSizePt: number;
  fontStyle: FontStyleName;
  underline: boolean;
  widthMm: number;
  align: TextAlign;
};

export type LaidImage = {
  blockId: string;
  src: string;
  alt: string;
  x: number;
  y: number;
  widthMm: number;
  heightMm: number;
};

export type LaidPage = {
  index: number;
  kind: "cover" | "body";
  lines: LaidLine[];
  images: LaidImage[];
};

export type ReportLayout = {
  pages: LaidPage[];
  pageWidthMm: number;
  pageHeightMm: number;
};

type Measure = {
  width: (text: string, sizePt: number, style: FontStyleName) => number;
};

function fontStyleOf(block: ReportBlock): FontStyleName {
  const bold = Boolean(block.bold) || block.kind === "heading";
  const italic = Boolean(block.italic);
  if (bold && italic) return "bolditalic";
  if (bold) return "bold";
  if (italic) return "italic";
  return "normal";
}

function fontSizeOf(block: ReportBlock): number {
  if (block.fontSizePt && block.fontSizePt > 0) return block.fontSizePt;
  if (block.kind === "heading" && block.level === 2) return 14;
  if (block.kind === "heading") return 16;
  return 11;
}

function lineHeightMm(fontSizePt: number): number {
  return fontSizePt * PT_TO_MM * 1.35;
}

export function createJsPdfMeasure(): { pdf: jsPDF; measure: Measure } {
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: false });
  const measure: Measure = {
    width(text, sizePt, style) {
      pdf.setFont("helvetica", style);
      pdf.setFontSize(sizePt);
      return pdf.getTextWidth(text || "");
    },
  };
  return { pdf, measure };
}

type Wrapped = { sourceText: string; start: number; end: number };

function wrapSource(text: string, maxWidth: number, sizePt: number, style: FontStyleName, measure: Measure): Wrapped[] {
  if (!text) return [{ sourceText: "", start: 0, end: 0 }];
  const lines: Wrapped[] = [];
  let index = 0;
  while (index < text.length) {
    if (text[index] === "\n") {
      lines.push({ sourceText: "", start: index, end: index });
      index += 1;
      continue;
    }
    let end = index;
    let lastBreak = -1;
    while (end < text.length && text[end] !== "\n") {
      const next = end + 1;
      const slice = text.slice(index, next);
      if (next > index + 1 && measure.width(slice, sizePt, style) > maxWidth) break;
      if (text[end] === " ") lastBreak = end;
      end = next;
    }
    if (end >= text.length || text[end] === "\n") {
      const raw = text.slice(index, end);
      const trimmed = raw.replace(/[ \t]+$/g, "");
      lines.push({ sourceText: trimmed, start: index, end: index + trimmed.length });
      index = text[end] === "\n" ? end : end;
      continue;
    }
    if (lastBreak > index) {
      const trimmed = text.slice(index, lastBreak).replace(/[ \t]+$/g, "");
      lines.push({ sourceText: trimmed, start: index, end: index + trimmed.length });
      index = lastBreak + 1;
      continue;
    }
    const cut = Math.max(index + 1, end - 1);
    lines.push({ sourceText: text.slice(index, cut), start: index, end: cut });
    index = cut;
  }
  return lines.length ? lines : [{ sourceText: "", start: 0, end: 0 }];
}

function alignX(align: TextAlign, marginLeft: number, contentWidth: number, textWidth: number, indent: number): number {
  if (align === "center") return marginLeft + (contentWidth - textWidth) / 2;
  if (align === "right") return marginLeft + contentWidth - textWidth;
  return marginLeft + indent;
}

export function layoutReport(report: InstitutionReport, measure: Measure = createJsPdfMeasure().measure): ReportLayout {
  const pageWidth = A4_MM.width;
  const pageHeight = A4_MM.height;
  const margins = report.marginsMm;
  const contentWidth = Math.max(20, pageWidth - margins.left - margins.right);
  const contentBottom = pageHeight - margins.bottom;
  const pages: LaidPage[] = [];

  const startPage = (kind: "cover" | "body"): LaidPage => {
    const page: LaidPage = { index: pages.length, kind, lines: [], images: [] };
    pages.push(page);
    return page;
  };

  const cover = startPage("cover");
  let cursor = margins.top;
  const coverLines: Array<{ text: string; size: number; style: FontStyleName; gap: number }> = [];
  if (report.cover.logoSrc) {
    const logoH = 28;
    const logoW = 28;
    cover.images.push({
      blockId: "cover-logo",
      src: report.cover.logoSrc,
      alt: "Institution logo",
      x: margins.left + (contentWidth - logoW) / 2,
      y: cursor,
      widthMm: logoW,
      heightMm: logoH,
    });
    cursor += logoH + 6;
  }
  coverLines.push(
    { text: report.cover.institution || "Institution", size: 14, style: "bold", gap: 4 },
    { text: report.cover.projectTitle || report.title || "Project title", size: 22, style: "bold", gap: 8 },
    { text: "Academic project report", size: 11, style: "italic", gap: 8 }
  );
  const rows = [
    ["Student", report.cover.studentName],
    ["Student ID", report.cover.studentId],
    ["Course", report.cover.course],
    ["Department", report.cover.department],
    ["Supervisor", report.cover.supervisor],
    ["Academic year", report.cover.academicYear],
  ];
  for (const [label, value] of rows) {
    coverLines.push({ text: `${label}: ${value || "—"}`, size: 12, style: "normal", gap: 3 });
  }
  for (const row of coverLines) {
    const wrapped = wrapSource(row.text, contentWidth, row.size, row.style, measure);
    for (const piece of wrapped) {
      const height = lineHeightMm(row.size);
      if (cursor + height > contentBottom) break;
      const width = measure.width(piece.sourceText, row.size, row.style);
      cover.lines.push({
        blockId: "cover",
        text: piece.sourceText,
        sourceText: piece.sourceText,
        x: alignX("center", margins.left, contentWidth, width, 0),
        y: cursor + row.size * PT_TO_MM,
        fontSizePt: row.size,
        fontStyle: row.style,
        underline: false,
        widthMm: width,
        align: "center",
      });
      cursor += height;
    }
    cursor += row.gap;
  }

  let page = startPage("body");
  cursor = margins.top;
  let bodyHasContent = false;

  const newBodyPage = () => {
    page = startPage("body");
    cursor = margins.top;
    bodyHasContent = false;
  };

  const placeLine = (line: LaidLine, height: number) => {
    if (cursor + height > contentBottom && bodyHasContent) {
      newBodyPage();
    }
    line.y = cursor + line.fontSizePt * PT_TO_MM;
    page.lines.push(line);
    cursor += height;
    bodyHasContent = true;
  };

  report.blocks.forEach((block, blockIndex) => {
    if (block.kind === "pageBreak") {
      if (bodyHasContent) newBodyPage();
      return;
    }
    if (block.kind === "image" && block.image?.src) {
      const scale = Math.min(1, contentWidth / block.image.widthMm, (contentBottom - margins.top) / block.image.heightMm);
      const width = block.image.widthMm * scale;
      const height = block.image.heightMm * scale;
      if (cursor + height > contentBottom && bodyHasContent) newBodyPage();
      const image: LaidImage = {
        blockId: block.id,
        src: block.image.src,
        alt: block.image.alt || "Report image",
        x: margins.left + (contentWidth - width) / 2,
        y: cursor,
        widthMm: width,
        heightMm: height,
      };
      page.images.push(image);
      cursor += height + 3;
      bodyHasContent = true;
      return;
    }
    if (block.kind !== "heading" && block.kind !== "paragraph" && block.kind !== "list") return;
    const size = fontSizeOf(block);
    const style = fontStyleOf(block);
    const align = block.align || "left";
    const height = lineHeightMm(size);
    if (block.kind === "heading" && bodyHasContent) {
      if (cursor + 3 + height <= contentBottom) cursor += 3;
    }
    const items = block.kind === "list" ? block.text.split(/\n/).filter((item) => item.length > 0) : [block.text];
    const listItems = items.length ? items : [""];
    listItems.forEach((item, itemIndex) => {
      const prefix = block.kind === "list" ? (block.listKind === "number" ? `${itemIndex + 1}. ` : "• ") : "";
      const indent = block.kind === "list" ? 8 : 0;
      const available = Math.max(10, contentWidth - indent);
      const wrapped = wrapSource(item, available, size, style, measure);
      wrapped.forEach((piece, lineIndex) => {
        const drawnPrefix = lineIndex === 0 ? prefix : "";
        const drawn = `${drawnPrefix}${piece.sourceText}`;
        const width = measure.width(drawn, size, style);
        const line: LaidLine = {
          blockId: block.id,
          text: drawn,
          sourceText: piece.sourceText,
          x: alignX(align, margins.left, contentWidth, width, lineIndex === 0 ? 0 : indent),
          y: 0,
          fontSizePt: size,
          fontStyle: style,
          underline: Boolean(block.underline),
          widthMm: width,
          align,
        };
        if (lineIndex > 0 && align === "left") line.x = margins.left + indent;
        placeLine(line, height);
      });
    });
    if (blockIndex < report.blocks.length - 1 && cursor + 2 <= contentBottom && bodyHasContent) {
      cursor += block.kind === "heading" ? 2 : 1.5;
    }
  });

  for (const laid of pages) {
    const label = `Page ${laid.index + 1}`;
    const size = 9;
    const width = measure.width(label, size, "normal");
    laid.lines.push({
      blockId: "page-number",
      text: label,
      sourceText: "",
      x: (pageWidth - width) / 2,
      y: pageHeight - 8,
      fontSizePt: size,
      fontStyle: "normal",
      underline: false,
      widthMm: width,
      align: "center",
    });
  }

  return { pages, pageWidthMm: pageWidth, pageHeightMm: pageHeight };
}

export function sourceTextOfBlock(layout: ReportLayout, blockId: string): string {
  return layout.pages
    .flatMap((page) => page.lines)
    .filter((line) => line.blockId === blockId)
    .map((line) => line.sourceText)
    .join("");
}
