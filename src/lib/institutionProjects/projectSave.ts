import { mergeUploadedAssets, reportHasLocalImages, reportWithoutLocalImages } from "./imageAssets";
import { describeProjectSaveError } from "./permissions";
import type { InstitutionReport } from "./types";

export type ProjectWriteResult =
  | { ok: true; revision: number }
  | { ok: false; reason: "conflict" | "forbidden" | "missing" | "too-large" | "image"; project?: unknown };

export type SaveStage = "create" | "upload" | "firestore";

type SaveCarry = {
  projectId: string | null;
  created: boolean;
  revision: number | null;
  snapshot: InstitutionReport;
  uploaded: InstitutionReport;
};

export type CommitProjectSaveResult =
  | (SaveCarry & { status: "saved"; projectId: string; revision: number; report: InstitutionReport })
  | (SaveCarry & { status: "stale"; projectId: string; wrote: boolean })
  | (SaveCarry & { status: "conflict"; projectId: string; project?: unknown })
  | (SaveCarry & { status: "forbidden"; projectId: string; message: string })
  | (SaveCarry & { status: "error"; stage: SaveStage; message: string });

export function projectWriteFailureMessage(reason: string): string {
  if (reason === "forbidden") return "You can view this project, but you cannot edit it.";
  if (reason === "image") return "Could not save this project because an image is still waiting to upload.";
  if (reason === "too-large") return "This project is too large to save.";
  if (reason === "missing") return "Could not save this project because it is missing.";
  return "Could not save this project.";
}

/**
 * Create once, upload local images, then write the report.
 * A newer edit skips the write. The caller merges any finished upload into the current report.
 */
export async function commitProjectSave(params: {
  projectId: string | null;
  baseRevision: number;
  snapshot: InstitutionReport;
  epoch: number;
  readEpoch: () => number;
  createProject: (report: InstitutionReport) => Promise<string>;
  materialize: (projectId: string, report: InstitutionReport) => Promise<InstitutionReport>;
  writeProject: (projectId: string, baseRevision: number, report: InstitutionReport) => Promise<ProjectWriteResult>;
}): Promise<CommitProjectSaveResult> {
  const snapshot = params.snapshot;
  let id = params.projectId;
  let created = false;
  let base = params.baseRevision > 0 ? params.baseRevision : 1;
  try {
    if (!id) {
      const stripped = reportWithoutLocalImages(snapshot);
      if (reportHasLocalImages(stripped)) throw new Error("image-not-uploaded");
      id = await params.createProject(stripped);
      created = true;
      base = 1;
    }
  } catch (error) {
    return {
      status: "error",
      stage: "create",
      projectId: null,
      created: false,
      revision: null,
      snapshot,
      uploaded: snapshot,
      message: describeProjectSaveError(error),
    };
  }

  let uploaded = snapshot;
  if (reportHasLocalImages(snapshot)) {
    try {
      uploaded = await params.materialize(id, snapshot);
    } catch (error) {
      return {
        status: "error",
        stage: "upload",
        projectId: id,
        created,
        revision: created ? 1 : base,
        snapshot,
        uploaded: snapshot,
        message: describeProjectSaveError(error),
      };
    }
  }
  if (reportHasLocalImages(uploaded)) {
    return {
      status: "error",
      stage: "upload",
      projectId: id,
      created,
      revision: created ? 1 : base,
      snapshot,
      uploaded,
      message: "Could not upload the image.",
    };
  }

  const carry = { projectId: id, created, snapshot, uploaded };
  if (params.readEpoch() !== params.epoch) {
    return { ...carry, status: "stale", revision: created ? 1 : base, wrote: false };
  }

  let saved: ProjectWriteResult;
  try {
    saved = await params.writeProject(id, base, uploaded);
  } catch (error) {
    return {
      ...carry,
      status: "error",
      stage: "firestore",
      revision: created ? 1 : base,
      message: describeProjectSaveError(error),
    };
  }
  if (!saved.ok) {
    if (saved.reason === "conflict") {
      return { ...carry, status: "conflict", revision: created ? 1 : base, project: saved.project };
    }
    if (saved.reason === "forbidden") {
      return {
        ...carry,
        status: "forbidden",
        revision: created ? 1 : base,
        message: projectWriteFailureMessage("forbidden"),
      };
    }
    return {
      ...carry,
      status: "error",
      stage: "firestore",
      revision: created ? 1 : base,
      message: projectWriteFailureMessage(saved.reason),
    };
  }
  if (params.readEpoch() !== params.epoch) {
    return { ...carry, status: "stale", revision: saved.revision, wrote: true };
  }
  return { ...carry, status: "saved", revision: saved.revision, report: uploaded };
}

export { mergeUploadedAssets };
