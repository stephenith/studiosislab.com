/**
 * Firebase App/Auth stay off the Firestore/Storage module graph.
 * Run: npx --yes tsx src/lib/firebaseSplit.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function read(rel: string) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function assertNoDataSdk(rel: string) {
  const src = read(rel);
  assert.equal(/from ["']firebase\/firestore["']/.test(src), false, `${rel} must not import Firestore`);
  assert.equal(/from ["']firebase\/storage["']/.test(src), false, `${rel} must not import Storage`);
  assert.equal(/from ["']@\/lib\/firebaseData["']/.test(src), false, `${rel} must not import firebaseData`);
}

assertNoDataSdk("src/lib/firebaseApp.ts");
assertNoDataSdk("src/lib/firebaseAuth.ts");
assertNoDataSdk("src/lib/firebase.ts");

const providers = read("src/app/providers.tsx");
assert.ok(providers.includes('from "@/lib/firebaseAuth"'));
assert.equal(providers.includes("@/lib/firebaseData"), false);
assert.equal(providers.includes("@/lib/firebase\""), false);
assert.equal(providers.includes("firebase/firestore"), false);
assert.equal(providers.includes("firebase/storage"), false);

const auth = read("src/lib/firebaseAuth.ts");
assert.ok(auth.includes('from "firebase/auth"'));
assert.ok(auth.includes('from "@/lib/firebaseApp"'));
assert.ok(auth.includes("getAuth"));

const data = read("src/lib/firebaseData.ts");
assert.ok(data.includes('from "firebase/firestore"'));
assert.ok(data.includes('from "firebase/storage"'));
assert.ok(data.includes('from "@/lib/firebaseApp"'));
assert.equal(data.includes("getAuth"), false);

const hub = read("src/app/resume/ResumeHubClient.tsx");
assert.equal(/from ["']firebase\/firestore["']/.test(hub), false, "ResumeHubClient must not statically import Firestore");
assert.equal(hub.includes("@/lib/firebaseData"), false, "ResumeHubClient must not statically import firebaseData");
assert.equal(hub.includes("RecentResumePreview"), false, "ResumeHubClient must not statically import RecentResumePreview");
assert.ok(hub.includes('import("./ResumeHubRecents")'), "ResumeHubClient must load recents through a dynamic import");

const hubRecents = read("src/app/resume/ResumeHubRecents.tsx");
assert.ok(hubRecents.includes('from "firebase/firestore"'), "ResumeHubRecents must own the Firestore imports");
assert.ok(hubRecents.includes("@/lib/firebaseData"), "ResumeHubRecents must import Firestore/Storage from firebaseData");
assert.ok(hubRecents.includes("RecentResumePreview"), "ResumeHubRecents must own RecentResumePreview");

const dataCallers = [
  "src/lib/userUploads.ts",
  "src/lib/resumeDocs.ts",
  "src/app/tools/ToolsHubClient.tsx",
  "src/app/tools/esign/[documentId]/EsignViewerClient.tsx",
  "src/app/resume/ResumeHubRecents.tsx",
  "src/app/resume/recents/ResumeRecentsClient.tsx",
  "src/components/editor/EditorShell.tsx",
  "src/lib/institutionProjects/store.ts",
];
for (const rel of dataCallers) {
  const src = read(rel);
  assert.ok(src.includes("@/lib/firebaseData"), `${rel} must import Firestore/Storage from firebaseData`);
  assert.equal(
    /import\s*\{[^}]*\b(db|storage)\b[^}]*\}\s*from\s*["']@\/lib\/firebase["']/.test(src),
    false,
    `${rel} must not import db/storage from the auth barrel`
  );
}

const invoiceSurfaces = [
  "src/app/tools/invoice/InvoiceEditor.tsx",
  "src/app/tools/invoice/InvoiceChrome.tsx",
  "src/app/tools/invoice/page.tsx",
];
for (const rel of invoiceSurfaces) {
  const src = read(rel);
  assert.equal(src.includes("@/lib/firebase"), false, `${rel} must not import client Firebase`);
  assert.equal(src.includes("firebase/firestore"), false, `${rel} must not import Firestore`);
  assert.equal(src.includes("firebase/storage"), false, `${rel} must not import Storage`);
}

console.log("firebaseSplit.verify: pass");
