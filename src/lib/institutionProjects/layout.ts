import { jsPDF } from "jspdf";
import {
  A4_MM,
  type BlockPlacement,
  type CoverFieldKey,
  type CoverFields,
  type FontStyleName,
  type ImageCrop,
  type InstitutionReport,
  type PageChrome,
  type PageMarginsMm,
  type ReportBlock,
  type TextAlign,
  type TextPaint,
} from "./types";
import { resolvePageChrome } from "./pageChrome";
import { ProjectFontPendingError, blockFace, facesIn, projectFontsReady, registerLayoutFonts, resolvePaintFace, selectPdfFont, type ResolvedFace } from "./projectFonts";

const PT_TO_MM = 25.4 / 72;

export type LaidLine = {
  blockId: string;
  text: string;
  sourceText: string;
  x: number;
  y: number;
  fontSizePt: number;
  fontStyle: string;
  fontWeight: number;
  fontItalic: boolean;
  underline: boolean;
  widthMm: number;
  align: TextAlign;
  fontFamily: string;
  charSpaceMm: number;
  itemIndex: number;
  from: number;
  to: number;
  color?: string;
  opacity?: number;
  lineSpacing?: number;
  selectKey?: string;
  /** Painted after flowing content, in block order. */
  positioned?: boolean;
  frameWidthMm?: number;
  /** Width the line was wrapped to. The selection text box uses this, not the glyph width. */
  wrapWidthMm?: number;
  coverField?: CoverFieldKey;
  coverExtraId?: string;
  coverLabel?: string;
  coverValue?: string;
  coverPlaceholder?: string;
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
  opacity?: number;
  selectKey?: string;
  crop?: ImageCrop;
  /** Painted after flowing content, in block order. */
  positioned?: boolean;
};

export type LaidOverlay = { kind: "image"; image: LaidImage } | { kind: "line"; line: LaidLine };

export type LaidPage = {
  index: number;
  kind: "cover" | "body";
  lines: LaidLine[];
  images: LaidImage[];
  rules: LaidMark[];
  /**
   * Positioned objects, after flowing content, in document order.
   * Later blocks paint above earlier blocks. Text and images in this list
   * also appear in lines/images with positioned set, for selection.
   */
  overlays: LaidOverlay[];
  placedBlockIds: string[];
  openedByBlock: number | null;
  /** Stable decoration identity. Overflow pages use continue:<block id>:<n>, not the page index. */
  chromeKey: string;
  chrome: PageChrome;
};

export type ReportLayout = {
  pages: LaidPage[];
  pageWidthMm: number;
  pageHeightMm: number;
  marginsMm: PageMarginsMm;
};

type Measure = {
  width: (text: string, sizePt: number, style: string, font?: string) => number;
};

export function blockFont(block: ReportBlock): string {
  return blockFace(block).family;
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

function fontSizeOf(block: ReportBlock): number {
  if (block.fontSizePt && block.fontSizePt > 0) return block.fontSizePt;
  if (block.kind === "heading" && block.level === 3) return 12;
  if (block.kind === "heading" && block.level === 2) return 14;
  if (block.kind === "heading") return 16;
  return 11;
}

function lineHeightMm(fontSizePt: number, spacing = 1.35): number {
  return fontSizePt * PT_TO_MM * spacing;
}

/** Keep a box inside the A4 page. Dimensions are millimetres. */
export function clampBox(
  box: { x: number; y: number; width: number; height: number },
  pageWidth = A4_MM.width,
  pageHeight = A4_MM.height,
) {
  const width = Math.min(pageWidth, Math.max(8, box.width));
  const height = Math.min(pageHeight, Math.max(4, box.height));
  return {
    x: Math.min(Math.max(0, box.x), pageWidth - width),
    y: Math.min(Math.max(0, box.y), pageHeight - height),
    width,
    height,
  };
}

/** Convert a pointer position into page millimetres using the rendered page rectangle. */
export function pointerToPageMm(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  pageWidth = A4_MM.width,
  pageHeight = A4_MM.height,
) {
  return {
    xMm: ((clientX - rect.left) / Math.max(1, rect.width)) * pageWidth,
    yMm: ((clientY - rect.top) / Math.max(1, rect.height)) * pageHeight,
  };
}

export function clampCrop(crop: ImageCrop): ImageCrop {
  const width = Math.min(1, Math.max(0.05, crop.width));
  const height = Math.min(1, Math.max(0.05, crop.height));
  return {
    x: Math.min(Math.max(0, crop.x), 1 - width),
    y: Math.min(Math.max(0, crop.y), 1 - height),
    width,
    height,
  };
}

export function blockSpansPages(layout: ReportLayout, blockId: string): boolean {
  const indexes = new Set<number>();
  for (const page of layout.pages) {
    const present = page.lines.some((line) => line.blockId === blockId) || page.images.some((image) => image.blockId === blockId);
    if (present) indexes.add(page.index);
  }
  return indexes.size > 1;
}

function trackedMeasure(measure: Measure, tracking: number): Measure {
  if (!tracking) return measure;
  return {
    width(text, sizePt, style, font) {
      return measure.width(text, sizePt, style, font) + tracking * Math.max(0, (text || "").length - 1);
    },
  };
}

function coverFace(paint: TextPaint | undefined, fallback: FontStyleName): ResolvedFace {
  const fallbackBold = fallback === "bold" || fallback === "bolditalic";
  const fallbackItalic = fallback === "italic" || fallback === "bolditalic";
  return resolvePaintFace(
    {
      fontFamily: paint?.fontFamily,
      bold: paint?.bold != null ? paint.bold : fallbackBold,
      italic: paint?.italic != null ? paint.italic : fallbackItalic,
      fontWeight: paint?.fontWeight,
      fontVariantId: paint?.fontVariantId,
    },
    false,
  );
}

export function createJsPdfMeasure(report: InstitutionReport): { pdf: jsPDF; measure: Measure } {
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: false });
  registerLayoutFonts(pdf, facesIn(report).map((face) => ({ fontFamily: face.family, fontStyle: face.style })));
  const measure: Measure = {
    width(text, sizePt, style, font = "helvetica") {
      selectPdfFont(pdf, font, style);
      pdf.setFontSize(sizePt);
      return pdf.getTextWidth(text || "");
    },
  };
  return { pdf, measure };
}

type Wrapped = { sourceText: string; start: number; end: number; next: number };

export function listItems(text: string): string[] {
  if (!text) return [""];
  const items = text.split("\n");
  return items.length ? items : [""];
}

export function listMarker(text: string, sourceText: string): string {
  if (text === `• ${sourceText}`) return "• ";
  const numbered = /^(\d+)\. /.exec(text);
  if (numbered && text.slice(numbered[0].length) === sourceText) return numbered[0];
  return "";
}

function wrapSource(text: string, maxWidth: number, sizePt: number, style: string, measure: Measure, font = "helvetica"): Wrapped[] {
  if (!text) return [{ sourceText: "", start: 0, end: 0, next: 0 }];
  const lines: Wrapped[] = [];
  let index = 0;
  while (index < text.length) {
    if (text[index] === "\n") {
      lines.push({ sourceText: "", start: index, end: index, next: index + 1 });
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
      lines.push({ sourceText: trimmed, start: index, end: index + trimmed.length, next: end });
      index = end;
      continue;
    }
    if (lastBreak > index) {
      const trimmed = text.slice(index, lastBreak).replace(/[ \t]+$/g, "");
      lines.push({ sourceText: trimmed, start: index, end: index + trimmed.length, next: lastBreak + 1 });
      index = lastBreak + 1;
      continue;
    }
    const cut = Math.max(index + 1, end - 1);
    lines.push({ sourceText: text.slice(index, cut), start: index, end: cut, next: cut });
    index = cut;
  }
  return lines.length ? lines : [{ sourceText: "", start: 0, end: 0, next: 0 }];
}

function alignX(align: TextAlign, marginLeft: number, contentWidth: number, textWidth: number, indent: number): number {
  if (align === "center") return marginLeft + (contentWidth - textWidth) / 2;
  if (align === "right") return marginLeft + contentWidth - textWidth;
  return marginLeft + indent;
}

function laidLine(partial: Omit<LaidLine, "fontFamily" | "fontWeight" | "fontItalic" | "charSpaceMm" | "itemIndex" | "from" | "to"> & Partial<Pick<LaidLine, "fontFamily" | "fontWeight" | "fontItalic" | "charSpaceMm" | "itemIndex" | "from" | "to">>): LaidLine {
  const style = partial.fontStyle;
  return {
    ...partial,
    fontFamily: partial.fontFamily || "helvetica",
    fontWeight: partial.fontWeight ?? (style === "bold" || style === "bolditalic" ? 700 : 400),
    fontItalic: partial.fontItalic ?? (style === "italic" || style === "bolditalic"),
    charSpaceMm: partial.charSpaceMm || 0,
    itemIndex: partial.itemIndex || 0,
    from: partial.from || 0,
    to: partial.to || 0,
  };
}

export function layoutReport(report: InstitutionReport, suppliedMeasure?: Measure): ReportLayout {
  if (!projectFontsReady(report)) throw new ProjectFontPendingError(["the selected font"]);
  const measure = suppliedMeasure ?? createJsPdfMeasure(report).measure;
  const pageWidth = A4_MM.width;
  const pageHeight = A4_MM.height;
  const margins = report.marginsMm;
  const contentWidth = Math.max(20, pageWidth - margins.left - margins.right);
  const contentBottom = pageHeight - margins.bottom;
  const pages: LaidPage[] = [];

  const startPage = (kind: "cover" | "body", openedByBlock: number | null, chromeKey: string): LaidPage => {
    const page: LaidPage = {
      index: pages.length,
      kind,
      lines: [],
      images: [],
      rules: [],
      overlays: [],
      placedBlockIds: [],
      openedByBlock,
      chromeKey,
      chrome: resolvePageChrome(report.pageChrome, chromeKey),
    };
    pages.push(page);
    return page;
  };

  const paintCover = (target: LaidPage, fields: CoverFields, lineBlockId: string, logoBlockId: string) => {
    let coverCursor = margins.top;
    const coverBottom = Math.min(contentBottom, 252);
    if (fields.logoSrc) {
      const logoH = 24;
      const logoW = 24;
      target.images.push({
        blockId: logoBlockId,
        src: fields.logoSrc,
        alt: "Institution logo",
        x: margins.left + (contentWidth - logoW) / 2,
        y: coverCursor,
        widthMm: logoW,
        heightMm: logoH,
        opacity: undefined,
        selectKey: `logo:${logoBlockId}`,
      });
      coverCursor += logoH + 5;
    }
    const omitted = new Set(fields.omittedFields || []);
    const extras = fields.extraRows || [];
    const placeCoverRow = (
      text: string,
      size: number,
      style: FontStyleName,
      gap: number,
      meta?: { field?: CoverFieldKey; extraId?: string; label?: string; value?: string; placeholder?: string; paint?: TextPaint },
    ) => {
      const paint = meta?.paint;
      const usedSize = paint?.fontSizePt && paint.fontSizePt > 0 ? paint.fontSizePt : size;
      const face = coverFace(paint, style);
      const align = paint?.align || "center";
      const tracking = align === "justify" ? 0 : paint?.letterSpacingMm || 0;
      const spacing = paint?.lineSpacing && paint.lineSpacing > 0 ? paint.lineSpacing : 1.35;
      const usedMeasure = tracking ? trackedMeasure(measure, tracking) : measure;
      const wrapped = wrapSource(text, contentWidth, usedSize, face.style, usedMeasure, face.family);
      for (const piece of wrapped) {
        const height = lineHeightMm(usedSize, spacing);
        if (coverCursor + height > coverBottom) return;
        const width = usedMeasure.width(piece.sourceText, usedSize, face.style, face.family);
        target.lines.push(
          laidLine({
            blockId: lineBlockId,
            text: piece.sourceText,
            sourceText: piece.sourceText,
            x: alignX(align, margins.left, contentWidth, width, 0),
            y: coverCursor + usedSize * PT_TO_MM,
            fontSizePt: usedSize,
            fontStyle: face.style,
            fontWeight: face.weight,
            fontItalic: face.italic,
            underline: Boolean(paint?.underline),
            widthMm: width,
            align,
            fontFamily: face.family,
            charSpaceMm: tracking,
            color: paint?.color,
            opacity: paint?.opacity,
            lineSpacing: spacing,
            selectKey: meta?.extraId ? `extra:${lineBlockId}:${meta.extraId}` : meta?.field ? `field:${lineBlockId}:${meta.field}` : undefined,
            coverField: meta?.field,
            coverExtraId: meta?.extraId,
            coverLabel: meta?.label,
            coverValue: meta?.value,
            coverPlaceholder: meta?.placeholder,
          }),
        );
        coverCursor += height;
      }
      coverCursor += gap;
    };
    const placeField = (
      field: CoverFieldKey,
      label: string,
      value: string,
      placeholder: string,
      size: number,
      style: FontStyleName,
      gap: number,
    ) => {
      if (!omitted.has(field)) {
        const shown = value || placeholder;
        placeCoverRow(label ? `${label}${shown}` : shown, size, style, gap, {
          field,
          label,
          value,
          placeholder,
          paint: fields.fieldStyles?.[field],
        });
      }
      for (const extra of extras.filter((item) => item.after === field)) {
        placeCoverRow(extra.text || "Additional line", size, style, gap, {
          field,
          extraId: extra.id,
          value: extra.text,
          placeholder: "Additional line",
          paint: extra,
        });
      }
    };
    const placeRule = () => {
      coverCursor += 1.5;
      target.rules.push({ x: margins.left + contentWidth * 0.18, y: coverCursor, widthMm: contentWidth * 0.64 });
      coverCursor += 4;
    };
    placeField("institution", "", fields.institution, "Institution", 13, "bold", 3);
    placeRule();
    placeField("projectTitle", "", fields.projectTitle, report.title || "Project title", 22, "bold", 2);
    placeCoverRow("Project Report", 12, "normal", 2);
    placeRule();
    placeField("studentName", "Student name: ", fields.studentName, "—", 12, "bold", 2);
    placeField("supervisor", "Supervisor: ", fields.supervisor, "—", 12, "bold", 3);
    placeField("studentId", "Student ID: ", fields.studentId, "—", 11, "normal", 1.5);
    placeField("course", "Course: ", fields.course, "—", 11, "normal", 1.5);
    placeField("department", "Department: ", fields.department, "—", 11, "normal", 1.5);
    placeField("academicYear", "Academic year: ", fields.academicYear, "—", 11, "normal", 1.5);
    if (lineBlockId !== "cover" && !target.placedBlockIds.includes(lineBlockId)) target.placedBlockIds.push(lineBlockId);
  };

  if (!report.coverHidden) {
    paintCover(startPage("cover", null, "cover"), report.cover, "cover", "cover-logo");
  }

  let page: LaidPage | null = startPage("body", null, "flow");
  let cursor = margins.top;
  let bodyHasContent = false;
  let sectionKey: string | null = null;
  let placingBlockId: string | null = null;
  const continuations = new Map<string, number>();

  const noteBlock = (blockId: string) => {
    if (!page || !blockId || blockId === "page-number" || blockId === "cover") return;
    if (!page.placedBlockIds.includes(blockId)) page.placedBlockIds.push(blockId);
  };

  const newBodyPage = (openedByBlock: number | null, reason: "break" | "overflow" | "section") => {
    let chromeKey = "flow";
    if (reason === "break" && openedByBlock != null) {
      const opener = report.blocks[openedByBlock];
      chromeKey = opener ? `block:${opener.id}` : "flow";
    } else if (reason === "overflow") {
      const blockId = placingBlockId || "page";
      const count = (continuations.get(blockId) || 0) + 1;
      continuations.set(blockId, count);
      chromeKey = `continue:${blockId}:${count}`;
    } else {
      chromeKey = sectionKey || `section:${placingBlockId || "body"}`;
      sectionKey = null;
    }
    page = startPage("body", openedByBlock, chromeKey);
    cursor = margins.top;
    bodyHasContent = false;
  };

  let reserveFlow = false;
  const positioned: Array<{ pageIndex: number; item: LaidOverlay }> = [];

  const placeLine = (line: LaidLine, height: number) => {
    if (!page) newBodyPage(null, "section");
    if (cursor + height > contentBottom && bodyHasContent) {
      newBodyPage(null, "overflow");
    }
    line.y = cursor + line.fontSizePt * PT_TO_MM;
    noteBlock(line.blockId);
    if (!reserveFlow) page!.lines.push(line);
    cursor += height;
    bodyHasContent = true;
  };

  const queuePositioned = (pageIndex: number, item: LaidOverlay) => {
    positioned.push({ pageIndex, item });
  };

  const emptyBody = (candidate: LaidPage | null) =>
    Boolean(candidate && candidate.kind === "body" && candidate.lines.length === 0 && candidate.images.length === 0 && candidate.placedBlockIds.length === 0);

  report.blocks.forEach((block, blockIndex) => {
    placingBlockId = block.id;
    if (block.kind === "coverPage" && block.cover) {
      if (emptyBody(page)) pages.pop();
      paintCover(startPage("cover", blockIndex, `block:${block.id}`), block.cover, block.id, block.id);
      page = null;
      sectionKey = `after:${block.id}`;
      bodyHasContent = false;
      return;
    }
    if (block.kind === "pageBreak") {
      if (!page) {
        startPage("body", blockIndex, `block:${block.id}`);
        page = startPage("body", null, `after:${block.id}`);
        sectionKey = null;
        cursor = margins.top;
        bodyHasContent = false;
        return;
      }
      newBodyPage(blockIndex, "break");
      return;
    }
    if (!page) newBodyPage(null, "section");
    if (block.kind === "image" && block.image?.src) {
      const scale = Math.min(1, contentWidth / block.image.widthMm, (contentBottom - margins.top) / block.image.heightMm);
      const width = block.image.widthMm * scale;
      const height = block.image.heightMm * scale;
      if (cursor + height > contentBottom && bodyHasContent) newBodyPage(null, "overflow");
      const image: LaidImage = {
        blockId: block.id,
        src: block.image.src,
        alt: block.image.alt || "Report image",
        x: margins.left + (contentWidth - width) / 2,
        y: cursor,
        widthMm: width,
        heightMm: height,
        opacity: block.image.opacity,
        crop: block.image.crop,
        selectKey: `image:${block.id}`,
      };
      noteBlock(block.id);
      if (!page) return;
      cursor += height + 3;
      bodyHasContent = true;
      if (block.placement) {
        const box = clampBox({
          x: block.placement.xMm,
          y: block.placement.yMm,
          width: block.placement.widthMm || block.image.widthMm,
          height: block.placement.heightMm || block.image.heightMm,
        });
        const placed: LaidImage = {
          ...image,
          x: box.x,
          y: box.y,
          widthMm: box.width,
          heightMm: box.height,
          crop: block.image.crop,
          positioned: true,
        };
        queuePositioned(block.placement.pageIndex, { kind: "image", image: placed });
        return;
      }
      page.images.push(image);
      return;
    }
    if (block.kind !== "heading" && block.kind !== "paragraph" && block.kind !== "list") return;
    const placementFits = block.placement ? positionedTextFits(block, block.placement) : false;
    reserveFlow = Boolean(block.placement && placementFits);
    const size = fontSizeOf(block);
    const face = blockFace(block);
    const align = block.align || "left";
    const tracking = align === "justify" ? 0 : block.letterSpacingMm || 0;
    const spacing = block.lineSpacing && block.lineSpacing > 0 ? block.lineSpacing : 1.35;
    const usedMeasure = tracking ? trackedMeasure(measure, tracking) : measure;
    const height = lineHeightMm(size, spacing);
    if (block.kind === "heading" && bodyHasContent) {
      if (cursor + 3 + height <= contentBottom) cursor += 3;
    }
    const items = block.kind === "list" ? listItems(block.text) : [block.text];
    const numberStart = block.listStart && block.listStart > 0 ? block.listStart : 1;
    items.forEach((item, itemIndex) => {
      const prefix = block.kind === "list" ? (block.listKind === "number" ? `${numberStart + itemIndex}. ` : "• ") : "";
      const indent = block.kind === "list" ? 8 : 0;
      const available = Math.max(10, contentWidth - indent);
      const wrapped = wrapSource(item, available, size, face.style, usedMeasure, face.family);
      wrapped.forEach((piece, lineIndex) => {
        const drawnPrefix = lineIndex === 0 ? prefix : "";
        const drawn = `${drawnPrefix}${piece.sourceText}`;
        const width = usedMeasure.width(drawn, size, face.style, face.family);
        const last = lineIndex === wrapped.length - 1;
        const line = laidLine({
          blockId: block.id,
          text: drawn,
          sourceText: piece.sourceText,
          x: alignX(align, margins.left, contentWidth, width, lineIndex === 0 ? 0 : indent),
          y: 0,
          fontSizePt: size,
          fontStyle: face.style,
          fontWeight: face.weight,
          fontItalic: face.italic,
          underline: Boolean(block.underline),
          widthMm: width,
          align,
          fontFamily: face.family,
          itemIndex,
          from: piece.start,
          to: piece.next,
          color: block.color,
          opacity: block.opacity,
          lineSpacing: spacing,
          selectKey: `block:${block.id}`,
          charSpaceMm: tracking,
          wrapWidthMm: available,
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
    if (reserveFlow && block.placement && placementFits) paintPositionedText(block, block.placement);
    reserveFlow = false;
  });

  function positionedTextFits(block: ReportBlock, placement: BlockPlacement) {
    const size = fontSizeOf(block);
    const spacing = block.lineSpacing && block.lineSpacing > 0 ? block.lineSpacing : 1.35;
    const lineHeight = lineHeightMm(size, spacing);
    const boxWidth = Math.min(pageWidth, Math.max(20, placement.widthMm || contentWidth));
    let count = 0;
    const items = block.kind === "list" ? listItems(block.text) : [block.text];
    for (const item of items) {
      const indent = block.kind === "list" ? 8 : 0;
      const face = blockFace(block);
      count += wrapSource(item, Math.max(10, boxWidth - indent), size, face.style, measure, face.family).length;
    }
    return placement.yMm + count * lineHeight <= pageHeight - 1;
  }

  function paintPositionedText(block: ReportBlock, placement: BlockPlacement) {
    const size = fontSizeOf(block);
    const face = blockFace(block);
    const align = block.align || "left";
    const tracking = align === "justify" ? 0 : block.letterSpacingMm || 0;
    const spacing = block.lineSpacing && block.lineSpacing > 0 ? block.lineSpacing : 1.35;
    const usedMeasure = tracking ? trackedMeasure(measure, tracking) : measure;
    const lineHeight = lineHeightMm(size, spacing);
    const boxWidth = Math.min(pageWidth, Math.max(10, placement.widthMm || contentWidth));
    const box = clampBox({ x: placement.xMm, y: placement.yMm, width: boxWidth, height: lineHeight });
    let y = box.y;
    const items = block.kind === "list" ? listItems(block.text) : [block.text];
    const numberStart = block.listStart && block.listStart > 0 ? block.listStart : 1;
    items.forEach((item, itemIndex) => {
      const prefix = block.kind === "list" ? (block.listKind === "number" ? `${numberStart + itemIndex}. ` : "• ") : "";
      const indent = block.kind === "list" ? 8 : 0;
      const available = Math.max(10, box.width - indent);
      const wrapped = wrapSource(item, available, size, face.style, usedMeasure, face.family);
      wrapped.forEach((piece, lineIndex) => {
        const drawnPrefix = lineIndex === 0 ? prefix : "";
        const drawn = `${drawnPrefix}${piece.sourceText}`;
        const width = usedMeasure.width(drawn, size, face.style, face.family);
        const last = lineIndex === wrapped.length - 1;
        let x = box.x + (lineIndex === 0 ? 0 : indent);
        if (align === "center") x = box.x + (box.width - width) / 2;
        if (align === "right") x = box.x + box.width - width;
        const line = laidLine({
          blockId: block.id,
          text: drawn,
          sourceText: piece.sourceText,
          x,
          y: y + size * PT_TO_MM,
          fontSizePt: size,
          fontStyle: face.style,
          fontWeight: face.weight,
          fontItalic: face.italic,
          underline: Boolean(block.underline),
          widthMm: width,
          align,
          fontFamily: face.family,
          itemIndex,
          from: piece.start,
          to: piece.next,
          color: block.color,
          opacity: block.opacity,
          lineSpacing: spacing,
          selectKey: `block:${block.id}`,
          charSpaceMm: tracking,
          positioned: true,
          frameWidthMm: lineIndex === 0 && itemIndex === 0 ? box.width : undefined,
          wrapWidthMm: available,
        });
        if (align === "justify" && !last && drawn.length > 1) {
          const extra = Math.max(0, available - width);
          line.x = box.x + indent;
          line.charSpaceMm = extra / (drawn.length - 1);
          line.widthMm = available;
        }
        queuePositioned(placement.pageIndex, { kind: "line", line });
        y += lineHeight;
      });
    });
  }

  for (const entry of positioned) {
    const index = Math.min(Math.max(0, entry.pageIndex), Math.max(0, pages.length - 1));
    const target = pages[index];
    if (!target) continue;
    target.overlays.push(entry.item);
    if (entry.item.kind === "image") target.images.push(entry.item.image);
    else target.lines.push(entry.item.line);
    if (!target.placedBlockIds.includes(entry.item.kind === "image" ? entry.item.image.blockId : entry.item.line.blockId)) {
      target.placedBlockIds.push(entry.item.kind === "image" ? entry.item.image.blockId : entry.item.line.blockId);
    }
  }

  const last = pages[pages.length - 1];
  const previous = pages[pages.length - 2];
  if (emptyBody(last) && last?.openedByBlock == null && emptyBody(previous) && previous?.openedByBlock != null) pages.pop();

  if (report.showPageNumbers !== false) {
    for (const laid of pages) {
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
  }

  return { pages, pageWidthMm: pageWidth, pageHeightMm: pageHeight, marginsMm: margins };
}

export function placedTextFits(report: InstitutionReport, blockId: string): boolean {
  const block = report.blocks.find((item) => item.id === blockId);
  if (!block?.placement) return true;
  const laid = layoutReport(report);
  const lines = laid.pages.flatMap((page) => page.lines).filter((line) => line.blockId === blockId && line.positioned);
  if (!lines.length) return false;
  return lines.every((line) => line.y <= A4_MM.height - 1);
}

export function sourceTextOfBlock(layout: ReportLayout, blockId: string): string {
  return layout.pages
    .flatMap((page) => page.lines)
    .filter((line) => line.blockId === blockId)
    .map((line) => line.sourceText)
    .join("");
}
