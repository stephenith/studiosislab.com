import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from "firebase/firestore";
import { auth } from "@/lib/firebaseAuth";
import { db } from "@/lib/firebaseData";
import { reportHasLocalImages, reportWithoutLocalImages } from "./imageAssets";
import { PROJECT_IMAGE_PART_BYTES, projectImageWithinLimit, saveDecision } from "./permissions";
import { pageChromePayload, sanitizePageChromeSettings } from "./pageChrome";
import type { CoverFields, InstitutionReport, PageMarginsMm, ProjectRole, ReportBlock } from "./types";

export { reportHasLocalImages, reportWithoutLocalImages } from "./imageAssets";

export const MAX_REPORT_JSON_CHARS = 700_000;

export type StoredProject = InstitutionReport & {
  id: string;
  ownerUid: string;
  revision: number;
  role: ProjectRole;
  members: Record<string, ProjectRole>;
  memberUids: string[];
  memberProfiles: Record<string, { role: ProjectRole; name: string }>;
  templateId: string | null;
  templateVersion: number | null;
  updatedAt: Date | null;
  createdAt: Date | null;
};

export type ProjectSaveResult =
  | { ok: true; projectId: string; revision: number }
  | { ok: false; reason: "conflict" | "forbidden" | "missing" | "too-large" | "image"; project?: StoredProject };

function asDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  const stamp = value as Timestamp;
  if (typeof stamp.toDate === "function") return stamp.toDate();
  return null;
}

function asRole(value: unknown): ProjectRole | null {
  return value === "owner" || value === "editor" || value === "viewer" ? value : null;
}

export function storedFromSnapshot(id: string, uid: string, data: Record<string, unknown>): StoredProject | null {
  const role = asRole((data.members as Record<string, unknown> | undefined)?.[uid]);
  if (!role) return null;
  const margins = data.marginsMm as PageMarginsMm | undefined;
  const pageChrome = sanitizePageChromeSettings(data.pageChrome);
  return {
    id,
    title: String(data.title || "Untitled project"),
    pageSize: "A4",
    marginsMm: {
      top: Number(margins?.top) || 20,
      right: Number(margins?.right) || 20,
      bottom: Number(margins?.bottom) || 20,
      left: Number(margins?.left) || 20,
    },
    cover: (data.cover as CoverFields) || {
      institution: "",
      projectTitle: "",
      studentName: "",
      studentId: "",
      course: "",
      department: "",
      supervisor: "",
      academicYear: "",
      logoSrc: null,
      logoStoragePath: null,
    },
    coverHidden: data.coverHidden === true,
    ...(data.showPageNumbers === false ? { showPageNumbers: false } : {}),
    blocks: Array.isArray(data.blocks) ? (data.blocks as ReportBlock[]) : [],
    ...(pageChrome ? { pageChrome } : {}),
    ownerUid: String(data.ownerUid || ""),
    revision: Number(data.revision) || 0,
    role,
    members: (data.members as Record<string, ProjectRole>) || {},
    memberUids: Array.isArray(data.memberUids) ? data.memberUids.map(String) : [],
    memberProfiles: (data.memberProfiles as StoredProject["memberProfiles"]) || {},
    templateId: data.templateId ? String(data.templateId) : null,
    templateVersion: typeof data.templateVersion === "number" ? data.templateVersion : null,
    updatedAt: asDate(data.updatedAt),
    createdAt: asDate(data.createdAt),
  };
}

function contentPayload(report: InstitutionReport) {
  const pageChrome = pageChromePayload(report);
  return {
    title: report.title.slice(0, 180),
    pageSize: "A4" as const,
    marginsMm: report.marginsMm,
    cover: report.cover,
    coverHidden: report.coverHidden === true,
    ...(report.showPageNumbers === false ? { showPageNumbers: false } : {}),
    blocks: report.blocks,
    ...(pageChrome ? { pageChrome } : {}),
  };
}

export function reportTooLarge(report: InstitutionReport): boolean {
  return JSON.stringify(contentPayload(report)).length > MAX_REPORT_JSON_CHARS;
}

export async function createInstitutionProject(params: {
  uid: string;
  ownerName: string;
  report: InstitutionReport;
  templateId: string | null;
  templateVersion: number | null;
}): Promise<string> {
  if (reportHasLocalImages(params.report)) throw new Error("image-not-uploaded");
  if (reportTooLarge(params.report)) throw new Error("too-large");
  const id = crypto.randomUUID();
  const profile = { role: "owner" as const, name: params.ownerName || "Owner" };
  await setDoc(doc(db, "projects", id), {
    ...contentPayload(params.report),
    ownerUid: params.uid,
    revision: 1,
    members: { [params.uid]: "owner" },
    memberUids: [params.uid],
    memberProfiles: { [params.uid]: profile },
    templateId: params.templateId,
    templateVersion: params.templateVersion,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    savedBy: params.uid,
  });
  await setDoc(doc(db, "users", params.uid, "projectAccess", id), {
    projectId: id,
    role: "owner",
    createdAt: serverTimestamp(),
  });
  return id;
}

export async function readInstitutionProject(projectId: string, uid: string): Promise<StoredProject | null> {
  const snap = await getDoc(doc(db, "projects", projectId));
  if (!snap.exists()) return null;
  return storedFromSnapshot(snap.id, uid, snap.data() as Record<string, unknown>);
}

export async function saveInstitutionProject(params: {
  projectId: string;
  uid: string;
  baseRevision: number;
  report: InstitutionReport;
}): Promise<ProjectSaveResult> {
  if (reportHasLocalImages(params.report)) return { ok: false, reason: "image" };
  if (reportTooLarge(params.report)) return { ok: false, reason: "too-large" };
  const ref = doc(db, "projects", params.projectId);
  try {
    const revision = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error("missing");
      const data = snap.data() as Record<string, unknown>;
      const members = (data.members as Record<string, ProjectRole>) || {};
      const decision = saveDecision(members[params.uid], Number(data.revision) || 0, params.baseRevision);
      if (decision === "forbidden") throw new Error("forbidden");
      if (decision === "conflict") throw new Error("conflict");
      const next = params.baseRevision + 1;
      tx.update(ref, {
        ...contentPayload(params.report),
        revision: next,
        updatedAt: serverTimestamp(),
        savedBy: params.uid,
        ownerUid: data.ownerUid,
        members: data.members,
        memberUids: data.memberUids,
        memberProfiles: data.memberProfiles || {},
        createdAt: data.createdAt,
        templateId: data.templateId ?? null,
        templateVersion: data.templateVersion ?? null,
      });
      return next;
    });
    return { ok: true, projectId: params.projectId, revision };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    if (reason === "conflict" || reason === "forbidden" || reason === "missing") {
      const project = reason === "missing" ? undefined : await readInstitutionProject(params.projectId, params.uid);
      return { ok: false, reason, project: project || undefined };
    }
    throw error;
  }
}

export async function listAccessibleProjects(uid: string): Promise<StoredProject[]> {
  const access = await getDocs(collection(db, "users", uid, "projectAccess"));
  const projects = await Promise.all(access.docs.map((row) => readInstitutionProject(row.id, uid)));
  return projects
    .filter((project): project is StoredProject => Boolean(project))
    .sort((a, b) => (b.updatedAt?.getTime() || 0) - (a.updatedAt?.getTime() || 0));
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; contentType: string } {
  const match = /^data:([^;,]+);base64,(.*)$/.exec(dataUrl);
  if (!match) throw new Error("image-not-uploaded");
  const rawType = match[1].toLowerCase();
  const allowed = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"]);
  if (!allowed.has(rawType)) throw new Error("Use a JPEG, PNG, WebP, or GIF image.");
  const contentType = rawType === "image/jpg" ? "image/jpeg" : rawType;
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  if (!projectImageWithinLimit(bytes.byteLength)) throw new Error("image-too-large");
  return { blob: new Blob([bytes], { type: contentType }), contentType };
}

export async function materializeReportAssets(projectId: string, report: InstitutionReport): Promise<InstitutionReport> {
  let cover = report.cover;
  if (cover.logoSrc?.startsWith("data:")) {
    const file = dataUrlToBlob(cover.logoSrc);
    const uploaded = await uploadProjectImage({ projectId, file: file.blob, contentType: file.contentType });
    cover = { ...cover, logoSrc: uploaded.downloadURL, logoStoragePath: uploaded.storagePath };
  }
  const blocks: ReportBlock[] = [];
  for (const block of report.blocks) {
    let next = block;
    if (block.image?.src?.startsWith("data:")) {
      const file = dataUrlToBlob(block.image.src);
      const uploaded = await uploadProjectImage({ projectId, file: file.blob, contentType: file.contentType });
      next = { ...next, image: { ...block.image, src: uploaded.downloadURL, storagePath: uploaded.storagePath } };
    }
    if (block.cover?.logoSrc?.startsWith("data:")) {
      const file = dataUrlToBlob(block.cover.logoSrc);
      const uploaded = await uploadProjectImage({ projectId, file: file.blob, contentType: file.contentType });
      next = { ...next, cover: { ...block.cover, logoSrc: uploaded.downloadURL, logoStoragePath: uploaded.storagePath } };
    }
    blocks.push(next);
  }
  return { ...report, cover, blocks };
}

export type ProjectInvite = {
  inviteId: string;
  projectId: string;
  projectTitle: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  role: "editor" | "viewer";
  status: string;
};

function inviteFrom(data: Record<string, unknown>): ProjectInvite {
  return {
    inviteId: String(data.inviteId || ""),
    projectId: String(data.projectId || ""),
    projectTitle: String(data.projectTitle || "Project"),
    fromUid: String(data.fromUid || ""),
    fromName: String(data.fromName || "Student"),
    toUid: String(data.toUid || ""),
    toName: String(data.toName || "Student"),
    role: data.role === "editor" ? "editor" : "viewer",
    status: String(data.status || ""),
  };
}

export async function listProjectInvites(uid: string, box: "incomingInvites" | "outgoingInvites"): Promise<ProjectInvite[]> {
  const snap = await getDocs(collection(db, "users", uid, box));
  return snap.docs.map((row) => inviteFrom(row.data() as Record<string, unknown>));
}

export async function uploadProjectImage(params: {
  projectId: string;
  file: Blob;
  contentType: string;
}): Promise<{ downloadURL: string; storagePath: string }> {
  if (!projectImageWithinLimit(params.file.size)) throw new Error("image-too-large");
  const allowed = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
  if (!allowed.has(params.contentType)) throw new Error("Use a JPEG, PNG, WebP, or GIF image.");
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Sign in required.");
  const digest = await crypto.subtle.digest("SHA-256", await params.file.arrayBuffer());
  const sha256 = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const parts = Math.max(1, Math.ceil(params.file.size / PROJECT_IMAGE_PART_BYTES));
  const storagePathPattern = new RegExp(`^projects/${params.projectId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/images/[a-f0-9]{64}$`);
  for (let part = 0; part < parts; part += 1) {
    const slice = params.file.slice(part * PROJECT_IMAGE_PART_BYTES, Math.min(params.file.size, (part + 1) * PROJECT_IMAGE_PART_BYTES));
    const response = await fetch(`/api/projects/images?projectId=${encodeURIComponent(params.projectId)}&part=${part}&parts=${parts}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": params.contentType, "X-Image-Sha256": sha256 },
      body: slice,
    });
    const payload = (await response.json().catch(() => ({}))) as { downloadURL?: string; storagePath?: string; error?: string };
    if (!response.ok) {
      if (payload.error === "image-too-large") throw new Error("image-too-large");
      if (typeof payload.error === "string" && payload.error.startsWith("Use a JPEG")) throw new Error(payload.error);
      const error = new Error(typeof payload.error === "string" ? payload.error : "Could not upload the image.");
      if (response.status === 403) Object.assign(error, { code: "storage/unauthorized" });
      throw error;
    }
    if (payload.downloadURL && payload.storagePath) {
      if (!storagePathPattern.test(payload.storagePath)) throw new Error("Could not upload the image.");
      return { downloadURL: payload.downloadURL, storagePath: payload.storagePath };
    }
  }
  throw new Error("Could not upload the image.");
}

export async function readDiscoverability(uid: string): Promise<{ discoverable: boolean; institutionLabel: string }> {
  const snap = await getDoc(doc(db, "directory", uid));
  if (!snap.exists()) return { discoverable: false, institutionLabel: "" };
  const data = snap.data() as Record<string, unknown>;
  return { discoverable: Boolean(data.discoverable), institutionLabel: String(data.institutionLabel || "") };
}
