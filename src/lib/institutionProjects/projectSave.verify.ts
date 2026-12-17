/**
 * Institution Projects image save: one project, no data URLs, and a newer edit wins.
 * Run: npx --yes tsx src/lib/institutionProjects/projectSave.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { reportHasLocalImages } from "./imageAssets";
import { commitProjectSave, type ProjectWriteResult } from "./projectSave";
import { createReportFromTemplate } from "./templates";
import type { InstitutionReport } from "./types";

const root = process.cwd();
const editor = fs.readFileSync(path.join(root, "src/components/institutionProjects/ProjectEditor.tsx"), "utf8");
assert.equal(editor.includes("if (!dirty || !projectId || !user"), false, "autosave must not require an existing project id");
assert.equal(editor.includes("commitProjectSave"), true);
assert.equal(editor.includes("fittedImageMm"), true);

const dataUrl = "data:image/png;base64,AAAA";

function withImage(report: InstitutionReport, id: string, src: string): InstitutionReport {
  return {
    ...report,
    blocks: [
      ...report.blocks,
      { id, kind: "image", text: "", image: { src, storagePath: null, widthMm: 40, heightMm: 30, alt: "Fictional photo" } },
    ],
  };
}

function harness(start: InstitutionReport) {
  let projectId: string | null = null;
  let revision = 0;
  let epoch = 1;
  let latest = start;
  let creates = 0;
  let uploads = 0;
  const writes: InstitutionReport[] = [];
  let failUpload = false;
  let failWrite: ProjectWriteResult | "throw" | null = null;
  const duringUpload = { run: (_snapshot: InstitutionReport) => {} };

  async function save(snapshot = latest, at = epoch) {
    const result = await commitProjectSave({
      projectId,
      baseRevision: revision || 1,
      snapshot,
      epoch: at,
      readEpoch: () => epoch,
      createProject: async (report) => {
        creates += 1;
        assert.equal(reportHasLocalImages(report), false, "create payload still has a data URL");
        assert.equal(JSON.stringify(report).includes("data:"), false);
        projectId = "project-1";
        revision = 1;
        return projectId;
      },
      materialize: async (id, report) => {
        uploads += 1;
        duringUpload.run(report);
        if (failUpload) {
          const error = new Error("denied");
          Object.assign(error, { code: "storage/unauthorized" });
          throw error;
        }
        return {
          ...report,
          blocks: report.blocks.map((block) =>
            block.image?.src?.startsWith("data:")
              ? { ...block, image: { ...block.image, src: `https://example.test/${id}/${block.id}`, storagePath: `projects/${id}/images/${block.id}` } }
              : block,
          ),
        };
      },
      writeProject: async (_id, _base, report) => {
        if (failWrite === "throw") {
          const error = new Error("denied");
          Object.assign(error, { code: "permission-denied" });
          throw error;
        }
        if (failWrite) return failWrite;
        assert.equal(reportHasLocalImages(report), false, "firestore payload still has a data URL");
        writes.push(report);
        revision += 1;
        return { ok: true, revision };
      },
    });
    if (result.projectId) projectId = result.projectId;
    if (typeof result.revision === "number" && (result.created || result.status === "saved" || (result.status === "stale" && result.wrote))) {
      revision = result.revision;
    }
    if (result.status === "saved" && epoch === at) latest = result.report;
    else latest = (await import("./imageAssets")).mergeUploadedAssets(latest, result.snapshot, result.uploaded);
    return result;
  }

  return {
    save,
    get state() {
      return { projectId, revision, latest, creates, uploads, writes };
    },
    get epoch() {
      return epoch;
    },
    set epoch(value: number) {
      epoch = value;
    },
    get latest() {
      return latest;
    },
    set latest(value: InstitutionReport) {
      latest = value;
    },
    set failUpload(value: boolean) {
      failUpload = value;
    },
    set failWrite(value: ProjectWriteResult | "throw" | null) {
      failWrite = value;
    },
    set duringUpload(value: (snapshot: InstitutionReport) => void) {
      duringUpload.run = value;
    },
  };
}

async function main() {
  const blank = createReportFromTemplate("blank");
  const first = harness(withImage(blank, "pixabay", dataUrl));
  first.failUpload = true;
  const uploadFailed = await first.save();
  assert.equal(uploadFailed.status, "error");
  assert.equal(uploadFailed.status === "error" && uploadFailed.stage, "upload");
  assert.match(uploadFailed.status === "error" ? uploadFailed.message : "", /Could not upload the image \(storage\/unauthorized\)/);
  assert.equal(first.state.creates, 1);
  assert.equal(first.state.projectId, "project-1");
  assert.equal(first.state.latest.blocks.some((block) => block.image?.src === dataUrl), true, "the local image stays after a failed upload");
  assert.equal(reportHasLocalImages(first.state.latest), true);

  first.failUpload = false;
  const uploaded = await first.save();
  assert.equal(uploaded.status, "saved");
  assert.equal(first.state.creates, 1, "retry uses the same project");
  assert.equal(first.state.uploads, 2);
  assert.equal(first.state.latest.blocks.find((block) => block.id === "pixabay")?.image?.src.startsWith("https://example.test/"), true);
  assert.equal(reportHasLocalImages(first.state.latest), false);

  const before = first.state.uploads;
  const again = await first.save();
  assert.equal(again.status, "saved");
  assert.equal(first.state.uploads, before, "a stored image is not uploaded again");
  assert.equal(first.state.creates, 1);

  const racing = harness(withImage(blank, "local", dataUrl));
  racing.duringUpload = () => {
    racing.epoch = 2;
    racing.latest = {
      ...racing.latest,
      title: "Edited while uploading",
      blocks: [
        ...racing.latest.blocks,
        { id: "second", kind: "image", text: "", image: { src: dataUrl, storagePath: null, widthMm: 30, heightMm: 20, alt: "Second fictional photo" } },
      ],
    };
  };
  const stale = await racing.save();
  assert.equal(stale.status, "stale", stale.status === "error" ? `${stale.stage}: ${stale.message}` : stale.status);
  assert.equal(racing.state.writes.length, 0, "a newer edit is not overwritten by the in-flight report");
  assert.equal(racing.state.latest.title, "Edited while uploading");
  assert.equal(racing.state.latest.blocks.find((block) => block.id === "local")?.image?.src.startsWith("https://example.test/"), true);
  assert.equal(racing.state.latest.blocks.find((block) => block.id === "second")?.image?.src, dataUrl);
  const follow = await racing.save(racing.state.latest, 2);
  assert.equal(follow.status, "saved");
  assert.equal(racing.state.creates, 1);
  assert.equal(racing.state.writes.at(-1)?.title, "Edited while uploading");
  assert.equal(racing.state.writes.at(-1)?.blocks.some((block) => block.id === "second"), true);
  assert.equal(reportHasLocalImages(racing.state.latest), false);

  const removed = harness(withImage(blank, "gone", dataUrl));
  removed.duringUpload = (snapshot) => {
    removed.epoch = 2;
    removed.latest = { ...snapshot, blocks: snapshot.blocks.filter((block) => block.id !== "gone") };
  };
  const dropped = await removed.save();
  assert.equal(dropped.status, "stale");
  assert.equal(removed.state.latest.blocks.some((block) => block.id === "gone"), false, "a removed image is not restored from the upload");

  const firestore = harness(withImage(blank, "kept", dataUrl));
  firestore.failWrite = "throw";
  const writeFailed = await firestore.save();
  assert.equal(writeFailed.status, "error");
  assert.equal(writeFailed.status === "error" && writeFailed.stage, "firestore");
  assert.match(writeFailed.status === "error" ? writeFailed.message : "", /Could not save this project \(permission-denied\)/);
  assert.equal(firestore.state.creates, 1);
  assert.equal(firestore.state.latest.blocks.find((block) => block.id === "kept")?.image?.src.startsWith("https://example.test/"), true);
  firestore.failWrite = null;
  const uploadsBeforeRetry = firestore.state.uploads;
  const retried = await firestore.save();
  assert.equal(retried.status, "saved");
  assert.equal(firestore.state.creates, 1);
  assert.equal(firestore.state.uploads, uploadsBeforeRetry, "a finished upload is not repeated after a Firestore failure");

  const conflicted = harness(withImage(blank, "mine", dataUrl));
  conflicted.failWrite = { ok: false, reason: "conflict" };
  const conflict = await conflicted.save();
  assert.equal(conflict.status, "conflict");
  assert.equal(conflicted.state.latest.blocks.find((block) => block.id === "mine")?.image?.src.startsWith("data:"), false);

  console.log("projectSave.verify: pass");
}

void main();
