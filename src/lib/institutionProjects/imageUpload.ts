import { createHash } from "node:crypto";
import { PROJECT_IMAGE_BYTE_LIMIT, PROJECT_IMAGE_PART_BYTES } from "./permissions";

export const PROJECT_IMAGE_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

const PROJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type ProjectImageContentType = (typeof PROJECT_IMAGE_CONTENT_TYPES)[number];

export type PreparedProjectImage =
  | { ok: true; storagePath: string; contentType: ProjectImageContentType }
  | { ok: false; status: number; error: string };

export function normalizeImageContentType(value: string): string {
  const type = value.toLowerCase().split(";")[0].trim();
  return type === "image/jpg" ? "image/jpeg" : type;
}

export function sniffedImageType(bytes: Uint8Array): ProjectImageContentType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38 && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61) {
    return "image/gif";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export function projectImageObjectId(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Server-owned object name. The same bytes always name the same object. */
export function projectImageStoragePath(projectId: string, bytes: Uint8Array): string | null {
  if (!PROJECT_ID.test(projectId)) return null;
  return `projects/${projectId}/images/${projectImageObjectId(bytes)}`;
}

const SHA256 = /^[a-f0-9]{64}$/;

export function projectImageMaxParts(): number {
  return Math.ceil((PROJECT_IMAGE_BYTE_LIMIT - 1) / PROJECT_IMAGE_PART_BYTES);
}

export function projectImageClaimedPath(projectId: string, sha256: string): string | null {
  if (!PROJECT_ID.test(projectId) || !SHA256.test(sha256)) return null;
  return `projects/${projectId}/images/${sha256}`;
}

export function projectImagePartPath(projectId: string, sha256: string, part: number): string | null {
  if (!Number.isInteger(part) || part < 0 || part >= projectImageMaxParts()) return null;
  if (!PROJECT_ID.test(projectId) || !SHA256.test(sha256)) return null;
  return `project-image-parts/${projectId}/${sha256}/${part}`;
}

export function projectImagePartPlan(part: number, parts: number): { ok: true } | { ok: false; status: number; error: string } {
  const max = projectImageMaxParts();
  if (!Number.isInteger(part) || !Number.isInteger(parts) || part < 0 || parts < 1 || part >= parts || parts > max) {
    return { ok: false, status: 400, error: "Could not upload the image." };
  }
  return { ok: true };
}

export function assembleProjectImageParts(
  parts: Uint8Array[],
  claimedSha256: string
): { ok: true; bytes: Uint8Array } | { ok: false; status: number; error: string } {
  let total = 0;
  for (const part of parts) {
    if (!part.byteLength || part.byteLength > PROJECT_IMAGE_PART_BYTES) {
      return { ok: false, status: 413, error: "image-too-large" };
    }
    total += part.byteLength;
  }
  if (!total || total >= PROJECT_IMAGE_BYTE_LIMIT) return { ok: false, status: 413, error: "image-too-large" };
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  if (projectImageObjectId(bytes) !== claimedSha256) return { ok: false, status: 400, error: "Could not upload the image." };
  return { ok: true, bytes };
}

export async function authorizeProjectImageWriter(params: {
  uid: string;
  projectId: string;
  contentType: string;
  loadProject: (projectId: string) => Promise<Record<string, unknown> | null>;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!params.uid) return { ok: false, status: 401, error: "Sign in required." };
  if (!PROJECT_ID.test(params.projectId)) return { ok: false, status: 404, error: "This project is not available." };
  const declared = normalizeImageContentType(params.contentType);
  if (!PROJECT_IMAGE_CONTENT_TYPES.includes(declared as ProjectImageContentType)) {
    return { ok: false, status: 400, error: "Use a JPEG, PNG, WebP, or GIF image." };
  }
  const project = await params.loadProject(params.projectId);
  if (!project) return { ok: false, status: 404, error: "This project is not available." };
  if (!projectImageWriterRole(project, params.uid)) return { ok: false, status: 403, error: "Could not upload the image." };
  return { ok: true };
}

export function projectImageWriterRole(data: Record<string, unknown> | null, uid: string): "owner" | "editor" | null {
  if (!data || !uid) return null;
  const members = data.members;
  if (!members || typeof members !== "object" || Array.isArray(members)) return null;
  const role = (members as Record<string, unknown>)[uid];
  if (role !== "owner" && role !== "editor") return null;
  const memberUids = data.memberUids;
  if (!Array.isArray(memberUids) || !memberUids.includes(uid)) return null;
  return role;
}

export function existingDownloadToken(
  metadata: { contentType?: string; size?: string | number; metadata?: Record<string, string> } | null,
  byteLength: number,
  contentType: string
): string | null {
  if (!metadata) return null;
  if (metadata.contentType !== contentType) return null;
  if (Number(metadata.size) !== byteLength) return null;
  const token = String(metadata.metadata?.firebaseStorageDownloadTokens || "").split(",")[0];
  return token || null;
}

export async function prepareProjectImageUpload(params: {
  uid: string;
  projectId: string;
  bytes: Uint8Array;
  contentType: string;
  loadProject: (projectId: string) => Promise<Record<string, unknown> | null>;
}): Promise<PreparedProjectImage> {
  if (!params.uid) return { ok: false, status: 401, error: "Sign in required." };
  if (!PROJECT_ID.test(params.projectId)) return { ok: false, status: 404, error: "This project is not available." };
  if (!params.bytes.byteLength || params.bytes.byteLength >= PROJECT_IMAGE_BYTE_LIMIT) {
    return { ok: false, status: 413, error: "image-too-large" };
  }
  const storagePath = projectImageStoragePath(params.projectId, params.bytes);
  if (!storagePath) return { ok: false, status: 404, error: "This project is not available." };
  const declared = normalizeImageContentType(params.contentType);
  const sniffed = sniffedImageType(params.bytes);
  if (!sniffed || sniffed !== declared) return { ok: false, status: 400, error: "Use a JPEG, PNG, WebP, or GIF image." };
  const project = await params.loadProject(params.projectId);
  if (!project) return { ok: false, status: 404, error: "This project is not available." };
  if (!projectImageWriterRole(project, params.uid)) return { ok: false, status: 403, error: "Could not upload the image." };
  return { ok: true, storagePath, contentType: sniffed };
}
