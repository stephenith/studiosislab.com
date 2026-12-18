import { layoutReport, listItems, type LaidLine, type LaidPage, type ReportLayout } from "./layout";
import { resolvePageChrome } from "./pageChrome";
import { newBlockId, paragraphBlock, type CoverFields, type InstitutionReport, type PageChromeSettings, type ReportBlock } from "./types";

function carryChrome(
  beforeReport: InstitutionReport,
  before: ReportLayout,
  afterReport: InstitutionReport,
  change: { insertAt: number; copySource: number | null } | { removeAt: number },
): InstitutionReport {
  const settings = beforeReport.pageChrome;
  if (!settings || settings.applyToAll) return afterReport;
  const after = layoutReport(afterReport);
  const delta = after.pages.length - before.pages.length;
  const overrides: NonNullable<PageChromeSettings["overrides"]> = {};
  const take = (from: number | null, key: string) => {
    if (from == null || !before.pages[from]) return;
    overrides[key] = { ...resolvePageChrome(settings, before.pages[from].chromeKey) };
  };
  if ("removeAt" in change && delta === -1) {
    after.pages.forEach((page, index) => take(index < change.removeAt ? index : index + 1, page.chromeKey));
  } else if ("insertAt" in change && delta > 0) {
    after.pages.forEach((page, index) => {
      if (index < change.insertAt) take(index, page.chromeKey);
      else if (index < change.insertAt + delta) take(index === change.insertAt ? change.copySource : null, page.chromeKey);
      else take(index - delta, page.chromeKey);
    });
  } else {
    after.pages.forEach((page, index) => {
      if (before.pages.findIndex((item) => item.chromeKey === page.chromeKey) === index) take(index, page.chromeKey);
    });
  }
  return { ...afterReport, pageChrome: { applyToAll: false, style: { ...settings.style }, overrides } };
}

function breakBlock(): ReportBlock {
  return { id: newBlockId(), kind: "pageBreak", text: "" };
}

function cloneCover(fields: CoverFields): CoverFields {
  return {
    ...fields,
    omittedFields: fields.omittedFields ? [...fields.omittedFields] : undefined,
    fieldStyles: fields.fieldStyles
      ? Object.fromEntries(Object.entries(fields.fieldStyles).map(([key, value]) => [key, { ...value }]))
      : undefined,
    extraRows: fields.extraRows ? fields.extraRows.map((row) => ({ ...row })) : undefined,
  };
}

function cloneBlock(block: ReportBlock): ReportBlock {
  return {
    ...block,
    id: newBlockId(),
    image: block.image ? { ...block.image } : undefined,
    cover: block.cover ? cloneCover(block.cover) : undefined,
  };
}

function coverPageBlock(fields: CoverFields): ReportBlock {
  return { id: newBlockId(), kind: "coverPage", text: "", cover: cloneCover(fields) };
}

function insertBlocks(report: InstitutionReport, index: number, blocks: ReportBlock[]): InstitutionReport {
  const next = [...report.blocks];
  next.splice(Math.max(0, Math.min(index, next.length)), 0, ...blocks);
  return { ...report, blocks: next };
}

function isBlank(layout: ReportLayout, pageIndex: number): boolean {
  const page = layout.pages[pageIndex];
  return Boolean(page && page.placedBlockIds.length === 0 && page.images.length === 0);
}

function listStartOf(block: ReportBlock): number {
  return block.listStart && block.listStart > 0 ? block.listStart : 1;
}

function joinedSlices(source: string, lines: LaidLine[]): string {
  const sorted = [...lines].sort((left, right) => left.from - right.from || left.to - right.to);
  return sorted.map((line) => source.slice(line.from, line.to)).join("");
}

function linesFor(layout: ReportLayout, blockId: string, pageIndex?: number): Array<LaidLine & { page: number }> {
  return layout.pages.flatMap((page, index) => {
    if (pageIndex !== undefined && index !== pageIndex) return [];
    return page.lines.filter((line) => line.blockId === blockId).map((line) => ({ ...line, page: index }));
  });
}

function sliceList(block: ReportBlock, lines: LaidLine[], reuseId: string | null): ReportBlock[] {
  const items = listItems(block.text);
  const start = listStartOf(block);
  const grouped = new Map<number, LaidLine[]>();
  for (const line of lines) {
    const bucket = grouped.get(line.itemIndex) || [];
    bucket.push(line);
    grouped.set(line.itemIndex, bucket);
  }
  const indexes = [...grouped.keys()].sort((left, right) => left - right);
  const blocks: ReportBlock[] = [];
  let pending: string[] = [];
  let pendingStart = start;
  const flush = () => {
    if (!pending.length) return;
    blocks.push({ ...block, id: blocks.length === 0 && reuseId ? reuseId : newBlockId(), text: pending.join("\n"), listStart: pendingStart });
    pending = [];
  };
  for (const index of indexes) {
    const item = items[index] || "";
    const itemLines = grouped.get(index) || [];
    const text = joinedSlices(item, itemLines);
    const first = [...itemLines].sort((left, right) => left.from - right.from)[0];
    if (first && first.from > 0) {
      flush();
      blocks.push({
        ...block,
        id: blocks.length === 0 && reuseId ? reuseId : newBlockId(),
        kind: "paragraph",
        text,
        listKind: undefined,
        listStart: undefined,
      });
      continue;
    }
    if (!pending.length) pendingStart = start + index;
    pending.push(text);
  }
  flush();
  return blocks;
}

function splitContinuingBlock(block: ReportBlock, layout: ReportLayout, pageIndex: number): ReportBlock[] | null {
  const pageLines = layout.pages[pageIndex]?.lines.filter((line) => line.blockId === block.id) || [];
  if (!pageLines.length) return null;
  const last = pageLines[pageLines.length - 1];
  if (!last) return null;
  if (block.kind === "list") {
    const items = listItems(block.text);
    const item = items[last.itemIndex] || "";
    const head = item.slice(0, last.to);
    const tail = item.slice(last.to);
    const kept = [...items.slice(0, last.itemIndex), ...(head || item === "" ? [head] : [])];
    const later = items.slice(last.itemIndex + 1);
    const rest: ReportBlock[] = [];
    if (tail) {
      rest.push({ ...block, id: newBlockId(), kind: "paragraph", text: tail, listKind: undefined, listStart: undefined });
    }
    if (later.length) {
      rest.push({ ...block, id: newBlockId(), text: later.join("\n"), listStart: listStartOf(block) + last.itemIndex + 1 });
    }
    if (!kept.length || !rest.length) return null;
    const visible = [...kept, tail, ...later].join("");
    if (visible.replace(/\s+/g, "") !== items.join("").replace(/\s+/g, "")) return null;
    return [{ ...block, text: kept.join("\n") }, ...rest];
  }
  const kept = block.text.slice(0, last.to);
  const rest = block.text.slice(last.to);
  if (!kept || !rest) return null;
  if (`${kept}${rest}` !== block.text) return null;
  return [{ ...block, text: kept }, { ...block, id: newBlockId(), text: rest }];
}

function splitPageTail(report: InstitutionReport, pageIndex: number): { report: InstitutionReport; insertAt: number } | null {
  const layout = layoutReport(report);
  const page = layout.pages[pageIndex];
  if (!page) return null;
  if (page.kind === "cover") return { report, insertAt: page.openedByBlock == null ? 0 : page.openedByBlock + 1 };
  if (!page.placedBlockIds.length) {
    const next = layout.pages[pageIndex + 1];
    if (next?.openedByBlock != null) return { report, insertAt: next.openedByBlock };
    return { report, insertAt: report.blocks.length };
  }
  const lastId = page.placedBlockIds[page.placedBlockIds.length - 1];
  const blockIndex = report.blocks.findIndex((block) => block.id === lastId);
  if (blockIndex < 0) return null;
  const continues = layout.pages.some((candidate, index) => index > pageIndex && candidate.placedBlockIds.includes(lastId || ""));
  if (!continues) return { report, insertAt: blockIndex + 1 };
  const parts = splitContinuingBlock(report.blocks[blockIndex]!, layout, pageIndex);
  if (!parts) return null;
  const blocks = [...report.blocks];
  blocks.splice(blockIndex, 1, ...parts);
  return { report: { ...report, blocks }, insertAt: blockIndex + 1 };
}

/** Insert a block after the selected block, or at the end of the selected page. */
export function insertReportBlock(
  report: InstitutionReport,
  pageIndex: number,
  block: ReportBlock,
  afterBlockId: string | null,
): InstitutionReport {
  if (afterBlockId) {
    const index = report.blocks.findIndex((item) => item.id === afterBlockId);
    if (index >= 0) return insertBlocks(report, index + 1, [block]);
  }
  const prepared = splitPageTail(report, Math.max(0, pageIndex));
  if (!prepared) return insertBlocks(report, report.blocks.length, [block]);
  return insertBlocks(prepared.report, prepared.insertAt, [block]);
}

export function addBlankPageAfter(report: InstitutionReport, pageIndex: number, options?: { copyChrome?: boolean }): InstitutionReport | null {
  const original = layoutReport(report);
  const prepared = splitPageTail(report, pageIndex);
  if (!prepared) return null;
  const before = layoutReport(prepared.report).pages.length;
  const once = insertBlocks(prepared.report, prepared.insertAt, [breakBlock()]);
  const onceLayout = layoutReport(once);
  let result: InstitutionReport | null = null;
  if (isBlank(onceLayout, pageIndex + 1) && onceLayout.pages.length === before + 1) result = once;
  else {
    const twice = insertBlocks(once, prepared.insertAt, [breakBlock()]);
    const twiceLayout = layoutReport(twice);
    if (isBlank(twiceLayout, pageIndex + 1) && twiceLayout.pages.length === before + 1) result = twice;
  }
  if (!result) return null;
  return carryChrome(report, original, result, { insertAt: pageIndex + 1, copySource: options?.copyChrome ? pageIndex : null });
}

function withEditableBlank(report: InstitutionReport): InstitutionReport {
  const hasBody = report.blocks.some((block) => block.kind === "paragraph" || block.kind === "heading" || block.kind === "list" || block.kind === "image");
  if (hasBody) return report;
  return { ...report, blocks: [...report.blocks, paragraphBlock("")] };
}

function blankPage(page: LaidPage): boolean {
  return page.placedBlockIds.length === 0 && page.images.length === 0 && page.lines.every((line) => line.blockId === "page-number");
}

export function duplicateReportPage(report: InstitutionReport, pageIndex: number): InstitutionReport | null {
  const laid = layoutReport(report);
  const source = laid.pages[pageIndex];
  if (!source) return null;
  if (source.kind === "cover" && source.openedByBlock == null) {
    return carryChrome(report, laid, insertBlocks(report, 0, [coverPageBlock(report.cover)]), { insertAt: pageIndex + 1, copySource: pageIndex });
  }
  if (source.kind === "cover" && source.openedByBlock != null) {
    const block = report.blocks[source.openedByBlock];
    if (!block || block.kind !== "coverPage" || !block.cover) return null;
    return carryChrome(report, laid, insertBlocks(report, source.openedByBlock + 1, [cloneBlock(block)]), { insertAt: pageIndex + 1, copySource: pageIndex });
  }
  const prepared = splitPageTail(report, pageIndex);
  if (!prepared) return null;
  const layout = layoutReport(prepared.report);
  const ids = layout.pages[pageIndex]?.placedBlockIds || [];
  if (!ids.length) return addBlankPageAfter(report, pageIndex, { copyChrome: true });
  const clones = ids.flatMap((id) => {
    const block = prepared.report.blocks.find((item) => item.id === id);
    return block ? [cloneBlock(block)] : [];
  });
  if (!clones.length) return null;
  const cloneIds = new Set(clones.map((block) => block.id));
  let next = insertBlocks(prepared.report, prepared.insertAt, [breakBlock(), ...clones]);
  const duplicatePage = layoutReport(next).pages[pageIndex + 1];
  const leaked = Boolean(
    duplicatePage &&
      (duplicatePage.placedBlockIds.some((id) => !cloneIds.has(id)) || duplicatePage.images.some((image) => !cloneIds.has(image.blockId))),
  );
  if (leaked) next = insertBlocks(next, prepared.insertAt + 1 + clones.length, [breakBlock()]);
  return carryChrome(report, laid, next, { insertAt: pageIndex + 1, copySource: pageIndex });
}

export function deleteReportPage(report: InstitutionReport, pageIndex: number): InstitutionReport | null {
  const layout = layoutReport(report);
  const page = layout.pages[pageIndex];
  if (!page) return null;
  const finish = (next: InstitutionReport) => carryChrome(report, layout, next, { removeAt: pageIndex });
  if (page.kind === "cover" && page.openedByBlock == null) return finish(withEditableBlank({ ...report, coverHidden: true }));
  if (page.kind === "cover" && page.openedByBlock != null) {
    return finish(withEditableBlank({ ...report, blocks: report.blocks.filter((_, index) => index !== page.openedByBlock) }));
  }
  if (blankPage(page) && page.openedByBlock == null) {
    const next = layout.pages[pageIndex + 1];
    if (next?.openedByBlock != null && report.blocks[next.openedByBlock]?.kind === "pageBreak") {
      return finish(withEditableBlank({ ...report, blocks: report.blocks.filter((_, index) => index !== next.openedByBlock) }));
    }
  }
  const blocks: ReportBlock[] = [];
  report.blocks.forEach((block, index) => {
    if (index === page.openedByBlock) return;
    if (block.kind === "pageBreak") {
      blocks.push(block);
      return;
    }
    if (block.kind === "image") {
      if (page.images.some((image) => image.blockId === block.id)) return;
      blocks.push(block);
      return;
    }
    const owned = linesFor(layout, block.id);
    if (!owned.length) {
      blocks.push(block);
      return;
    }
    const onPage = owned.some((line) => line.page === pageIndex);
    if (!onPage) {
      blocks.push(block);
      return;
    }
    const kept = owned.filter((line) => line.page !== pageIndex);
    if (!kept.length) return;
    if (block.kind === "list") {
      const pieces = sliceList(block, kept, block.id);
      blocks.push(...pieces);
      return;
    }
    blocks.push({ ...block, text: joinedSlices(block.text, kept) });
  });
  return finish(withEditableBlank({ ...report, blocks }));
}
