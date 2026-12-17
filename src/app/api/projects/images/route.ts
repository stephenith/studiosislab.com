import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminStorage } from "@/lib/firebaseAdmin";
import {
  assembleProjectImageParts,
  authorizeProjectImageWriter,
  existingDownloadToken,
  normalizeImageContentType,
  prepareProjectImageUpload,
  sniffedImageType,
  projectImageClaimedPath,
  projectImageObjectId,
  projectImagePartPath,
  projectImagePartPlan,
} from "@/lib/institutionProjects/imageUpload";
import { PROJECT_IMAGE_BYTE_LIMIT, PROJECT_IMAGE_PART_BYTES } from "@/lib/institutionProjects/permissions";
import { isUser, requireUser } from "@/lib/institutionProjects/server";

export const runtime = "nodejs";
export const maxDuration = 60;

function downloadUrl(bucket: string, storagePath: string, token: string): string {
  return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(storagePath)}?alt=media&token=${token}`;
}

function jsonError(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

function preconditionFailed(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  const code = (error as { code?: unknown }).code;
  return code === 412 || code === "412";
}

async function loadProject(projectId: string): Promise<Record<string, unknown> | null> {
  const snap = await adminDb.collection("projects").doc(projectId).get();
  return snap.exists ? ((snap.data() || {}) as Record<string, unknown>) : null;
}

async function storedImage(storagePath: string): Promise<{ token: string } | null> {
  const file = adminStorage.file(storagePath);
  const [exists] = await file.exists();
  if (!exists) return null;
  const [metadata] = await file.getMetadata();
  const token = existingDownloadToken(
    {
      contentType: metadata.contentType,
      size: metadata.size,
      metadata: (metadata.metadata || {}) as Record<string, string>,
    },
    Number(metadata.size),
    String(metadata.contentType || "")
  );
  const size = Number(metadata.size);
  if (!token || !metadata.contentType || !Number.isFinite(size) || size <= 0 || size >= PROJECT_IMAGE_BYTE_LIMIT) return null;
  return { token };
}

async function reuseToken(storagePath: string, byteLength: number, contentType: string): Promise<string | null> {
  const file = adminStorage.file(storagePath);
  const [exists] = await file.exists();
  if (!exists) return null;
  const [metadata] = await file.getMetadata();
  return existingDownloadToken(
    {
      contentType: metadata.contentType,
      size: metadata.size,
      metadata: (metadata.metadata || {}) as Record<string, string>,
    },
    byteLength,
    contentType
  );
}

async function saveNewObject(storagePath: string, bytes: Uint8Array, contentType: string): Promise<string> {
  const file = adminStorage.file(storagePath);
  const token = randomUUID();
  try {
    await file.save(Buffer.from(bytes), {
      resumable: false,
      preconditionOpts: { ifGenerationMatch: 0 },
      metadata: {
        contentType,
        metadata: { firebaseStorageDownloadTokens: token },
      },
    });
    return token;
  } catch (error) {
    if (!preconditionFailed(error)) throw error;
    const existing = await reuseToken(storagePath, bytes.byteLength, contentType);
    if (!existing) throw error;
    return existing;
  }
}

async function deleteParts(projectId: string, sha256: string, count: number): Promise<void> {
  await Promise.all(
    Array.from({ length: count }, async (_, index) => {
      const path = projectImagePartPath(projectId, sha256, index);
      if (!path) return;
      await adminStorage.file(path).delete({ ignoreNotFound: true });
    })
  );
}

export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (!isUser(user)) return user;

  const projectId = req.nextUrl.searchParams.get("projectId") || "";
  const part = Number(req.nextUrl.searchParams.get("part"));
  const parts = Number(req.nextUrl.searchParams.get("parts"));
  const sha256 = (req.headers.get("x-image-sha256") || "").trim().toLowerCase();
  const plan = projectImagePartPlan(part, parts);
  if (!plan.ok) return jsonError(plan.status, plan.error);
  const storagePath = projectImageClaimedPath(projectId, sha256);
  if (!storagePath) return jsonError(400, "Could not upload the image.");

  const declaredLength = Number(req.headers.get("content-length") || "");
  if (Number.isFinite(declaredLength) && declaredLength > PROJECT_IMAGE_PART_BYTES) {
    return jsonError(413, "image-too-large");
  }
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (!bytes.byteLength || bytes.byteLength > PROJECT_IMAGE_PART_BYTES) return jsonError(413, "image-too-large");

  const allowed = await authorizeProjectImageWriter({
    uid: user.uid,
    projectId,
    contentType: req.headers.get("content-type") || "",
    loadProject,
  });
  if (!allowed.ok) return jsonError(allowed.status, allowed.error);
  if (part * PROJECT_IMAGE_PART_BYTES + bytes.byteLength >= PROJECT_IMAGE_BYTE_LIMIT) {
    try {
      await deleteParts(projectId, sha256, part);
    } catch {
      // The oversized image is still refused when part cleanup fails.
    }
    return jsonError(413, "image-too-large");
  }

  try {
    if (parts === 1) {
      const sniffed = sniffedImageType(bytes);
      const declared = normalizeImageContentType(req.headers.get("content-type") || "");
      if (!sniffed || sniffed !== declared) return jsonError(400, "Use a JPEG, PNG, WebP, or GIF image.");
    }
    const already = await storedImage(storagePath);
    if (already) {
      return NextResponse.json({
        ok: true,
        downloadURL: downloadUrl(adminStorage.name, storagePath, already.token),
        storagePath,
      });
    }

    if (parts === 1) {
      if (projectImageObjectId(bytes) !== sha256) return jsonError(400, "Could not upload the image.");
      const prepared = await prepareProjectImageUpload({
        uid: user.uid,
        projectId,
        bytes,
        contentType: req.headers.get("content-type") || "",
        loadProject,
      });
      if (!prepared.ok) return jsonError(prepared.status, prepared.error);
      const token = await saveNewObject(prepared.storagePath, bytes, prepared.contentType);
      return NextResponse.json({
        ok: true,
        downloadURL: downloadUrl(adminStorage.name, prepared.storagePath, token),
        storagePath: prepared.storagePath,
      });
    }

    const partPath = projectImagePartPath(projectId, sha256, part);
    if (!partPath) return jsonError(400, "Could not upload the image.");
    await adminStorage.file(partPath).save(Buffer.from(bytes), { resumable: false });
    if (part < parts - 1) return NextResponse.json({ ok: true, received: part });

    const downloaded: Uint8Array[] = [];
    for (let index = 0; index < parts; index += 1) {
      const path = projectImagePartPath(projectId, sha256, index);
      if (!path) return jsonError(400, "Could not upload the image.");
      const piece = adminStorage.file(path);
      const [exists] = await piece.exists();
      if (!exists) return jsonError(400, "Could not upload the image.");
      const [buf] = await piece.download();
      downloaded.push(buf);
    }
    const assembled = assembleProjectImageParts(downloaded, sha256);
    if (!assembled.ok) {
      await deleteParts(projectId, sha256, parts);
      return jsonError(assembled.status, assembled.error);
    }
    const prepared = await prepareProjectImageUpload({
      uid: user.uid,
      projectId,
      bytes: assembled.bytes,
      contentType: req.headers.get("content-type") || "",
      loadProject,
    });
    if (!prepared.ok) {
      await deleteParts(projectId, sha256, parts);
      return jsonError(prepared.status, prepared.error);
    }
    const token = (await reuseToken(prepared.storagePath, assembled.bytes.byteLength, prepared.contentType))
      || (await saveNewObject(prepared.storagePath, assembled.bytes, prepared.contentType));
    await deleteParts(projectId, sha256, parts);
    return NextResponse.json({
      ok: true,
      downloadURL: downloadUrl(adminStorage.name, prepared.storagePath, token),
      storagePath: prepared.storagePath,
    });
  } catch {
    return jsonError(500, "Could not upload the image.");
  }
}
