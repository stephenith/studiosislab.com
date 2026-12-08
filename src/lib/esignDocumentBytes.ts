/**
 * Server-only PDF reads for an E-sign agreement.
 * Download, export, and invite completion call this directly.
 * They must authorize the caller before using the bytes.
 */
import { adminDb, adminStorage } from "@/lib/firebaseAdmin";
import type { EsignInviteAccess } from "@/lib/esignAccess";

function timestampToDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof (value as { toDate?: unknown }).toDate === "function"
  ) {
    const date = (value as { toDate: () => Date }).toDate();
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
  }
  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

export async function loadEsignAgreementAccess(documentId: string): Promise<
  | { ok: false; status: 404; error: string }
  | { ok: true; ownerUid: string | null; invites: EsignInviteAccess[] }
> {
  const docSnap = await adminDb.collection("esign_documents").doc(documentId).get();
  if (!docSnap.exists) {
    return { ok: false, status: 404, error: "Document not found" };
  }
  const data = docSnap.data() || {};
  const ownerUid = typeof data.ownerUid === "string" ? data.ownerUid : null;
  const invitesSnap = await docSnap.ref.collection("invites").get();
  const invites: EsignInviteAccess[] = invitesSnap.docs.map((inviteDoc) => {
    const row = inviteDoc.data() || {};
    return {
      token: typeof row.token === "string" ? row.token : null,
      status: typeof row.status === "string" ? row.status : null,
      recipientUid: typeof row.recipientUid === "string" ? row.recipientUid : null,
      expiresAt: timestampToDate(row.expiresAt),
    };
  });
  return { ok: true, ownerUid, invites };
}

export async function readEsignOriginalFile(documentId: string): Promise<
  | { ok: true; bytes: Uint8Array; contentType: string }
  | { ok: false; status: number; error: string }
> {
  const exts = [".pdf", ".docx", ".doc"] as const;
  for (const ext of exts) {
    const fileRef = adminStorage.file(`esign/original/${documentId}${ext}`);
    const [exists] = await fileRef.exists();
    if (!exists) continue;
    const [downloaded] = await fileRef.download();
    const contentType =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".docx"
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : "application/msword";
    return { ok: true, bytes: new Uint8Array(downloaded), contentType };
  }
  return { ok: false, status: 404, error: "Original file not found" };
}

function completedMillis(value: unknown): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (
    typeof value === "object" &&
    value !== null &&
    "toMillis" in value &&
    typeof (value as { toMillis?: unknown }).toMillis === "function"
  ) {
    const millis = (value as { toMillis: () => number }).toMillis();
    return typeof millis === "number" ? millis : 0;
  }
  return 0;
}

export async function readEsignFinalPdf(documentId: string): Promise<
  | { ok: true; bytes: Uint8Array }
  | { ok: false; status: number; error: string }
> {
  const docSnap = await adminDb.collection("esign_documents").doc(documentId).get();
  if (!docSnap.exists) {
    return { ok: false, status: 404, error: "Document not found" };
  }
  const data = docSnap.data() || {};
  const finalPdfUrl = typeof data.finalPdfUrl === "string" ? data.finalPdfUrl : "";

  let resolvedPath: string | null = null;
  try {
    const invitesSnap = await docSnap.ref
      .collection("invites")
      .where("status", "==", "completed")
      .get();
    const completed = invitesSnap.docs
      .map((inviteDoc) => inviteDoc.data() || {})
      .filter(
        (row) => typeof row.signedPdfPath === "string" && row.signedPdfPath.length > 0
      )
      .sort((a, b) => completedMillis(b.completedAt) - completedMillis(a.completedAt));
    if (completed.length > 0 && typeof completed[0].signedPdfPath === "string") {
      resolvedPath = completed[0].signedPdfPath;
    }
  } catch {
    resolvedPath = null;
  }

  if (resolvedPath) {
    const fileRef = adminStorage.file(resolvedPath);
    const [exists] = await fileRef.exists();
    if (!exists) {
      return { ok: false, status: 404, error: "Final PDF file missing in storage" };
    }
    const [buf] = await fileRef.download();
    return { ok: true, bytes: new Uint8Array(buf) };
  }

  if (!finalPdfUrl) {
    return { ok: false, status: 404, error: "Final PDF not found" };
  }

  const res = await fetch(finalPdfUrl);
  if (!res.ok) {
    return { ok: false, status: res.status, error: "Failed to fetch final signed PDF" };
  }
  return { ok: true, bytes: new Uint8Array(await res.arrayBuffer()) };
}
