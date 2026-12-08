/**
 * Guest Resume access stays local. Cloud resume documents and uploads stay owner-only.
 * Run: npx --yes tsx src/lib/editor/guestResume.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mobileGuestDraftKey } from "./mobileGuestDraft";

const root = process.cwd();

function read(rel: string) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

assert.equal(mobileGuestDraftKey({ uid: null, blank: true, templateId: null }), "anonymous:blank");
assert.equal(mobileGuestDraftKey({ uid: "", blank: false, templateId: "t010" }), "anonymous:tpl:t010");
assert.equal(mobileGuestDraftKey({ uid: "user-1", blank: false, templateId: "t010" }), "user-1:tpl:t010");

const gate = read("src/components/editor/EditorAuthGate.tsx");
assert.doesNotMatch(gate, /getLoginRedirectUrl|signInAnonymously|Redirecting/);
assert.match(gate, /authReady/);

const hub = read("src/app/resume/ResumeHubClient.tsx");
assert.doesNotMatch(hub, /getLoginPathWithNext/);
assert.match(hub, /if \(target\.docId && !user\) return/);

const desktop = read("src/components/editor/useFabricEditor.ts");
assert.match(desktop, /noteGuestResumeEdit\(\)/);
assert.match(desktop, /resolvedUser\?\.uid \|\| "anonymous"/);
assert.match(desktop, /Sign in to open this saved resume\./);
assert.match(desktop, /reason: "no-user"/);

const mobile = read("src/components/editor/mobile/useMobileFabricEditor.ts");
assert.match(mobile, /mobileGuestDraftKey\(\{ uid: null/);
assert.match(mobile, /saveAutosaveDraft/);
assert.match(mobile, /readAutosaveDraft/);
assert.match(mobile, /deleteAutosaveDraft/);
assert.match(mobile, /uid: user\?\.uid \|\| "anonymous"/);
assert.doesNotMatch(mobile, /Sign in again before uploading a photo/);

const prompt = read("src/components/editor/GuestResumeSignInPrompt.tsx");
assert.match(prompt, /slb:guest-resume-signin-dismissed/);
assert.match(prompt, /signInWithGoogle/);
assert.doesNotMatch(prompt, /signInAnonymously/);

const rules = read("firestore.rules");
assert.match(rules, /request\.auth != null && request\.auth\.uid == userId/);
assert.match(rules, /allow read, write: if request\.auth != null && request\.auth\.uid == userId/);

const storage = read("storage.rules");
assert.match(storage, /allow read: if isOwner\(uid\)/);
assert.match(storage, /allow create: if isOwner\(uid\)/);

const load = read("src/lib/editor/mobileResumeLoad.ts");
assert.match(load, /type: "denied"/);

const games = ["src/app/games/page.tsx", "src/app/games/snake/page.tsx", "src/app/games/breakout/page.tsx", "src/app/games/memory-match/page.tsx", "src/app/games/tic-tac-toe/page.tsx"];
for (const file of games) {
  const source = read(file);
  assert.doesNotMatch(source, /useAuth|getLoginRedirectUrl/);
}
const invoice = read("src/app/tools/invoice/page.tsx") + read("src/app/tools/invoice/InvoiceEditor.tsx");
assert.match(invoice, /No account/);
assert.doesNotMatch(invoice, /useAuth|getLoginRedirectUrl/);

const esignHub = read("src/app/tools/ToolsHubClient.tsx");
assert.match(esignHub, /if \(!authReady \|\| !user\)/);
assert.match(esignHub, /getLoginRedirectUrl\(\)/);
const esignViewer = read("src/app/tools/esign/[documentId]/EsignViewerClient.tsx");
assert.match(esignViewer, /router\.replace\(next \? `\/login\?next=/);

const publisher = read("src/app/dashboard/login/page.tsx");
assert.match(publisher, /invite-only/i);
assert.doesNotMatch(publisher, /type="password"|signInWithPopup|useAuth/);

console.log("guestResume.verify: pass");
