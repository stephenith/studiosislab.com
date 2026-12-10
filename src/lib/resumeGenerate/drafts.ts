import { deleteAutosaveDraft, readAutosaveDraft, saveAutosaveDraft, type AutosaveDraftRecord } from "@/lib/editor/autosaveStore";

const DRAFT_ID = /^gen_[a-z0-9]{20,40}$/;

export function isGeneratedDraftId(value: string | null | undefined): boolean {
  return DRAFT_ID.test(String(value || "").trim());
}

export function createGeneratedDraftId(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  const body = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `gen_${body}`;
}

/** Desktop editor key. Must not match `anonymous:template:{id}`. */
export function desktopGeneratedDraftKey(uid: string | null | undefined, draftId: string): string {
  const owner = String(uid || "").trim() || "anonymous";
  return `${owner}:generated:${draftId}`;
}

/** Phone editor key. Must not match `anonymous:tpl:{id}` or the desktop key. */
export function phoneGeneratedDraftKey(uid: string | null | undefined, draftId: string): string {
  const owner = String(uid || "").trim() || "anonymous";
  return `${owner}:mgenerated:${draftId}`;
}

export function newerDraft(
  records: Array<AutosaveDraftRecord | null | undefined>
): AutosaveDraftRecord | null {
  let best: AutosaveDraftRecord | null = null;
  for (const record of records) {
    if (!record?.snapshot) continue;
    if (!best || Number(record.updatedAt) >= Number(best.updatedAt)) best = record;
  }
  return best;
}

export function fabricPageFromAutosaveSnapshot(snapshot: unknown): Record<string, unknown> | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const record = snapshot as { objects?: unknown; pages?: unknown };
  if (Array.isArray(record.objects)) return record as Record<string, unknown>;
  if (Array.isArray(record.pages)) {
    const page = record.pages[0];
    if (page && typeof page === "object" && Array.isArray((page as { objects?: unknown }).objects)) {
      return page as Record<string, unknown>;
    }
  }
  return null;
}

export function generatedFabricPages(snapshot: unknown): unknown[] {
  if (!snapshot || typeof snapshot !== "object") return [];
  const record = snapshot as { generatedPages?: unknown; objects?: unknown; pages?: unknown };
  if (Array.isArray(record.generatedPages) && record.generatedPages.length) return record.generatedPages;
  if (Array.isArray(record.pages) && record.pages.length) return record.pages;
  if (Array.isArray(record.objects)) return [snapshot];
  return [];
}

export async function writeGeneratedEditorDrafts(input: {
  uid: string | null;
  draftId: string;
  snapshot: unknown;
  title: string;
}): Promise<void> {
  const now = Date.now();
  const title = input.title.trim() || "Untitled Resume";
  const pages = generatedFabricPages(input.snapshot);
  const desktopSnapshot = { ...(input.snapshot as Record<string, unknown>), title };
  const phoneSnapshot = { pages, title };
  const keys = [
    { key: desktopGeneratedDraftKey(null, input.draftId), snapshot: desktopSnapshot, updatedAt: now },
    { key: phoneGeneratedDraftKey(null, input.draftId), snapshot: phoneSnapshot, updatedAt: now + 1 },
  ];
  if (input.uid) {
    keys.push(
      { key: desktopGeneratedDraftKey(input.uid, input.draftId), snapshot: desktopSnapshot, updatedAt: now },
      { key: phoneGeneratedDraftKey(input.uid, input.draftId), snapshot: phoneSnapshot, updatedAt: now + 1 }
    );
  }
  for (const record of keys) {
    await saveAutosaveDraft({
      key: record.key,
      snapshot: record.snapshot,
      hash: `generated:${input.draftId}`,
      revision: 1,
      updatedAt: record.updatedAt,
    });
  }
}

export async function readNewestGeneratedDraft(
  uid: string | null | undefined,
  draftId: string
): Promise<AutosaveDraftRecord | null> {
  const keys = [
    desktopGeneratedDraftKey(null, draftId),
    phoneGeneratedDraftKey(null, draftId),
  ];
  if (uid) {
    keys.push(desktopGeneratedDraftKey(uid, draftId), phoneGeneratedDraftKey(uid, draftId));
  }
  const records = await Promise.all(keys.map((key) => readAutosaveDraft(key).catch(() => null)));
  return newerDraft(records);
}

export async function migrateGeneratedDrafts(uid: string, draftId: string): Promise<void> {
  const pairs = [
    [desktopGeneratedDraftKey(null, draftId), desktopGeneratedDraftKey(uid, draftId)],
    [phoneGeneratedDraftKey(null, draftId), phoneGeneratedDraftKey(uid, draftId)],
  ] as const;
  for (const [from, to] of pairs) {
    const anon = await readAutosaveDraft(from).catch(() => null);
    if (!anon?.snapshot) continue;
    const signed = await readAutosaveDraft(to).catch(() => null);
    if (signed?.snapshot && Number(signed.updatedAt) >= Number(anon.updatedAt)) continue;
    await saveAutosaveDraft({ ...anon, key: to });
    await deleteAutosaveDraft(from).catch(() => {});
  }
}

export function phonePagesFromAutosaveSnapshot(
  snapshot: unknown,
  fallbackTitle: string
): { pages: unknown[]; title: string } | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const record = snapshot as { objects?: unknown; pages?: unknown; title?: unknown };
  const title = String(record.title || fallbackTitle || "Untitled Resume");
  if (Array.isArray(record.pages) && record.pages.length) {
    return { pages: record.pages, title };
  }
  if (Array.isArray(record.objects)) {
    return { pages: [record], title };
  }
  return null;
}
