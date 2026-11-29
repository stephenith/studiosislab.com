import { doc, getDoc, runTransaction, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebaseData";
import {
  incomingThumbnailMayReplace,
  thumbnailMatchesSavedRevision,
  THUMBNAIL_MAX_DATA_URL_CHARS,
} from "@/lib/resumePreviewScene";
import { mobileCommitDecision, nextMobileRevision, updatedAtToken } from "@/lib/editor/mobileDocument";

const COLLECTION = "resume_docs";

const isPlainObject = (v: any) => {
  if (!v || typeof v !== "object") return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

/** Recursively removes all keys with value === undefined. */
const sanitizeJSON = (value: any): any => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (Array.isArray(value)) {
    return value.map(sanitizeJSON).filter((v) => v !== undefined);
  }
  if (isPlainObject(value)) {
    const out: any = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;
      const cleaned = sanitizeJSON(v);
      if (cleaned !== undefined) out[k] = cleaned;
    }
    return out;
  }
  return value;
};

const stripUndefinedDeep = (value: any): any => sanitizeJSON(value);

/** Sanitize Fabric object: remove invalid path/image, delete undefined path. */
const sanitizeFabricObject = (obj: any): any | null => {
  if (!obj || typeof obj !== "object") return obj;
  const normalizedType = String(obj.type || "").toLowerCase();
  if (normalizedType === "path" && (!Array.isArray(obj.path) || obj.path.length === 0)) return null;
  if (normalizedType === "image") {
    const hasSrc =
      obj.src ||
      (obj as any)._element?.src ||
      obj.data?.src;

    if (!hasSrc) {
      console.warn("Image removed due to missing src:", obj);
      return null;
    }
  }
  const cleaned = { ...obj };
  // Ensure Fabric loadFromJSON sees top-level src when only stored under data
  if (normalizedType === "image" && cleaned.src == null && obj.data?.src) {
    cleaned.src = obj.data.src;
  }
  if (cleaned.path === undefined) delete cleaned.path;
  return sanitizeJSON(cleaned);
};

/** Sanitize pagesData before Firestore write. */
function sanitizeFabricPagesData(pagesData: any[]): any[] {
  if (!Array.isArray(pagesData)) return [];
  return pagesData.map((page) => {
    if (!page || typeof page !== "object") return page;
    const cleanedPage = { ...page };
    if (Array.isArray(cleanedPage.objects)) {
      cleanedPage.objects = cleanedPage.objects
        .map((o: any) => sanitizeFabricObject(o))
        .filter((o: any) => o != null);
    }
    return sanitizeJSON(cleanedPage);
  });
}

/** Sanitize canvas JSON before Firestore write. */
function sanitizeFabricCanvasJson(json: any): any {
  if (!json || typeof json !== "object") return json;
  const cleaned = { ...json };
  if (Array.isArray(cleaned.objects)) {
    cleaned.objects = cleaned.objects
      .map((o: any) => sanitizeFabricObject(o))
      .filter((o: any) => o != null);
  }
  return sanitizeJSON(cleaned);
}

export async function createResumeDoc(params: {
  uid: string;
  title: string;
  sourceTemplateId?: string | null;
  canvasJson?: any;
  pagesData?: any[];
  pageSize?: string;
  zoom?: number;
  autosaveRevision?: number;
  autosaveHash?: string | null;
  docId?: string | null;
  thumbnail?: string | null;
}) {
  const {
    uid,
    title,
    sourceTemplateId,
    canvasJson,
    pagesData,
    pageSize,
    zoom,
    autosaveRevision,
    autosaveHash,
    docId,
    thumbnail,
  } = params;
  const id =
    docId ||
    (typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : String(Date.now()));
  const payload: Record<string, any> = {
    uid,
    title: title ?? "Untitled Resume",
    sourceTemplateId: sourceTemplateId ?? "blank",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (pagesData != null) {
    payload.pagesData = sanitizeFabricPagesData(pagesData);
    if (pageSize != null) payload.pageSize = pageSize;
    if (zoom != null) payload.zoom = zoom;
    if (autosaveRevision != null) payload.autosaveRevision = autosaveRevision;
    if (autosaveHash != null) payload.autosaveHash = autosaveHash;
  } else if (canvasJson != null) {
    payload.canvasJson = typeof canvasJson === "string" ? canvasJson : sanitizeFabricCanvasJson(canvasJson);
    if (autosaveRevision != null) payload.autosaveRevision = autosaveRevision;
    if (autosaveHash != null) payload.autosaveHash = autosaveHash;
  }
  if (thumbnail !== undefined && thumbnail !== null) {
    payload.thumbnail = thumbnail;
  }
  const cleanPayload = stripUndefinedDeep(payload);
  const ref = doc(db, "users", uid, COLLECTION, id);
  await setDoc(ref, cleanPayload, { merge: true });
  return id;
}

export async function updateResumeDoc(params: {
  uid: string;
  docId: string;
  title: string;
  canvasJson?: any;
  pagesData?: any[];
  pageSize?: string;
  zoom?: number;
  autosaveRevision?: number;
  autosaveHash?: string | null;
  thumbnail?: string | null;
}) {
  const {
    uid,
    docId,
    title,
    canvasJson,
    pagesData,
    pageSize,
    zoom,
    autosaveRevision,
    autosaveHash,
    thumbnail,
  } = params;
  const ref = doc(db, "users", uid, COLLECTION, docId);
  const payload: Record<string, any> = {
    uid,
    title: title ?? "Untitled Resume",
    updatedAt: serverTimestamp(),
  };
  if (pagesData != null) {
    payload.pagesData = sanitizeFabricPagesData(pagesData);
    if (pageSize != null) payload.pageSize = pageSize;
    if (zoom != null) payload.zoom = zoom;
    if (autosaveRevision != null) payload.autosaveRevision = autosaveRevision;
    if (autosaveHash != null) payload.autosaveHash = autosaveHash;
  } else if (canvasJson != null) {
    payload.canvasJson = typeof canvasJson === "string" ? canvasJson : sanitizeFabricCanvasJson(canvasJson);
    if (autosaveRevision != null) payload.autosaveRevision = autosaveRevision;
    if (autosaveHash != null) payload.autosaveHash = autosaveHash;
  }
  if (thumbnail !== undefined && thumbnail !== null) {
    payload.thumbnail = thumbnail;
  }
  const cleanPayload = stripUndefinedDeep(payload);
  await updateDoc(ref, cleanPayload);
}

/**
 * Stores a first-page preview on the same user document.
 * An older revision cannot overwrite a newer preview. Canvas JSON is left untouched.
 */
export async function updateResumeThumbnail(params: {
  uid: string;
  docId: string;
  thumbnail: string;
  thumbnailRevision: number;
}): Promise<"written" | "stale" | "skipped"> {
  const { uid, docId, thumbnail, thumbnailRevision } = params;
  if (!thumbnail || thumbnail.length >= THUMBNAIL_MAX_DATA_URL_CHARS) return "skipped";
  if (!Number.isFinite(thumbnailRevision)) return "skipped";
  const ref = doc(db, "users", uid, COLLECTION, docId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return "stale";
    const data = snap.data() || {};
    if (!incomingThumbnailMayReplace(data.thumbnailRevision, thumbnailRevision)) return "stale";
    if (!thumbnailMatchesSavedRevision(data.autosaveRevision, thumbnailRevision)) return "stale";
    tx.update(ref, {
      thumbnail,
      thumbnailRevision,
    });
    return "written";
  });
}

export type MobileResumeCommitResult =
  | { ok: true; docId: string; autosaveRevision: number; updatedAtToken: string | null }
  | { ok: false; reason: "stale"; autosaveRevision: number }
  | { ok: false; reason: "missing" };

/**
 * Phone-only create or update. A newer autosaveRevision blocks the write.
 * Desktop continues to use createResumeDoc and updateResumeDoc.
 * Omitted fields are left untouched, so an existing pagesData array is not cleared
 * unless this call explicitly sends pagesData.
 */
export async function commitMobileResumeDoc(params: {
  uid: string;
  docId?: string | null;
  baseRevision: number | null;
  baseUpdatedAt?: string | null;
  title: string;
  sourceTemplateId?: string | null;
  canvasJson?: any;
  pagesData?: any[] | null;
}): Promise<MobileResumeCommitResult> {
  const { uid, title } = params;
  const existingId = String(params.docId || "").trim();
  const id =
    existingId ||
    (typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : String(Date.now()));
  const ref = doc(db, "users", uid, COLLECTION, id);

  if (!existingId) {
    const revision = nextMobileRevision(null);
    const payload: Record<string, any> = {
      uid,
      title: title || "Untitled Resume",
      sourceTemplateId: params.sourceTemplateId ?? "blank",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      autosaveRevision: revision,
    };
    if (Array.isArray(params.pagesData) && params.pagesData.length > 0) {
      payload.pagesData = sanitizeFabricPagesData(params.pagesData);
    } else if (params.canvasJson != null) {
      payload.canvasJson = sanitizeFabricCanvasJson(params.canvasJson);
    }
    await setDoc(ref, stripUndefinedDeep(payload), { merge: true });
    const created = await getDoc(ref);
    return {
      ok: true,
      docId: id,
      autosaveRevision: revision,
      updatedAtToken: updatedAtToken(created.data()?.updatedAt),
    };
  }

  return runTransaction(db, async (tx): Promise<MobileResumeCommitResult> => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return { ok: false, reason: "missing" };
    const data = snap.data() || {};
    if (
      mobileCommitDecision(
        data.autosaveRevision,
        params.baseRevision,
        data.updatedAt,
        params.baseUpdatedAt
      ) === "stale"
    ) {
      return {
        ok: false,
        reason: "stale",
        autosaveRevision: Number(data.autosaveRevision) || params.baseRevision || 0,
      };
    }
    const revision = nextMobileRevision(data.autosaveRevision);
    const payload: Record<string, any> = {
      title: title || "Untitled Resume",
      updatedAt: serverTimestamp(),
      autosaveRevision: revision,
    };
    if (Array.isArray(params.pagesData) && params.pagesData.length > 0) {
      payload.pagesData = sanitizeFabricPagesData(params.pagesData);
    }
    if (params.canvasJson != null) {
      payload.canvasJson = sanitizeFabricCanvasJson(params.canvasJson);
    }
    tx.update(ref, stripUndefinedDeep(payload));
    return { ok: true, docId: id, autosaveRevision: revision, updatedAtToken: null };
  }).then(async (result): Promise<MobileResumeCommitResult> => {
    if (!result.ok) return result;
    const written = await getDoc(ref);
    const data = written.data();
    if (!written.exists() || Number(data?.autosaveRevision) !== result.autosaveRevision) {
      return {
        ok: false as const,
        reason: "stale" as const,
        autosaveRevision: Number(data?.autosaveRevision) || result.autosaveRevision,
      };
    }
    return { ...result, updatedAtToken: updatedAtToken(data?.updatedAt) };
  });
}

export async function getResumeDoc(params: { uid: string; docId: string }) {
  const { uid, docId } = params;
  const ref = doc(db, "users", uid, COLLECTION, docId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const data = snap.data() as any;
  if (data?.uid && data.uid !== uid) return null;
  const pagesData = data?.pagesData;
  const canvasJson = data?.canvasJson;
  return {
    title: data?.title ?? "Untitled Resume",
    canvasJson: canvasJson ?? (Array.isArray(pagesData) && pagesData.length > 0 ? null : { objects: [] }),
    pagesData: Array.isArray(pagesData) ? pagesData : null,
    zoom: typeof data?.zoom === "number" ? data.zoom : null,
    updatedAt: data?.updatedAt ?? null,
    createdAt: data?.createdAt ?? null,
    sourceTemplateId: data?.sourceTemplateId ?? null,
    pageSize: data?.pageSize ?? null,
    autosaveRevision:
      typeof data?.autosaveRevision === "number" ? data.autosaveRevision : 0,
    autosaveHash: typeof data?.autosaveHash === "string" ? data.autosaveHash : null,
  };
}
