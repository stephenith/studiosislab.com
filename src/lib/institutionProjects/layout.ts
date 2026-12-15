import { jsPDF } from "jspdf";
import {
  A4_MM,
  type FontStyleName,
  type InstitutionReport,
  type ReportBlock,
  type ReportFont,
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
  fontFamily: ReportFont;
  charSpaceMm: number;
};

export type LaidMark = { x: number; y: number; widthMm: number };

export type CoverWave = { rgb: [number, number, number]; points: Array<[number, number]> };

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
  rules: LaidMark[];
};

export type ReportLayout = {
  pages: LaidPage[];
  pageWidthMm: number;
  pageHeightMm: number;
};

type Measure = {
  width: (text: string, sizePt: number, style: FontStyleName, font?: ReportFont) => number;
};

export function blockFont(block: ReportBlock): ReportFont {
  return block.fontFamily || "helvetica";
}

export function coverWaves(): CoverWave[] {
  const wave = (base: number, amplitude: number, phase: number): Array<[number, number]> => {
    const points: Array<[number, number]> = [];
    for (let x = 0; x <= A4_MM.width; x += 6) {
      points.push([x, base + Math.sin((x / A4_MM.width) * Math.PI * 2 + phase) * amplitude]);
    }
    points.push([A4_MM.width, A4_MM.height], [0, A4_MM.height]);
    return points;
  };
  return [
    { rgb: [217, 240, 200], points: wave(262, 7, 0.4) },
    { rgb: [51, 141, 17], points: wave(278, 8, 1.1) },
  ];
}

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
    width(text, sizePt, style, font = "helvetica") {
      pdf.setFont(font, style);
      pdf.setFontSize(sizePt);
      return pdf.getTextWidth(text || "");
    },
  };
  return { pdf, measure };
}

type Wrapped = { sourceText: string; start: number; end: number };

function wrapSource(text: string, maxWidth: number, sizePt: number, style: FontStyleName, measure: Measure, font: ReportFont = "helvetica"): Wrapped[] {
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
      if (next > index + 1 && measure.width(slice, sizePt, style, font) > maxWidth) break;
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

function laidLine(partial: Omit<LaidLine, "fontFamily" | "charSpaceMm"> & { fontFamily?: ReportFont; charSpaceMm?: number }): LaidLine {
  return { fontFamily: partial.fontFamily || "helvetica", charSpaceMm: partial.charSpaceMm || 0, ...partial };
}

export function layoutReport(report: InstitutionReport, measure: Measure = createJsPdfMeasure().measure): ReportLayout {
  const pageWidth = A4_MM.width;
  const pageHeight = A4_MM.height;
  const margins = report.marginsMm;
  const contentWidth = Math.max(20, pageWidth - margins.left - margins.right);
  const contentBottom = pageHeight - margins.bottom;
  const pages: LaidPage[] = [];

  const startPage = (kind: "cover" | "body"): LaidPage => {
    const page: LaidPage = { index: pages.length, kind, lines: [], images: [], rules: [] };
    pages.push(page);
    return page;
  };

  const cover = startPage("cover");
  let cursor = margins.top;
  const coverBottom = Math.min(contentBottom, 252);
  if (report.cover.logoSrc) {
    const logoH = 24;
    const logoW = 24;
    cover.images.push({
      blockId: "cover-logo",
      src: report.cover.logoSrc,
      alt: "Institution logo",
      x: margins.left + (contentWidth - logoW) / 2,
      y: cursor,
      widthMm: logoW,
      heightMm: logoH,
    });
    cursor += logoH + 5;
  }
  const placeCoverRow = (text: string, size: number, style: FontStyleName, gap: number) => {
    const wrapped = wrapSource(text, contentWidth, size, style, measure);
    for (const piece of wrapped) {
      const height = lineHeightMm(size);
      if (cursor + height > coverBottom) return;
      const width = measure.width(piece.sourceText, size, style);
      cover.lines.push(
        laidLine({
          blockId: "cover",
          text: piece.sourceText,
          sourceText: piece.sourceText,
          x: alignX("center", margins.left, contentWidth, width, 0),
          y: cursor + size * PT_TO_MM,
          fontSizePt: size,
          fontStyle: style,
          underline: false,
          widthMm: width,
          align: "center",
        }),
      );
      cursor += height;
    }
    cursor += gap;
  };
  const placeRule = () => {
    cursor += 1.5;
    cover.rules.push({ x: margins.left + contentWidth * 0.18, y: cursor, widthMm: contentWidth * 0.64 });
    cursor += 4;
  };
  placeCoverRow(report.cover.institution || "Institution", 13, "bold", 3);
  placeRule();
  placeCoverRow(report.cover.projectTitle || report.title || "Project title", 22, "bold", 2);
  placeCoverRow("Project Report", 12, "normal", 2);
  placeRule();
  placeCoverRow(`Student name: ${report.cover.studentName || "—"}`, 12, "bold", 2);
  placeCoverRow(`Supervisor: ${report.cover.supervisor || "—"}`, 12, "bold", 3);
  placeCoverRow(`Student ID: ${report.cover.studentId || "—"}`, 11, "normal", 1.5);
  placeCoverRow(`Course: ${report.cover.course || "—"}`, 11, "normal", 1.5);
  placeCoverRow(`Department: ${report.cover.department || "—"}`, 11, "normal", 1.5);
  placeCoverRow(`Academic year: ${report.cover.academicYear || "—"}`, 11, "normal", 1.5);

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
    const font = blockFont(block);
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
      const wrapped = wrapSource(item, available, size, style, measure, font);
      wrapped.forEach((piece, lineIndex) => {
        const drawnPrefix = lineIndex === 0 ? prefix : "";
        const drawn = `${drawnPrefix}${piece.sourceText}`;
        const width = measure.width(drawn, size, style, font);
        const last = lineIndex === wrapped.length - 1;
        const line = laidLine({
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
          fontFamily: font,
        });
        if (lineIndex > 0 && (align === "left" || align === "justify")) line.x = margins.left + indent;
        if (align === "justify" && !last && drawn.length > 1) {
          const target = contentWidth;
          const extra = Math.max(0, target - width);
          line.x = margins.left;
          line.charSpaceMm = extra / (drawn.length - 1);
          line.widthMm = target;
        }
        placeLine(line, height);
      });
    });
    if (blockIndex < report.blocks.length - 1 && cursor + 2 <= contentBottom && bodyHasContent) {
      cursor += block.kind === "heading" ? 2 : 1.5;
    }
  });

  for (const laid of pages) {
    if (laid.kind === "cover") continue;
    const label = `Page ${laid.index + 1}`;
    const size = 9;
    const width = measure.width(label, size, "normal");
    laid.lines.push(
      laidLine({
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
      }),
    );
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
