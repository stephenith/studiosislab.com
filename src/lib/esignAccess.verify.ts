/**
 * E-sign API authorization decisions.
 * No Firebase, mail, or network.
 *
 * Run: npx --yes tsx src/lib/esignAccess.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  bearerTokenFromHeader,
  decideEsignReadAccess,
  decideInviteCompletion,
  decideSendEmailAccess,
  inviteSecretFromSearchParams,
  parseEsignDocumentId,
  testEmailIsPubliclyCallable,
  type EsignInviteAccess,
} from "./esignAccess";

const root = process.cwd();
const now = new Date("2026-06-01T00:00:00.000Z");
const later = new Date("2026-06-20T00:00:00.000Z");
const ownerUid = "owner-1";
const recipientUid = "recipient-1";
const outsiderUid = "outsider-1";
const documentId = "doc-a";
const invite: EsignInviteAccess = {
  token: "invite-a",
  status: "viewed",
  recipientUid,
  expiresAt: new Date("2026-06-15T00:00:00.000Z"),
};

function read(rel: string) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

assert.equal(bearerTokenFromHeader(null), null);
assert.equal(bearerTokenFromHeader("Basic abc"), null);
assert.equal(bearerTokenFromHeader("Bearer "), null);
assert.equal(bearerTokenFromHeader("Bearer id-1"), "id-1");

const missingCredentials = decideEsignReadAccess({
  callerUid: null,
  ownerUid,
  inviteSecret: null,
  invites: [invite],
  now,
});
assert.deepEqual(missingCredentials, {
  ok: false,
  status: 401,
  error: "Missing Authorization header",
});

const documentIdAlone = decideEsignReadAccess({
  callerUid: null,
  ownerUid,
  inviteSecret: documentId,
  invites: [invite],
  now,
});
assert.equal(documentIdAlone.ok, false);
assert.equal(documentIdAlone.status, 401);

const wrongOwner = decideEsignReadAccess({
  callerUid: outsiderUid,
  ownerUid,
  inviteSecret: null,
  invites: [invite],
  now,
});
assert.equal(wrongOwner.ok, false);
assert.equal(wrongOwner.status, 403);

const wrongInvite = decideEsignReadAccess({
  callerUid: recipientUid,
  ownerUid,
  inviteSecret: "invite-b",
  invites: [invite],
  now,
});
assert.equal(wrongInvite.ok, false);
assert.equal(wrongInvite.status, 403);

const otherAgreement = decideEsignReadAccess({
  callerUid: recipientUid,
  ownerUid,
  inviteSecret: "invite-a",
  invites: [],
  now,
});
assert.equal(otherAgreement.ok, false);
assert.equal(otherAgreement.status, 403);

const expiredRead = decideEsignReadAccess({
  callerUid: recipientUid,
  ownerUid,
  inviteSecret: "invite-a",
  invites: [invite],
  now: later,
});
assert.equal(expiredRead.ok, false);
assert.equal(expiredRead.status, 410);

const validOwner = decideEsignReadAccess({
  callerUid: ownerUid,
  ownerUid,
  inviteSecret: null,
  invites: [],
  now,
});
assert.deepEqual(validOwner, { ok: true, role: "owner" });

const validRecipient = decideEsignReadAccess({
  callerUid: recipientUid,
  ownerUid,
  inviteSecret: "invite-a",
  invites: [invite],
  now,
});
assert.deepEqual(validRecipient, { ok: true, role: "recipient" });

const completedAfterExpiry = decideEsignReadAccess({
  callerUid: recipientUid,
  ownerUid,
  inviteSecret: "invite-a",
  invites: [{ ...invite, status: "completed" }],
  now: later,
});
assert.deepEqual(completedAfterExpiry, { ok: true, role: "recipient" });

const boundToSomeoneElse = decideEsignReadAccess({
  callerUid: outsiderUid,
  ownerUid,
  inviteSecret: "invite-a",
  invites: [invite],
  now,
});
assert.equal(boundToSomeoneElse.ok, false);
assert.equal(boundToSomeoneElse.status, 403);

const missingCompletion = decideInviteCompletion({
  callerUid: null,
  presentedToken: "invite-a",
  invite,
  now,
});
assert.equal(missingCompletion.ok, false);
if (!missingCompletion.ok) assert.equal(missingCompletion.status, 401);

const wrongCompletion = decideInviteCompletion({
  callerUid: recipientUid,
  presentedToken: "invite-b",
  invite,
  now,
});
assert.equal(wrongCompletion.ok, false);
assert.equal(wrongCompletion.status, 403);

const outsiderCompletion = decideInviteCompletion({
  callerUid: outsiderUid,
  presentedToken: "invite-a",
  invite,
  now,
});
assert.equal(outsiderCompletion.ok, false);
assert.equal(outsiderCompletion.status, 403);

const expiredCompletion = decideInviteCompletion({
  callerUid: recipientUid,
  presentedToken: "invite-a",
  invite,
  now: later,
});
assert.equal(expiredCompletion.ok, false);
assert.equal(expiredCompletion.status, 410);

const firstCompletion = decideInviteCompletion({
  callerUid: recipientUid,
  presentedToken: "invite-a",
  invite,
  now,
});
assert.deepEqual(firstCompletion, { ok: true, alreadyCompleted: false });
const firstAgain = decideInviteCompletion({
  callerUid: recipientUid,
  presentedToken: "invite-a",
  invite,
  now,
});
assert.deepEqual(firstAgain, { ok: true, alreadyCompleted: false });

const completedInvite: EsignInviteAccess = { ...invite, status: "completed" };
const repeated = decideInviteCompletion({
  callerUid: recipientUid,
  presentedToken: "invite-a",
  invite: completedInvite,
  now: later,
});
const repeatedAgain = decideInviteCompletion({
  callerUid: recipientUid,
  presentedToken: "invite-a",
  invite: completedInvite,
  now: later,
});
assert.deepEqual(repeated, { ok: true, alreadyCompleted: true });
assert.deepEqual(repeatedAgain, { ok: true, alreadyCompleted: true });

const missingEmail = decideSendEmailAccess({ callerUid: null, documentId, ownerUid });
const linklessEmail = decideSendEmailAccess({
  callerUid: ownerUid,
  documentId: null,
  ownerUid,
});
const outsiderEmail = decideSendEmailAccess({
  callerUid: outsiderUid,
  documentId,
  ownerUid,
});
assert.equal(missingEmail.ok, false);
assert.equal(linklessEmail.ok, false);
assert.equal(outsiderEmail.ok, false);
if (!missingEmail.ok) assert.equal(missingEmail.status, 401);
if (!linklessEmail.ok) assert.equal(linklessEmail.status, 400);
if (!outsiderEmail.ok) assert.equal(outsiderEmail.status, 403);
assert.deepEqual(
  decideSendEmailAccess({ callerUid: ownerUid, documentId, ownerUid }),
  { ok: true }
);
assert.equal(
  parseEsignDocumentId("https://studiosis.in/tools/esign/doc-a?token=invite-a"),
  "doc-a"
);
assert.equal(
  parseEsignDocumentId("https://studiosis.in/api/esign/download?documentId=doc-a"),
  "doc-a"
);
assert.equal(parseEsignDocumentId("https://example.com/not-an-agreement"), null);
assert.equal(parseEsignDocumentId("javascript:alert(1)"), null);

assert.equal(testEmailIsPubliclyCallable({ NODE_ENV: "production" }), false);
assert.equal(testEmailIsPubliclyCallable({ VERCEL_ENV: "production" }), false);
assert.equal(
  testEmailIsPubliclyCallable({ NODE_ENV: "development", VERCEL_ENV: "preview" }),
  true
);
assert.equal(testEmailIsPubliclyCallable({ NODE_ENV: "test" }), true);

assert.equal(
  inviteSecretFromSearchParams({
    get(name: string) {
      return name === "invite" ? "invite-a" : null;
    },
  }),
  "invite-a"
);

const downloadRoute = read("src/app/api/esign/download/route.ts");
const exportRoute = read("src/app/api/esign/export/route.ts");
const completeRoute = read("src/app/api/esign/invite/complete/route.ts");
const uploadRoute = read("src/app/api/esign/upload/route.ts");
const testEmailRoute = read("src/app/api/test-email/route.ts");
const sendEmailRoute = read("src/app/api/esign/send-email/route.ts");

assert.match(downloadRoute, /decideEsignReadAccess/);
assert.doesNotMatch(downloadRoute, /searchParams\.get\("documentId"\)[\s\S]{0,180}adminStorage/);
assert.match(exportRoute, /decideEsignReadAccess/);
assert.match(exportRoute, /readEsignOriginalFile/);
assert.doesNotMatch(exportRoute, /\/api\/esign\/download/);
assert.match(completeRoute, /decideInviteCompletion/);
assert.match(completeRoute, /readEsignOriginalFile/);
assert.doesNotMatch(completeRoute, /\/api\/esign\/export/);
const earlyReplay = completeRoute.indexOf("if (completion.alreadyCompleted)");
const claimCall = completeRoute.indexOf("await claimRecipientCompletion(");
const originalRead = completeRoute.indexOf("readEsignOriginalFile(");
assert.ok(earlyReplay !== -1 && claimCall !== -1 && originalRead !== -1);
assert.ok(earlyReplay < claimCall && claimCall < originalRead);
assert.match(completeRoute, /\/tools\/esign\//);
assert.doesNotMatch(completeRoute, /\/api\/esign\/download\?documentId/);
assert.match(uploadRoute, /status: 410/);
assert.doesNotMatch(uploadRoute, /firebaseAdmin|adminStorage|formData/);
assert.match(testEmailRoute, /testEmailIsPubliclyCallable/);
assert.ok(
  testEmailRoute.indexOf("status: 404") !== -1 &&
    testEmailRoute.indexOf("status: 404") < testEmailRoute.indexOf("await sendEmail(")
);
assert.match(sendEmailRoute, /decideSendEmailAccess/);
assert.doesNotMatch(sendEmailRoute, /new Resend\(/);
assert.match(
  read("firestore.rules"),
  /match \/esign_documents\/\{docId\} \{\s*allow read, write: if request\.auth != null;/
);
assert.match(read("storage.rules"), /users\/\{uid\}\/uploads/);

const viewer = read("src/app/tools/esign/[documentId]/EsignViewerClient.tsx");
const exportFetch = viewer.indexOf('fetch("/api/esign/export"');
const downloadLabel = viewer.indexOf("Download signed document", exportFetch);
assert.ok(exportFetch !== -1 && downloadLabel !== -1);
assert.equal(viewer.slice(exportFetch, downloadLabel).includes("token"), false);

console.log("esignAccess.verify: pass");
