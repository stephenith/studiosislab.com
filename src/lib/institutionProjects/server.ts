import { NextRequest, NextResponse } from "next/server";
import admin from "firebase-admin";
import { adminAuth, adminDb, adminStorage } from "@/lib/firebaseAdmin";
import { consumeSearchRate, inviteRoleAllowed, maskEmail, normalizeSearchQuery, roleAllows } from "./permissions";
import type { ProjectRole } from "./types";

const FieldValue = admin.firestore.FieldValue;

export type AuthedUser = { uid: string; email: string; name: string };

export async function requireUser(req: NextRequest): Promise<AuthedUser | NextResponse> {
  const header = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  if (!token) return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: String(decoded.email || "").toLowerCase(),
      name: String(decoded.name || decoded.email || "Student"),
    };
  } catch {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }
}

export function isUser(value: AuthedUser | NextResponse): value is AuthedUser {
  return !(value instanceof NextResponse);
}

async function projectRole(projectId: string, uid: string): Promise<{ role: ProjectRole | null; data: FirebaseFirestore.DocumentData | null }> {
  const snap = await adminDb.collection("projects").doc(projectId).get();
  if (!snap.exists) return { role: null, data: null };
  const data = snap.data() || {};
  const role = data.members?.[uid];
  return { role: role === "owner" || role === "editor" || role === "viewer" ? role : null, data };
}

export async function setDiscoverability(user: AuthedUser, discoverable: boolean, institutionLabel: string) {
  const label = institutionLabel.trim().slice(0, 80);
  await adminDb.collection("directory").doc(user.uid).set(
    {
      uid: user.uid,
      displayName: user.name.slice(0, 80),
      nameLower: user.name.trim().toLowerCase().slice(0, 80),
      emailLower: user.email,
      discoverable,
      institutionLabel: label,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
  return { discoverable, institutionLabel: label };
}

export async function searchDirectory(user: AuthedUser, rawQuery: string) {
  const rateRef = adminDb.collection("rateLimits").doc(`project-search-${user.uid}`);
  const allowed = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(rateRef);
    const prior = Array.isArray(snap.data()?.timestamps) ? (snap.data()?.timestamps as number[]) : [];
    const decision = consumeSearchRate(prior, Date.now());
    if (!decision.ok) return false;
    tx.set(rateRef, { timestamps: decision.timestamps }, { merge: true });
    return true;
  });
  if (!allowed) return { error: "Too many searches. Wait a minute and try again.", status: 429 as const };

  const query = normalizeSearchQuery(rawQuery);
  if (query.kind === "short") return { results: [] as const };
  if (query.kind === "email") {
    try {
      const found = await adminAuth.getUserByEmail(query.value);
      const directory = await adminDb.collection("directory").doc(found.uid).get();
      const row = directory.data();
      if (!directory.exists || !row?.discoverable || found.uid === user.uid) return { results: [] };
      return {
        results: [
          {
            uid: found.uid,
            displayName: String(row.displayName || "Student"),
            emailMasked: maskEmail(String(row.emailLower || "")),
          },
        ],
      };
    } catch {
      return { results: [] };
    }
  }
  try {
    const snap = await adminDb
      .collection("directory")
      .where("discoverable", "==", true)
      .where("nameLower", ">=", query.value)
      .where("nameLower", "<=", `${query.value}\uf8ff`)
      .limit(8)
      .get();
    return {
      results: snap.docs
        .filter((row) => row.id !== user.uid)
        .slice(0, 8)
        .map((row) => ({
          uid: row.id,
          displayName: String(row.data().displayName || "Student"),
          emailMasked: maskEmail(String(row.data().emailLower || "")),
        })),
    };
  } catch {
    return { error: "Name search is not available until the Firestore index is deployed. Search by the full email address.", status: 503 as const };
  }
}

export async function createInvite(user: AuthedUser, projectId: string, toUid: string, role: string) {
  if (!inviteRoleAllowed(role)) return { error: "Choose Editor or Viewer.", status: 400 as const };
  if (!toUid || toUid === user.uid) return { error: "Choose another student.", status: 400 as const };
  const project = await projectRole(projectId, user.uid);
  if (!roleAllows(project.role, "share") || !project.data) return { error: "Only the owner can share this project.", status: 403 as const };
  const directory = await adminDb.collection("directory").doc(toUid).get();
  if (!directory.exists || !directory.data()?.discoverable) return { error: "That person is not available to invite.", status: 404 as const };
  const members = project.data.members || {};
  if (members[toUid]) return { error: "That person already has access.", status: 409 as const };
  const inviteId = adminDb.collection("projectInvites").doc().id;
  const payload = {
    inviteId,
    projectId,
    projectTitle: String(project.data.title || "Project"),
    fromUid: user.uid,
    fromName: user.name,
    toUid,
    toName: String(directory.data()?.displayName || "Student"),
    role,
    status: "pending",
    createdAt: FieldValue.serverTimestamp(),
  };
  const batch = adminDb.batch();
  batch.set(adminDb.collection("users").doc(toUid).collection("incomingInvites").doc(inviteId), payload);
  batch.set(adminDb.collection("users").doc(user.uid).collection("outgoingInvites").doc(inviteId), payload);
  await batch.commit();
  return { inviteId };
}

export async function respondToInvite(user: AuthedUser, inviteId: string, action: "accept" | "decline") {
  const inviteRef = adminDb.collection("users").doc(user.uid).collection("incomingInvites").doc(inviteId);
  const inviteSnap = await inviteRef.get();
  if (!inviteSnap.exists) return { error: "Invitation not found.", status: 404 as const };
  const invite = inviteSnap.data() || {};
  if (invite.toUid !== user.uid || invite.status !== "pending") return { error: "Invitation is no longer pending.", status: 409 as const };
  const projectRef = adminDb.collection("projects").doc(String(invite.projectId));
  if (action === "decline") {
    const batch = adminDb.batch();
    batch.update(inviteRef, { status: "declined", actedAt: FieldValue.serverTimestamp() });
    batch.set(
      adminDb.collection("users").doc(String(invite.fromUid)).collection("outgoingInvites").doc(inviteId),
      { status: "declined", actedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
    await batch.commit();
    return { status: "declined" };
  }
  try {
  await adminDb.runTransaction(async (tx) => {
    const projectSnap = await tx.get(projectRef);
    if (!projectSnap.exists) throw new Error("missing-project");
    const data = projectSnap.data() || {};
    const members = { ...(data.members || {}), [user.uid]: invite.role };
    const memberUids = Array.from(new Set([...(data.memberUids || []), user.uid]));
    const memberProfiles = {
      ...(data.memberProfiles || {}),
      [user.uid]: { role: invite.role, name: user.name },
    };
    tx.update(projectRef, { members, memberUids, memberProfiles, updatedAt: FieldValue.serverTimestamp() });
    tx.set(adminDb.collection("users").doc(user.uid).collection("projectAccess").doc(String(invite.projectId)), {
      projectId: invite.projectId,
      role: invite.role,
      createdAt: FieldValue.serverTimestamp(),
    });
    tx.update(inviteRef, { status: "accepted", actedAt: FieldValue.serverTimestamp() });
    tx.set(
      adminDb.collection("users").doc(String(invite.fromUid)).collection("outgoingInvites").doc(inviteId),
      { status: "accepted", actedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
  });
  return { status: "accepted", projectId: invite.projectId };
  } catch (error) {
    if (error instanceof Error && error.message === "missing-project") {
      return { error: "That project is no longer available.", status: 404 as const };
    }
    throw error;
  }
}

export async function cancelInvite(user: AuthedUser, inviteId: string) {
  const inviteRef = adminDb.collection("users").doc(user.uid).collection("outgoingInvites").doc(inviteId);
  const inviteSnap = await inviteRef.get();
  if (!inviteSnap.exists) return { error: "Invitation not found.", status: 404 as const };
  const invite = inviteSnap.data() || {};
  if (invite.fromUid !== user.uid || invite.status !== "pending") return { error: "Invitation is no longer pending.", status: 409 as const };
  const batch = adminDb.batch();
  batch.update(inviteRef, { status: "declined", actedAt: FieldValue.serverTimestamp() });
  batch.set(
    adminDb.collection("users").doc(String(invite.toUid)).collection("incomingInvites").doc(inviteId),
    { status: "declined", actedAt: FieldValue.serverTimestamp() },
    { merge: true }
  );
  await batch.commit();
  return { status: "declined" };
}

export async function changeMember(user: AuthedUser, projectId: string, targetUid: string, role: string | null) {
  const project = await projectRole(projectId, user.uid);
  if (!roleAllows(project.role, "share") || !project.data) return { error: "Only the owner can change access.", status: 403 as const };
  if (targetUid === project.data.ownerUid) return { error: "The owner role stays with the person who created the project.", status: 400 as const };
  const members = { ...(project.data.members || {}) };
  const profiles = { ...(project.data.memberProfiles || {}) };
  let memberUids = Array.isArray(project.data.memberUids) ? [...project.data.memberUids] : [];
  if (!members[targetUid]) return { error: "That person does not have access.", status: 404 as const };
  if (role === null) {
    delete members[targetUid];
    delete profiles[targetUid];
    memberUids = memberUids.filter((uid) => uid !== targetUid);
    const batch = adminDb.batch();
    batch.update(adminDb.collection("projects").doc(projectId), {
      members,
      memberUids,
      memberProfiles: profiles,
      updatedAt: FieldValue.serverTimestamp(),
    });
    batch.delete(adminDb.collection("users").doc(targetUid).collection("projectAccess").doc(projectId));
    await batch.commit();
    return { removed: true };
  }
  if (!inviteRoleAllowed(role)) return { error: "Choose Editor or Viewer.", status: 400 as const };
  members[targetUid] = role;
  profiles[targetUid] = { ...(profiles[targetUid] || {}), role, name: profiles[targetUid]?.name || "Student" };
  await adminDb.collection("projects").doc(projectId).update({
    members,
    memberProfiles: profiles,
    updatedAt: FieldValue.serverTimestamp(),
  });
  await adminDb.collection("users").doc(targetUid).collection("projectAccess").doc(projectId).set({ role }, { merge: true });
  return { role };
}

export async function deleteOwnedProject(user: AuthedUser, projectId: string) {
  const project = await projectRole(projectId, user.uid);
  if (!roleAllows(project.role, "delete") || !project.data) return { error: "Only the owner can delete this project.", status: 403 as const };
  const memberUids: string[] = Array.isArray(project.data.memberUids) ? project.data.memberUids : [];
  const batch = adminDb.batch();
  batch.delete(adminDb.collection("projects").doc(projectId));
  for (const uid of memberUids) {
    batch.delete(adminDb.collection("users").doc(uid).collection("projectAccess").doc(projectId));
  }
  await batch.commit();
  try {
    const [files] = await adminStorage.getFiles({ prefix: `projects/${projectId}/images/` });
    await Promise.all(files.map((file) => file.delete().catch(() => undefined)));
  } catch {
    /* Storage cleanup can be retried; the project document is already gone. */
  }
  return { deleted: true };
}
