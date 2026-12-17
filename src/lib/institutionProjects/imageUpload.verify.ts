import assert from "node:assert/strict";
import {
  assembleProjectImageParts,
  existingDownloadToken,
  prepareProjectImageUpload,
  projectImageClaimedPath,
  projectImagePartPath,
  projectImagePartPlan,
  projectImageStoragePath,
  projectImageWriterRole,
} from "./imageUpload";
import { PROJECT_IMAGE_BYTE_LIMIT } from "./permissions";

const owner = "owner-1";
const editor = "editor-1";
const viewer = "viewer-1";
const projectId = "11111111-1111-4111-8111-111111111111";

function project(role: "owner" | "editor" | "viewer", uid: string) {
  return {
    members: { [uid]: role },
    memberUids: [uid],
  };
}

const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const gif = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
const webp = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
const svg = Uint8Array.from(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"));

async function main() {
async function prepare(
  uid: string,
  bytes: Uint8Array,
  contentType: string,
  data: Record<string, unknown> | null,
  id = projectId
) {
  return prepareProjectImageUpload({
    uid,
    projectId: id,
    bytes,
    contentType,
    loadProject: async () => data,
  });
}

const ownerUpload = await prepare(owner, jpeg, "image/jpeg", project("owner", owner));
assert.equal(ownerUpload.ok, true);
if (ownerUpload.ok) {
  assert.match(ownerUpload.storagePath, new RegExp(`^projects/${projectId}/images/[a-f0-9]{64}$`));
  assert.equal(ownerUpload.storagePath.includes(".."), false);
  assert.equal(ownerUpload.contentType, "image/jpeg");
}

const editorUpload = await prepare(editor, png, "image/png", project("editor", editor));
assert.equal(editorUpload.ok, true);

const again = projectImageStoragePath(projectId, jpeg);
assert.equal(again, ownerUpload.ok ? ownerUpload.storagePath : "");
assert.equal(existingDownloadToken({ contentType: "image/jpeg", size: jpeg.byteLength, metadata: { firebaseStorageDownloadTokens: "token-1" } }, jpeg.byteLength, "image/jpeg"), "token-1");
assert.equal(existingDownloadToken({ contentType: "image/jpeg", size: String(jpeg.byteLength), metadata: { firebaseStorageDownloadTokens: "token-1,token-2" } }, jpeg.byteLength, "image/jpeg"), "token-1");
assert.equal(existingDownloadToken(null, jpeg.byteLength, "image/jpeg"), null);

async function status(uid: string, bytes: Uint8Array, contentType: string, data: Record<string, unknown> | null, id = projectId) {
  const result = await prepare(uid, bytes, contentType, data, id);
  if (result.ok) throw new Error(`expected denial for ${contentType}`);
  return result.status;
}

assert.equal(await status("", jpeg, "image/jpeg", project("owner", owner)), 401);
assert.equal(await status(viewer, jpeg, "image/jpeg", project("viewer", viewer)), 403);
assert.equal(await status("stranger", jpeg, "image/jpeg", project("owner", owner)), 403);
assert.equal(await status(owner, jpeg, "image/jpeg", null), 404);
assert.equal(await status(owner, jpeg, "image/jpeg", project("owner", owner), "projects/other/images/evil"), 404);
assert.equal(await status(owner, svg, "image/svg+xml", project("owner", owner)), 400);
assert.equal(await status(owner, jpeg, "image/png", project("owner", owner)), 400);
assert.equal((await prepare(owner, gif, "image/gif", project("owner", owner))).ok, true);
assert.equal((await prepare(owner, webp, "image/webp;charset=binary", project("owner", owner))).ok, true);
assert.equal(projectImageWriterRole({ members: { [owner]: "owner" } }, owner), null);

const exact = new Uint8Array(PROJECT_IMAGE_BYTE_LIMIT);
exact.set(jpeg);
assert.equal(await status(owner, exact, "image/jpeg", project("owner", owner)), 413);
assert.equal((await prepare(owner, exact.subarray(0, PROJECT_IMAGE_BYTE_LIMIT - 1), "image/jpeg", project("owner", owner))).ok, true);
assert.equal(await status(owner, new Uint8Array(), "image/jpeg", project("owner", owner)), 413);

const sha = projectImageStoragePath(projectId, jpeg)?.split("/").pop() || "";
const split = assembleProjectImageParts([jpeg.slice(0, 2), jpeg.slice(2)], sha);
assert.equal(split.ok, true);
assert.equal(projectImageClaimedPath(projectId, sha), ownerUpload.ok ? ownerUpload.storagePath : "");
assert.equal(projectImagePartPath(projectId, sha, 0), `project-image-parts/${projectId}/${sha}/0`);
assert.equal(projectImagePartPath(projectId, "../evil", 0), null);
assert.equal(projectImagePartPath(projectId, sha, 99), null);
assert.equal(projectImagePartPlan(0, 1).ok, true);
assert.equal(projectImagePartPlan(0, 4).ok, false);
const mismatch = assembleProjectImageParts([jpeg], "ab".repeat(32));
assert.equal(mismatch.ok, false);
if (!mismatch.ok) assert.equal(mismatch.status, 400);
const oversized = assembleProjectImageParts([exact], "ab".repeat(32));
assert.equal(oversized.ok, false);
if (!oversized.ok) assert.equal(oversized.status, 413);

console.log("imageUpload.verify: pass");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
