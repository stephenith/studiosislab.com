import type { InstitutionReport, ReportBlock } from "./types";

/** True when a cover logo or image block still holds bytes that must not be written to Firestore. */
export function reportHasLocalImages(report: InstitutionReport): boolean {
  if (report.cover.logoSrc?.startsWith("data:")) return true;
  return report.blocks.some((block) => block.image?.src?.startsWith("data:") || block.cover?.logoSrc?.startsWith("data:"));
}

/** Copy used for the first project create. Local bytes are omitted so the document never stores a data URL. */
export function reportWithoutLocalImages(report: InstitutionReport): InstitutionReport {
  return {
    ...report,
    cover: {
      ...report.cover,
      logoSrc: report.cover.logoSrc?.startsWith("data:") ? null : report.cover.logoSrc,
      logoStoragePath: report.cover.logoSrc?.startsWith("data:") ? null : report.cover.logoStoragePath,
    },
    blocks: report.blocks.map((block) => {
      let next = block;
      if (block.image?.src?.startsWith("data:")) next = { ...next, image: { ...block.image, src: "", storagePath: null } };
      if (block.cover?.logoSrc?.startsWith("data:")) {
        next = { ...next, cover: { ...block.cover, logoSrc: null, logoStoragePath: null } };
      }
      return next;
    }),
  };
}

function sameDataUrl(current: string | null | undefined, snapshot: string | null | undefined): boolean {
  return Boolean(snapshot?.startsWith("data:") && current === snapshot);
}

function uploadedSrc(snapshot: string | null | undefined, uploaded: string | null | undefined): string | null {
  if (!snapshot?.startsWith("data:") || !uploaded || uploaded.startsWith("data:")) return null;
  return uploaded;
}

/**
 * Copy completed Storage URLs onto the editor's current report.
 * A block is updated only when it is still present and still has the data URL that was uploaded.
 */
export function mergeUploadedAssets(current: InstitutionReport, snapshot: InstitutionReport, uploaded: InstitutionReport): InstitutionReport {
  const snapshotBlocks = new Map(snapshot.blocks.map((block) => [block.id, block]));
  const uploadedBlocks = new Map(uploaded.blocks.map((block) => [block.id, block]));
  let cover = current.cover;
  const coverSrc = uploadedSrc(snapshot.cover.logoSrc, uploaded.cover.logoSrc);
  if (coverSrc && sameDataUrl(current.cover.logoSrc, snapshot.cover.logoSrc)) {
    cover = { ...cover, logoSrc: coverSrc, logoStoragePath: uploaded.cover.logoStoragePath };
  }
  const blocks = current.blocks.map((block) => {
    const before = snapshotBlocks.get(block.id);
    const after = uploadedBlocks.get(block.id);
    if (!before || !after) return block;
    let next: ReportBlock = block;
    const imageSrc = uploadedSrc(before.image?.src, after.image?.src);
    if (imageSrc && block.image && sameDataUrl(block.image.src, before.image?.src)) {
      next = { ...next, image: { ...block.image, src: imageSrc, storagePath: after.image?.storagePath ?? null } };
    }
    const logoSrc = uploadedSrc(before.cover?.logoSrc, after.cover?.logoSrc);
    if (logoSrc && block.cover && sameDataUrl(block.cover.logoSrc, before.cover?.logoSrc)) {
      next = { ...next, cover: { ...block.cover, logoSrc, logoStoragePath: after.cover?.logoStoragePath ?? null } };
    }
    return next;
  });
  return { ...current, cover, blocks };
}
