/**
 * Institution Projects against the local Firebase emulators.
 * Refuses to run unless Auth, Firestore, and Storage hosts are loopback.
 *
 * Run: npm run projects:emulator
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { generateKeyPairSync } from "node:crypto";
import { initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, collection, query, where } from "firebase/firestore";
import { deleteObject, getDownloadURL, ref as storageRef, uploadBytes } from "firebase/storage";
import { NextRequest } from "next/server";

const PROJECT_ID = "demo-institution-projects";
const A = "student-a";
const B = "student-b";
const C = "student-c";
const D = "student-d";
const PASSWORD = "fictional-emulator-password";

function requireLoopback(name: string) {
  const value = process.env[name] || "";
  if (!/^(127\.0\.0\.1|localhost):\d+$/.test(value)) {
    throw new Error(`Refusing to run. ${name} must be a loopback emulator, got ${value || "unset"}.`);
  }
}

function projectDoc(owner: string, extra: Record<string, unknown> = {}) {
  return {
    title: "Fictional greenhouse report",
    pageSize: "A4",
    marginsMm: { top: 20, right: 20, bottom: 20, left: 20 },
    cover: {
      institution: "Northwind College",
      projectTitle: "Fictional greenhouse report",
      studentName: "Student A",
      studentId: "NC-2048",
      course: "Botany",
      department: "Life Sciences",
      supervisor: "Guide A",
      academicYear: "2026-2027",
      logoSrc: null,
      logoStoragePath: null,
    },
    blocks: [{ id: "block-1", kind: "paragraph", text: "A fictional observation." }],
    ownerUid: owner,
    revision: 1,
    members: { [owner]: "owner" },
    memberUids: [owner],
    memberProfiles: { [owner]: { role: "owner", name: "Student A" } },
    templateId: "college-project",
    templateVersion: 1,
    createdAt: new Date("2026-12-15T07:00:00.000Z"),
    updatedAt: new Date("2026-12-15T07:00:00.000Z"),
    savedBy: owner,
    ...extra,
  };
}

const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);

function requiredString(value: string | undefined, label: string): string {
  if (!value) throw new Error(label);
  return value;
}

async function main() {
  for (const key of ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST", "FIREBASE_STORAGE_EMULATOR_HOST"]) {
    requireLoopback(key);
  }
  process.env.FIREBASE_PROJECT_ID = PROJECT_ID;
  process.env.FIREBASE_CLIENT_EMAIL = "demo@demo-institution-projects.iam.gserviceaccount.com";
  process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET = `${PROJECT_ID}.appspot.com`;
  if (!process.env.FIREBASE_PRIVATE_KEY) {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    process.env.FIREBASE_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  }

  const editor = fs.readFileSync(path.join(process.cwd(), "src/components/institutionProjects/ProjectEditor.tsx"), "utf8");
  assert.match(editor, /Save a copy/);
  assert.match(editor, /Reload their version/);
  assert.match(editor, /setConflict\(\(result\.project as StoredProject \| undefined\) \|\| null\)/);
  const conflictBranch = editor.slice(editor.indexOf('result.status === "conflict"'), editor.indexOf('result.status === "conflict"') + 220);
  assert.match(conflictBranch, /break;/);
  assert.equal(conflictBranch.includes("setReport"), false);
  console.log("PASS editor keeps unsaved text when a save conflicts");

  const testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: fs.readFileSync("firestore.rules", "utf8") },
    storage: { rules: fs.readFileSync("storage.rules", "utf8") },
  });

  const results: Array<{ name: string; ok: boolean; error?: string }> = [];
  async function check(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      results.push({ name, ok: true });
      console.log(`PASS ${name}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      results.push({ name, ok: false, error: message });
      console.error(`FAIL ${name}\n${message}`);
    }
  }

  await check("existing resume, upload, and esign_documents rules", () => existingRules(testEnv));
  await check("owner creates, reopens, renames, and cannot delete directly", () => ownerLifecycle(testEnv));
  await check("stale revision cannot overwrite another save", () => conflictProtection(testEnv));
  await check("clients cannot write invites, directory, or rate limits", () => privateCollections(testEnv));
  await check("project image rules and existing upload path", () => storageRules(testEnv));
  await check("server API authorization on the emulators", () => serverApi(testEnv));

  await testEnv.cleanup();
  const failed = results.filter((item) => !item.ok);
  console.log(`emulator.verify: ${results.length - failed.length} passed, ${failed.length} failed`);
  if (failed.length) process.exit(1);
}

async function existingRules(testEnv: RulesTestEnvironment) {
  await testEnv.clearFirestore();
  const owner = testEnv.authenticatedContext(A);
  const stranger = testEnv.authenticatedContext(D);
  const anon = testEnv.unauthenticatedContext();
  await assertSucceeds(setDoc(doc(owner.firestore(), "users", A, "resume_docs", "resume-1"), { title: "Fictional resume" }));
  await assertFails(setDoc(doc(stranger.firestore(), "users", A, "resume_docs", "resume-1"), { title: "overwrite" }));
  await assertFails(getDoc(doc(anon.firestore(), "users", A, "resume_docs", "resume-1")));
  await assertSucceeds(
    setDoc(doc(owner.firestore(), "users", A, "uploads", "asset-1"), {
      uid: A,
      storagePath: `users/${A}/uploads/asset-1/file.png`,
      downloadURL: "https://example.test/file.png",
      name: "file.png",
      size: 12,
      contentType: "image/png",
      status: "ready",
    })
  );
  await assertFails(
    setDoc(doc(stranger.firestore(), "users", A, "uploads", "asset-2"), {
      uid: A,
      storagePath: `users/${A}/uploads/asset-2/file.png`,
      downloadURL: "https://example.test/file.png",
      name: "file.png",
      size: 12,
      contentType: "image/png",
      status: "ready",
    })
  );
  await assertSucceeds(setDoc(doc(owner.firestore(), "users", A, "uploads", "plain"), { note: "legacy owner write" }));
  await assertSucceeds(setDoc(doc(owner.firestore(), "esign_documents", "doc-1"), { status: "draft", placements: [] }));
  await assertSucceeds(updateDoc(doc(owner.firestore(), "esign_documents", "doc-1"), { status: "waiting_countersign", placements: [{ id: "sig-1" }] }));
  await assertSucceeds(updateDoc(doc(stranger.firestore(), "esign_documents", "doc-1"), { status: "draft" }));
  await assertFails(setDoc(doc(anon.firestore(), "esign_documents", "doc-2"), { status: "draft" }));
  await assertFails(setDoc(doc(owner.firestore(), "esign_mobile_signature_sessions", "session-1"), { ownerUid: A }));
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "esign_mobile_signature_sessions", "session-1"), { ownerUid: A });
  });
  await assertFails(getDoc(doc(owner.firestore(), "esign_mobile_signature_sessions", "session-1")));
  await assertFails(getDoc(doc(stranger.firestore(), "esign_mobile_signature_sessions", "session-1")));
}

async function ownerLifecycle(testEnv: RulesTestEnvironment) {
  await testEnv.clearFirestore();
  const owner = testEnv.authenticatedContext(A);
  const stranger = testEnv.authenticatedContext(D);
  const db = owner.firestore();
  await assertFails(setDoc(doc(stranger.firestore(), "projects", "stolen"), projectDoc(D, { ownerUid: A, memberUids: [A], members: { [A]: "owner" } })));
  await assertSucceeds(setDoc(doc(db, "projects", "project-1"), projectDoc(A)));
  await assertSucceeds(setDoc(doc(db, "users", A, "projectAccess", "project-1"), { projectId: "project-1", role: "owner" }));
  await assertFails(setDoc(doc(stranger.firestore(), "users", D, "projectAccess", "project-1"), { projectId: "project-1", role: "owner" }));
  const opened = await getDoc(doc(db, "projects", "project-1"));
  assert.equal(opened.data()?.title, "Fictional greenhouse report");
  const data = opened.data() || {};
  await assertSucceeds(
    updateDoc(doc(db, "projects", "project-1"), {
      ...data,
      title: "Renamed fictional report",
      revision: 2,
      savedBy: A,
    })
  );
  const renamed = await getDoc(doc(db, "projects", "project-1"));
  assert.equal(renamed.data()?.title, "Renamed fictional report");
  assert.equal(renamed.data()?.revision, 2);
  await assertFails(getDoc(doc(stranger.firestore(), "projects", "project-1")));
  await assertFails(deleteDoc(doc(db, "projects", "project-1")));
  const stillThere = await getDoc(doc(db, "projects", "project-1"));
  assert.equal(stillThere.exists(), true);
}

async function conflictProtection(testEnv: RulesTestEnvironment) {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(
      doc(context.firestore(), "projects", "shared-1"),
      projectDoc(A, {
        members: { [A]: "owner", [B]: "editor" },
        memberUids: [A, B],
        memberProfiles: {
          [A]: { role: "owner", name: "Student A" },
          [B]: { role: "editor", name: "Student B" },
        },
      })
    );
  });
  const owner = testEnv.authenticatedContext(A);
  const editor = testEnv.authenticatedContext(B);
  const base = await getDoc(doc(owner.firestore(), "projects", "shared-1"));
  const baseData = base.data() || {};
  await assertSucceeds(
    updateDoc(doc(owner.firestore(), "projects", "shared-1"), {
      ...baseData,
      title: "Owner revision",
      blocks: [{ id: "block-1", kind: "paragraph", text: "Owner text." }],
      revision: 2,
      savedBy: A,
    })
  );
  const unsaved = "Editor text that must not disappear.";
  await assertFails(
    updateDoc(doc(editor.firestore(), "projects", "shared-1"), {
      ...baseData,
      title: "Editor stale revision",
      blocks: [{ id: "block-1", kind: "paragraph", text: unsaved }],
      revision: 2,
      savedBy: B,
    })
  );
  const current = await getDoc(doc(owner.firestore(), "projects", "shared-1"));
  assert.equal(current.data()?.title, "Owner revision");
  assert.equal(current.data()?.blocks?.[0]?.text, "Owner text.");
  await assertSucceeds(setDoc(doc(editor.firestore(), "projects", "copy-1"), projectDoc(B, {
    title: "Recovered copy",
    blocks: [{ id: "block-1", kind: "paragraph", text: unsaved }],
  })));
  const original = await getDoc(doc(owner.firestore(), "projects", "shared-1"));
  const copy = await getDoc(doc(editor.firestore(), "projects", "copy-1"));
  assert.equal(original.data()?.title, "Owner revision");
  assert.equal(copy.data()?.blocks?.[0]?.text, unsaved);
  assert.equal(copy.data()?.ownerUid, B);
}

async function privateCollections(testEnv: RulesTestEnvironment) {
  await testEnv.clearFirestore();
  const owner = testEnv.authenticatedContext(A);
  const stranger = testEnv.authenticatedContext(D);
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "directory", A), { discoverable: true, displayName: "Student A" });
    await setDoc(doc(context.firestore(), "directory", B), { discoverable: true, displayName: "Student B" });
    await setDoc(doc(context.firestore(), "users", B, "incomingInvites", "invite-1"), { toUid: B, status: "pending" });
    await setDoc(doc(context.firestore(), "rateLimits", "project-search-student-a"), { timestamps: [1] });
  });
  await assertSucceeds(getDoc(doc(owner.firestore(), "directory", A)));
  await assertFails(getDoc(doc(owner.firestore(), "directory", B)));
  await assertFails(setDoc(doc(owner.firestore(), "directory", A), { discoverable: false }));
  await assertFails(getDocs(query(collection(owner.firestore(), "directory"), where("discoverable", "==", true))));
  await assertFails(setDoc(doc(owner.firestore(), "users", B, "incomingInvites", "invite-2"), { toUid: B }));
  await assertFails(getDoc(doc(stranger.firestore(), "users", B, "incomingInvites", "invite-1")));
  await assertSucceeds(getDoc(doc(testEnv.authenticatedContext(B).firestore(), "users", B, "incomingInvites", "invite-1")));
  await assertFails(getDoc(doc(owner.firestore(), "rateLimits", "project-search-student-a")));
  await assertFails(setDoc(doc(owner.firestore(), "rateLimits", "project-search-student-a"), { timestamps: [2] }));
}

function assertSingleProjectLookup() {
  const source = fs.readFileSync(path.join(process.cwd(), "storage.rules"), "utf8");
  const member = source.match(/function projectMember\(projectId\) \{([\s\S]*?)\n    \}/);
  const editor = source.match(/function projectEditor\(projectId\) \{([\s\S]*?)\n    \}/);
  assert.ok(member, "projectMember must read the project document once");
  assert.ok(editor, "projectEditor must read the project document once");
  assert.equal((member?.[1].match(/firestore\.get/g) || []).length, 1);
  assert.equal((editor?.[1].match(/firestore\.get/g) || []).length, 1);
  assert.equal(member?.[1].includes('role == "viewer"'), true);
  assert.equal(editor?.[1].includes('role == "owner"') && editor?.[1].includes('role == "editor"'), true);
  assert.equal(editor?.[1].includes("memberUids"), false);
  assert.equal(source.includes("firestore.exists"), false);
  assert.equal(source.includes("function projectDoc"), false);
  assert.match(source, /image\/\(jpeg\|png\|webp\|gif\)/);
  assert.match(source, /request\.resource\.size < 10 \* 1024 \* 1024/);
  assert.match(source, /match \/users\/\{uid\}\/uploads\/\{assetId\}\/\{fileName=\*\*\}/);
  assert.match(source, /allow create: if isOwner\(uid\) && isImageUpload\(\) && isAllowedSize\(\);/);
}

async function storageRules(testEnv: RulesTestEnvironment) {
  assertSingleProjectLookup();
  await testEnv.clearFirestore();
  await testEnv.clearStorage();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(
      doc(context.firestore(), "projects", "images-1"),
      projectDoc(A, {
        members: { [A]: "owner", [B]: "editor", [C]: "viewer" },
        memberUids: [A, B, C],
        memberProfiles: {
          [A]: { role: "owner", name: "Student A" },
          [B]: { role: "editor", name: "Student B" },
          [C]: { role: "viewer", name: "Student C" },
        },
      })
    );
  });
  const owner = testEnv.authenticatedContext(A);
  const editor = testEnv.authenticatedContext(B);
  const viewer = testEnv.authenticatedContext(C);
  const stranger = testEnv.authenticatedContext(D);
  const logo = storageRef(owner.storage(), "projects/images-1/images/logo.jpg");
  const uploaded = await assertSucceeds(uploadBytes(logo, new Blob([jpeg], { type: "image/jpeg" }), { contentType: "image/jpeg" }));
  assert.equal(uploaded.metadata.size, jpeg.byteLength);
  const readBack = await downloadObject(storageRef(viewer.storage(), "projects/images-1/images/logo.jpg"));
  assert.deepEqual(Array.from(readBack), Array.from(jpeg));
  await assertFails(uploadBytes(storageRef(viewer.storage(), "projects/images-1/images/viewer.jpg"), jpeg, { contentType: "image/jpeg" }));
  await assertFails(uploadBytes(storageRef(stranger.storage(), "projects/images-1/images/stranger.jpg"), jpeg, { contentType: "image/jpeg" }));
  const guest = testEnv.unauthenticatedContext();
  await assertFails(uploadBytes(storageRef(guest.storage(), "projects/images-1/images/guest.jpg"), jpeg, { contentType: "image/jpeg" }));
  await assertFails(getDownloadURL(storageRef(stranger.storage(), "projects/images-1/images/logo.jpg")));
  await assertSucceeds(uploadBytes(storageRef(editor.storage(), "projects/images-1/images/editor.png"), jpeg, { contentType: "image/png" }));
  await assertFails(uploadBytes(storageRef(editor.storage(), "projects/images-1/images/mark.svg"), jpeg, { contentType: "image/svg+xml" }));
  await assertFails(uploadBytes(storageRef(editor.storage(), "projects/images-1/images/huge.jpg"), new Uint8Array(10 * 1024 * 1024), { contentType: "image/jpeg" }));
  await assertFails(uploadBytes(storageRef(owner.storage(), "projects/missing/images/logo.jpg"), jpeg, { contentType: "image/jpeg" }));
  const resumeImage = storageRef(owner.storage(), `users/${A}/uploads/asset/file.png`);
  await assertSucceeds(uploadBytes(resumeImage, jpeg, { contentType: "image/png" }));
  await assertSucceeds(deleteObject(resumeImage));
  await assertFails(uploadBytes(storageRef(stranger.storage(), `users/${A}/uploads/asset/stolen.png`), jpeg, { contentType: "image/png" }));
  await assertFails(uploadBytes(storageRef(owner.storage(), "esign/original/doc-1.pdf"), jpeg, { contentType: "application/pdf" }));
  await assertFails(uploadBytes(storageRef(owner.storage(), `signed_esign/${A}/doc-1/file.pdf`), jpeg, { contentType: "application/pdf" }));
  const ownerDb = owner.firestore();
  const project = await getDoc(doc(ownerDb, "projects", "images-1"));
  const data = project.data() || {};
  await assertSucceeds(
    updateDoc(doc(ownerDb, "projects", "images-1"), {
      ...data,
      cover: { ...(data.cover as object), logoSrc: "https://example.test/logo.jpg", logoStoragePath: "projects/images-1/images/logo.jpg" },
      revision: 2,
      savedBy: A,
    })
  );
  const restored = await getDoc(doc(ownerDb, "projects", "images-1"));
  assert.equal(restored.data()?.cover?.logoStoragePath, "projects/images-1/images/logo.jpg");
}

async function serverApi(testEnv: RulesTestEnvironment) {
  const server = await import("./server");
  const { adminAuth } = await import("@/lib/firebaseAdmin");
  await testEnv.clearFirestore();
  for (const [uid, email, name] of [
    [A, "student.a@example.test", "Student A"],
    [B, "student.b@example.test", "Student B"],
    [C, "student.c@example.test", "Student C"],
    [D, "student.d@example.test", "Student D"],
  ] as const) {
    try {
      await adminAuth.createUser({ uid, email, password: PASSWORD, displayName: name });
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code !== "auth/uid-already-exists" && code !== "auth/email-already-exists") throw error;
    }
  }
  const user = (uid: string, email: string, name: string) => ({ uid, email, name });
  const owner = user(A, "student.a@example.test", "Student A");
  const editor = user(B, "student.b@example.test", "Student B");
  const viewer = user(C, "student.c@example.test", "Student C");
  const stranger = user(D, "student.d@example.test", "Student D");

  const missing = await server.requireUser(new NextRequest("http://127.0.0.1/api/projects/search"));
  assert.equal(server.isUser(missing), false);

  const token = await idToken(editor.email);
  const authed = await server.requireUser(
    new NextRequest("http://127.0.0.1/api/projects/search", { headers: { authorization: `Bearer ${token}` } })
  );
  assert.equal(server.isUser(authed) && authed.uid, B);
  const bad = await server.requireUser(
    new NextRequest("http://127.0.0.1/api/projects/search", { headers: { authorization: "Bearer not-a-token" } })
  );
  assert.equal(server.isUser(bad), false);

  await server.setDiscoverability(editor, true, "Northwind College");
  await server.setDiscoverability(viewer, true, "Northwind College");
  await server.setDiscoverability(owner, true, "Northwind College");
  const hidden = await server.setDiscoverability(stranger, false, "Other College");
  assert.equal(hidden.discoverable, false);

  const ownerDb = testEnv.authenticatedContext(A).firestore();
  await assertSucceeds(setDoc(doc(ownerDb, "projects", "api-1"), projectDoc(A)));
  const editorInvite = await server.createInvite(editor, "api-1", C, "viewer");
  assert.equal("error" in editorInvite, true);

  const toEditor = await server.createInvite(owner, "api-1", B, "editor");
  assert.equal("inviteId" in toEditor, true);
  const inviteId = requiredString("inviteId" in toEditor ? toEditor.inviteId : undefined, "editor invite was not created");
  const toHidden = await server.createInvite(owner, "api-1", D, "viewer");
  assert.equal("status" in toHidden && toHidden.status, 404);

  const { adminDb } = await import("@/lib/firebaseAdmin");
  const recipient = await adminDb.collection("users").doc(B).collection("incomingInvites").doc(inviteId).get();
  const notRecipient = await adminDb.collection("users").doc(C).collection("incomingInvites").doc(inviteId).get();
  const outsider = await adminDb.collection("users").doc(D).collection("incomingInvites").doc(inviteId).get();
  assert.equal(recipient.exists, true);
  assert.equal(notRecipient.exists, false);
  assert.equal(outsider.exists, false);
  const wrongAccept = await server.respondToInvite(viewer, inviteId, "accept");
  assert.equal("status" in wrongAccept && wrongAccept.status, 404);

  const accepted = await server.respondToInvite(editor, inviteId, "accept");
  assert.equal("status" in accepted && accepted.status, "accepted");
  const editorDb = testEnv.authenticatedContext(B).firestore();
  const shared = await getDoc(doc(editorDb, "projects", "api-1"));
  const sharedData = shared.data() || {};
  await assertSucceeds(
    updateDoc(doc(editorDb, "projects", "api-1"), {
      ...sharedData,
      blocks: [{ id: "block-1", kind: "paragraph", text: "Editor revision." }],
      revision: 2,
      savedBy: B,
    })
  );

  const declinedFirst = await server.createInvite(owner, "api-1", C, "viewer");
  const declineId = requiredString("inviteId" in declinedFirst ? declinedFirst.inviteId : undefined, "decline invite was not created");
  const declined = await server.respondToInvite(viewer, declineId, "decline");
  assert.equal("status" in declined && declined.status, "declined");
  await assertFails(getDoc(doc(testEnv.authenticatedContext(C).firestore(), "projects", "api-1")));
  const viewerInvite = await server.createInvite(owner, "api-1", C, "viewer");
  const viewerInviteId = requiredString("inviteId" in viewerInvite ? viewerInvite.inviteId : undefined, "viewer invite was not created");
  const viewerAccepted = await server.respondToInvite(viewer, viewerInviteId, "accept");
  assert.equal("status" in viewerAccepted && viewerAccepted.status, "accepted");
  const viewerDb = testEnv.authenticatedContext(C).firestore();
  const viewed = await getDoc(doc(viewerDb, "projects", "api-1"));
  await assertFails(
    updateDoc(doc(viewerDb, "projects", "api-1"), {
      ...(viewed.data() || {}),
      title: "Viewer tried to edit",
      revision: Number(viewed.data()?.revision || 0) + 1,
      savedBy: C,
    })
  );
  await assertFails(getDoc(doc(testEnv.authenticatedContext(D).firestore(), "projects", "api-1")));

  const editorDelete = await server.deleteOwnedProject(editor, "api-1");
  assert.equal("status" in editorDelete && editorDelete.status, 403);
  const viewerShare = await server.changeMember(viewer, "api-1", B, "viewer");
  assert.equal("status" in viewerShare && viewerShare.status, 403);
  const demote = await server.changeMember(owner, "api-1", B, "viewer");
  assert.equal("role" in demote && demote.role, "viewer");
  const afterDemote = await getDoc(doc(ownerDb, "projects", "api-1"));
  await assertFails(
    updateDoc(doc(testEnv.authenticatedContext(B).firestore(), "projects", "api-1"), {
      ...(afterDemote.data() || {}),
      title: "Demoted editor edit",
      revision: Number(afterDemote.data()?.revision || 0) + 1,
      savedBy: B,
    })
  );
  const restore = await server.changeMember(owner, "api-1", B, "editor");
  assert.equal("role" in restore && restore.role, "editor");
  const removed = await server.changeMember(owner, "api-1", B, null);
  assert.equal("removed" in removed && removed.removed, true);
  await assertFails(getDoc(doc(testEnv.authenticatedContext(B).firestore(), "projects", "api-1")));
  const latest = await getDoc(doc(ownerDb, "projects", "api-1"));
  await updateDoc(doc(ownerDb, "projects", "api-1"), {
    ...(latest.data() || {}),
    title: "After revocation",
    revision: Number(latest.data()?.revision || 0) + 1,
    savedBy: A,
  });
  await assertFails(getDoc(doc(testEnv.authenticatedContext(B).firestore(), "projects", "api-1")));

  const found = await server.searchDirectory(owner, "student.b@example.test");
  const emailHits = "results" in found ? found.results : undefined;
  if (!emailHits || emailHits.length !== 1) throw new Error("email search missed Student B");
  assert.equal(emailHits[0]?.emailMasked.includes("student.b@"), false);
  assert.match(emailHits[0]?.emailMasked || "", /@example\.test$/);
  const hiddenSearch = await server.searchDirectory(owner, "student.d@example.test");
  const hiddenHits = "results" in hiddenSearch ? hiddenSearch.results : undefined;
  if (!hiddenHits) throw new Error("hidden email search did not return a list");
  assert.equal(hiddenHits.length, 0);
  const named = await server.searchDirectory(owner, "student");
  const nameHits = "results" in named ? named.results : undefined;
  if (!nameHits) throw new Error("name search did not return a list");
  assert.equal(nameHits.some((row) => row.uid === D), false);
  assert.equal(nameHits.some((row) => row.uid === B), true);

  let blocked = false;
  for (let attempt = 0; attempt < 25 && !blocked; attempt += 1) {
    const result = await server.searchDirectory(owner, "ab");
    blocked = "status" in result && result.status === 429;
  }
  assert.equal(blocked, true);

  const deleted = await server.deleteOwnedProject(owner, "api-1");
  assert.equal("deleted" in deleted && deleted.deleted, true);
  await assertFails(getDoc(doc(viewerDb, "projects", "api-1")));
}

async function downloadObject(objectRef: ReturnType<typeof storageRef>) {
  const url = await getDownloadURL(objectRef);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Image download failed with ${response.status}.`);
  return new Uint8Array(await response.arrayBuffer());
}

async function idToken(email: string) {
  const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const response = await fetch(`http://${host}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true }),
  });
  const body = (await response.json()) as { idToken?: string; error?: { message?: string } };
  if (!body.idToken) throw new Error(body.error?.message || "Auth emulator did not return an ID token.");
  return body.idToken;
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
