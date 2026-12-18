import { A4_MM, newBlockId, paragraphBlock, type InstitutionReport, type ReportBlock } from "./types";

export const GROUP_NUDGE_MM = 6;

export type GroupFrame = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

const COPYABLE = new Set<ReportBlock["kind"]>(["heading", "paragraph", "list", "image"]);

function isCopyable(block: ReportBlock): boolean {
  return COPYABLE.has(block.kind);
}

/** Same shift for every member. A shift that would leave the page becomes zero on that axis. */
export function groupNudge(frames: GroupFrame[]): { x: number; y: number } {
  if (!frames.length) return { x: 0, y: 0 };
  const right = Math.max(...frames.map((frame) => frame.x + frame.width));
  const bottom = Math.max(...frames.map((frame) => frame.y + frame.height));
  return {
    x: right + GROUP_NUDGE_MM <= A4_MM.width - 2 ? GROUP_NUDGE_MM : 0,
    y: bottom + GROUP_NUDGE_MM <= A4_MM.height - 2 ? GROUP_NUDGE_MM : 0,
  };
}

export function deleteSelectedBlocks(report: InstitutionReport, ids: string[]): InstitutionReport {
  const remove = new Set(report.blocks.filter((block) => ids.includes(block.id) && isCopyable(block)).map((block) => block.id));
  const blocks = report.blocks.filter((block) => !remove.has(block.id));
  const hasText = blocks.some((block) => block.kind === "paragraph" || block.kind === "heading" || block.kind === "list");
  return { ...report, blocks: hasText ? blocks : [...blocks, paragraphBlock("")] };
}

export function duplicateSelectedBlocks(
  report: InstitutionReport,
  frames: GroupFrame[],
  pageIndex: number,
): { report: InstitutionReport; ids: string[] } | null {
  const frameById = new Map(frames.map((frame) => [frame.id, frame]));
  const chosen = report.blocks.filter((block) => frameById.has(block.id) && isCopyable(block));
  if (chosen.length < 2) return null;
  const nudge = groupNudge(chosen.map((block) => frameById.get(block.id)!));
  const copies: ReportBlock[] = [];
  const ids: string[] = [];
  for (const source of chosen) {
    const frame = frameById.get(source.id)!;
    const id = newBlockId();
    ids.push(id);
    const { placement: _ignored, ...rest } = source;
    copies.push({
      ...rest,
      id,
      ...(source.image ? { image: { ...source.image, ...(source.image.crop ? { crop: { ...source.image.crop } } : {}) } } : {}),
      placement: {
        pageIndex,
        xMm: frame.x + nudge.x,
        yMm: frame.y + nudge.y,
        widthMm: frame.width,
        ...(source.kind === "image" ? { heightMm: frame.height } : {}),
      },
    });
  }
  const lastIndex = Math.max(...chosen.map((block) => report.blocks.findIndex((item) => item.id === block.id)));
  const blocks = [...report.blocks];
  blocks.splice(lastIndex + 1, 0, ...copies);
  return { report: { ...report, blocks }, ids };
}
