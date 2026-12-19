/**
 * Institution Projects permissions and rule posture.
 * No Firebase, network, or emulator.
 *
 * Run: npx --yes tsx src/lib/institutionProjects/permissions.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { consumeSearchRate, describeProjectSaveError, inviteRoleAllowed, maskEmail, normalizeSearchQuery, projectImageWithinLimit, PROJECT_IMAGE_BYTE_LIMIT, roleAllows, saveDecision } from "./permissions";
import { createReportFromTemplate, INSTITUTION_LISTINGS, INSTITUTION_TEMPLATES, templatesForListing } from "./templates";

const root = process.cwd();
function read(rel: string) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

for (const action of ["view", "edit", "export", "share", "delete"] as const) {
  assert.equal(roleAllows("owner", action), true);
}
assert.equal(roleAllows("editor", "edit"), true);
assert.equal(roleAllows("editor", "export"), true);
assert.equal(roleAllows("editor", "share"), false);
assert.equal(roleAllows("editor", "delete"), false);
assert.equal(roleAllows("viewer", "view"), true);
assert.equal(roleAllows("viewer", "export"), true);
assert.equal(roleAllows("viewer", "edit"), false);
assert.equal(roleAllows(null, "view"), false);

assert.equal(saveDecision("editor", 4, 4), "write");
assert.equal(saveDecision("editor", 5, 4), "conflict");
assert.equal(saveDecision("viewer", 4, 4), "forbidden");
assert.equal(saveDecision("owner", 1, 1), "write");
assert.equal(projectImageWithinLimit(1), true);
assert.equal(projectImageWithinLimit(PROJECT_IMAGE_BYTE_LIMIT), false);
assert.equal(projectImageWithinLimit(PROJECT_IMAGE_BYTE_LIMIT - 1), true);
const storageDenial = { code: "storage/unauthorized", message: "User does not have permission to access 'projects/project-1/images/file'." };
assert.equal(describeProjectSaveError(storageDenial), "Could not upload the image (storage/unauthorized).");
assert.equal(describeProjectSaveError(storageDenial).includes("projects/"), false);
assert.equal(describeProjectSaveError({ code: "permission-denied", message: "Missing or insufficient permissions." }), "Could not save this project (permission-denied).");
assert.equal(describeProjectSaveError(new Error("image-too-large")), "Use an image under 10 MB.");
assert.equal(describeProjectSaveError(new Error("image-not-uploaded")), "Could not upload the image.");
assert.equal(describeProjectSaveError(new Error("Could not save this project.")), "Could not save this project.");

assert.equal(maskEmail("amina.rao@northwind.edu"), "a***@northwind.edu");
assert.equal(normalizeSearchQuery("am").kind, "short");
assert.equal(normalizeSearchQuery("amina").kind, "name");
assert.equal(normalizeSearchQuery("Amina.Rao@Northwind.edu").kind, "email");
assert.equal(inviteRoleAllowed("owner"), false);
assert.equal(inviteRoleAllowed("editor"), true);

const start = [0, 1, 2];
let stamps = start;
for (let count = 0; count < 17; count += 1) {
  const next = consumeSearchRate(stamps, 10_000);
  assert.equal(next.ok, true);
  stamps = next.timestamps;
}
assert.equal(consumeSearchRate(stamps, 10_000).ok, false);
assert.equal(consumeSearchRate(stamps, 80_000).ok, true);

assert.equal(INSTITUTION_TEMPLATES.length, 6);
const first = createReportFromTemplate("college-project");
const second = createReportFromTemplate("college-project");
assert.notEqual(first.blocks[0]?.id, second.blocks[0]?.id);
first.blocks[0]!.text = "changed";
assert.notEqual(second.blocks[0]?.text, "changed");
assert.equal(createReportFromTemplate("missing").title.length > 0, true);
assert.equal(INSTITUTION_LISTINGS[0]?.sample, true);
assert.equal(INSTITUTION_LISTINGS[0]?.name, "Sample institution");
assert.equal(templatesForListing("sample-institution").some((template) => template.id === "college-project"), true);
assert.equal(templatesForListing("missing")[0]?.id, "college-project");

const dashboard = read("src/components/institutionProjects/ProjectsDashboard.tsx");
assert.equal(dashboard.includes("Let classmates find you"), false);
assert.match(dashboard, /No recent projects yet\. Create your first project\./);
assert.match(dashboard, /No projects have been shared with you yet\./);
assert.match(dashboard, /Institution Project Templates/);
assert.equal(dashboard.includes("Sample institution"), false);
assert.equal(dashboard.includes("School or college"), false);
assert.equal(dashboard.includes("mailto:business@studiosis.in"), false);
assert.match(dashboard, /INSTITUTION_TEMPLATES/);
assert.match(dashboard, /\/projects\/new\?template=\$\{template\.id\}/);
assert.match(dashboard, /Start \{template\.title\}/);
assert.deepEqual(
  INSTITUTION_TEMPLATES.map((template) => [template.id, template.title]),
  [
    ["college-project", "College Project Report"],
    ["academic-assignment", "Academic Assignment"],
    ["laboratory-record", "Laboratory Record"],
    ["research-report", "Research Report"],
    ["internship-report", "Internship Report"],
    ["blank", "Blank Project"],
  ]
);
for (const template of INSTITUTION_TEMPLATES) {
  assert.equal(`/projects/new?template=${template.id}`.startsWith("/projects/new?template="), true);
}
const share = read("src/components/institutionProjects/ShareDialog.tsx");
assert.match(share, /Let classmates find you/);
assert.match(share, /discoverable/);

const rules = read("firestore.rules");
assert.match(rules, /match \/projects\/\{projectId\}/);
assert.match(rules, /request\.resource\.data\.revision == resource\.data\.revision \+ 1/);
assert.match(rules, /request\.resource\.data\.members == resource\.data\.members/);
assert.match(rules, /allow delete: if false;/);
assert.match(rules, /match \/users\/\{userId\}\/incomingInvites\/\{inviteId\}/);
assert.match(rules, /match \/directory\/\{uid\}/);
assert.match(rules, /match \/rateLimits\/\{id\}/);
assert.match(rules, /allow read, write: if false;/);
assert.match(rules, /match \/esign_documents\/\{docId\}/);
assert.match(rules, /match \/users\/\{userId\}\/resume_docs\/\{docId\}/);
assert.match(rules, /match \/users\/\{userId\}\/uploads\/\{assetId\}/);
assert.equal(rules.includes("esign_mobile_signature_sessions"), false);

const storage = read("storage.rules");
assert.match(storage, /match \/projects\/\{projectId\}\/images\/\{fileName\}/);
assert.match(storage, /image\/\(jpeg\|png\|webp\|gif\)/);

const server = read("src/lib/institutionProjects/server.ts");
assert.equal(server.includes("listUsers"), false);
assert.match(server, /getUserByEmail/);
assert.match(server, /discoverable/);

const store = read("src/lib/institutionProjects/store.ts");
assert.match(store, /from "@\/lib\/firebaseData"/);
assert.equal(store.includes("firebaseAdmin"), false);
assert.match(store, /revision: next/);
assert.match(store, /src\?\.startsWith\("data:"\)/);
assert.match(store, /if \(!projectImageWithinLimit\(params\.file\.size\)\) throw new Error\("image-too-large"\);/);
assert.equal(store.includes("uploadBytes"), false);
assert.match(store, /\/api\/projects\/images\?projectId=/);
assert.match(store, /X-Image-Sha256/);
assert.match(store, /PROJECT_IMAGE_PART_BYTES/);
const uploadAt = store.indexOf("/api/projects/images?projectId=");
const limitAt = store.indexOf("projectImageWithinLimit(params.file.size)");
assert.equal(limitAt > 0 && limitAt < uploadAt, true);

console.log("permissions.verify: pass");
