/**
 * Generated resumes place confirmed facts and drop fictional sample text.
 * Run: npx tsx src/lib/resumeGenerate/mapGeneratedResume.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { GENERATION_DESIGNS, type GenerationTemplateId } from "./designs";
import {
  desktopGeneratedDraftKey,
  fabricPageFromAutosaveSnapshot,
  isGeneratedDraftId,
  newerDraft,
  phoneGeneratedDraftKey,
  phonePagesFromAutosaveSnapshot,
} from "./drafts";
import { dictationIsReady } from "./dictation";
import {
  defaultSelection,
  mapGeneratedResume,
  profileSupportsDesign,
  sectionHidden,
  selectionForGenerate,
  snapshotText,
  textBoxCapacity,
} from "./mapGeneratedResume";
import { classifyExtractedPdfText, pdfExtractFailure } from "./pdfText";
import { dedupeTokens, mergePdfSuggestion, replaceImportedText, suggestProfileFromText } from "./pdfSuggest";
import { emptyResumeProfile, type ResumeProfile } from "./profile";

const root = process.cwd();

function readTemplate(id: GenerationTemplateId) {
  return JSON.parse(fs.readFileSync(path.join(root, `src/data/template-json/${id}.json`), "utf8"));
}

function slotIds(id: GenerationTemplateId): string[] {
  const design = GENERATION_DESIGNS[id];
  return [
    design.name,
    design.headline,
    design.contact,
    design.summary,
    ...design.jobs.flatMap((job) => [job.title, job.dates, ...job.bullets]),
    ...design.education,
    design.skills || "",
    ...design.projects.flatMap((project) => [project.title, project.description]),
    ...design.certifications,
    design.languages || "",
  ].filter(Boolean);
}

function profile(): ResumeProfile {
  return {
    fullName: "Ada Lovelace",
    headline: "Mathematician",
    contact: "ada@example.com",
    summary: "Wrote notes on the analytical engine.",
    jobs: [
      {
        id: "job-1",
        title: "Analyst",
        organization: "Analytical Engines",
        dates: "1843",
        bullets: ["Wrote notes", "Checked tables", "Kept the third fact", "Named the method", "This fifth bullet stays in the profile"],
      },
      {
        id: "job-2",
        title: "Correspondent",
        organization: "Babbage",
        dates: "1842 – 1843",
        bullets: ["Exchanged letters"],
      },
      {
        id: "job-3",
        title: "Keeper",
        organization: "Kept Employer",
        dates: "1840",
        bullets: ["This job does not fit"],
      },
    ],
    education: [
      { id: "edu-1", line: "Mathematics study" },
      { id: "edu-2", line: "Second school stays in the profile" },
    ],
    skills: "Analysis",
    projects: [{ id: "proj-1", title: "Notes", description: "A commentary" }],
    certifications: [{ id: "cert-1", line: "No invented certificate" }],
    languages: "English",
    importedText: "",
    needsPlacement: "",
  };
}

const sampleNames = ["Jordan Whitaker", "Elara Jensen", "Jadyn Prescott", "Nexara", "VeroLux"];

for (const id of ["t101", "t103", "t105"] as const) {
  const source = readTemplate(id);
  const before = JSON.stringify(source);
  for (const slotId of slotIds(id)) {
    assert.match(before, new RegExp(slotId), `${id} is missing ${slotId}`);
  }
  const facts = profile();
  const selection = {
    ...defaultSelection(facts, id),
    jobIds: ["job-1", "job-2", "job-3"],
    bulletIndexesByJob: { "job-1": [0, 1, 2, 3, 4], "job-2": [0], "job-3": [0] },
    educationIds: ["edu-1", "edu-2"],
    projectIds: ["proj-1"],
    certificationIds: ["cert-1"],
  };
  const mapped = mapGeneratedResume(source, id, facts, selection);
  assert.equal(JSON.stringify(source), before, `${id} source snapshot was mutated`);
  assert.match(fs.readFileSync(path.join(root, `src/data/template-json/${id}.json`), "utf8"), /fictional_sample_only/);
  const text = snapshotText(mapped.snapshot);
  assert.match(text, /Ada Lovelace/);
  assert.match(text, /Analytical Engines/);
  assert.doesNotMatch(text, /Kept Employer/);
  assert.doesNotMatch(text, /fifth bullet/);
  assert.match(text, /Second school/);
  for (const name of sampleNames) assert.doesNotMatch(text, new RegExp(name));
  assert.ok(mapped.unplaced.some((fact) => fact.kind === "job" && fact.label.includes("Kept Employer")));
  assert.ok(mapped.unplaced.some((fact) => fact.kind === "bullet" && fact.label.includes("fifth bullet")));
  assert.equal(mapped.unplaced.some((fact) => fact.kind === "education"), false);
  assert.equal(facts.jobs.length, 3);
  assert.equal(educationOverlaps(mapped.snapshot), false, `${id} education overlaps other content`);
}

const t101 = readTemplate("t101");
const empty = emptyResumeProfile();
empty.fullName = "Ada Lovelace";
const headerOnly = mapGeneratedResume(t101, "t101", empty, defaultSelection(empty, "t101"));
assert.equal(sectionHidden(headerOnly.snapshot, "experience"), true);
assert.equal(sectionHidden(headerOnly.snapshot, "education"), true);
assert.equal(sectionHidden(headerOnly.snapshot, "certifications"), true);
assert.doesNotMatch(snapshotText(headerOnly.snapshot), /EXPERIENCE|EDUCATION|CERTIFICATIONS|Jordan/);

const longSummary = `${"A".repeat(800)}`;
const overflowProfile = profile();
overflowProfile.summary = longSummary;
const overflow = mapGeneratedResume(t101, "t101", overflowProfile, defaultSelection(overflowProfile, "t101"));
assert.ok(overflow.warnings.some((warning) => warning.label === "Summary" && warning.textLength === 800));
assert.match(snapshotText(overflow.snapshot), new RegExp("A".repeat(800)));
assert.ok(textBoxCapacity({ width: 698, height: 31, fontSize: 11, lineHeight: 1.4 }) < 800);

const t103 = readTemplate("t103");
const withCert = profile();
const t103Mapped = mapGeneratedResume(t103, "t103", withCert, defaultSelection(withCert, "t103"));
assert.ok(t103Mapped.unplaced.some((fact) => fact.kind === "certification"));
assert.match(snapshotText(t103Mapped.snapshot), /Notes/);

const t105 = readTemplate("t105");
const t105Mapped = mapGeneratedResume(t105, "t105", profile(), defaultSelection(profile(), "t105"));
assert.ok(t105Mapped.unplaced.some((fact) => fact.kind === "languages" && fact.label === "English"));
assert.doesNotMatch(snapshotText(t105Mapped.snapshot), /^English$/m);

assert.equal(desktopGeneratedDraftKey(null, "gen_aaaaaaaaaaaaaaaaaaaa"), "anonymous:generated:gen_aaaaaaaaaaaaaaaaaaaa");
assert.equal(phoneGeneratedDraftKey(null, "gen_aaaaaaaaaaaaaaaaaaaa"), "anonymous:mgenerated:gen_aaaaaaaaaaaaaaaaaaaa");
assert.notEqual(
  desktopGeneratedDraftKey(null, "gen_aaaaaaaaaaaaaaaaaaaa"),
  "anonymous:template:t101"
);
assert.notEqual(phoneGeneratedDraftKey(null, "gen_aaaaaaaaaaaaaaaaaaaa"), "anonymous:tpl:t101");
assert.equal(isGeneratedDraftId("gen_aaaaaaaaaaaaaaaaaaaa"), true);
assert.equal(isGeneratedDraftId("t101"), false);

const older = { key: "a", snapshot: { objects: [{ text: "old" }] }, hash: "1", revision: 1, updatedAt: 10 };
const newer = { key: "b", snapshot: { pages: [{ objects: [{ text: "new" }] }], title: "Ada" }, hash: "2", revision: 1, updatedAt: 20 };
assert.equal(newerDraft([older, newer])?.key, "b");
const page = fabricPageFromAutosaveSnapshot(newer.snapshot);
assert.ok(page && Array.isArray(page.objects));
const phone = phonePagesFromAutosaveSnapshot(older.snapshot, "Untitled Resume");
assert.equal(phone?.pages.length, 1);

assert.equal(dictationIsReady("available"), true);
assert.equal(dictationIsReady("downloadable"), false);
assert.equal(dictationIsReady("unavailable"), false);
assert.equal(classifyExtractedPdfText("short"), "empty");
assert.equal(classifyExtractedPdfText("This sentence has enough selectable text."), "text");
assert.equal(pdfExtractFailure({ name: "PasswordException" }), "password");
assert.equal(pdfExtractFailure({ name: "Error" }), "parse");

const suggested = suggestProfileFromText(`Ada Lovelace
Mathematician
ada@example.com
SUMMARY
Wrote notes on the analytical engine.
EXPERIENCE
Analyst — Analytical Engines
1843
• Wrote notes
EDUCATION
Mathematics study
SKILLS
Analysis
`);
assert.equal(suggested.fullName, "Ada Lovelace");
assert.equal(suggested.jobs[0]?.organization, "Analytical Engines");
assert.equal(suggested.jobs[0]?.bullets[0], "Wrote notes");
const sameLine = suggestProfileFromText(`EXPERIENCE
Engineer — Analytical Engines | 1843 - Present
- Designed the first published algorithm.
`);
assert.equal(sameLine.jobs[0]?.title, "Engineer");
assert.equal(sameLine.jobs[0]?.dates, "1843 - Present");
assert.equal(suggested.education[0]?.line, "Mathematics study");

const several = profile();
several.education = [
  { id: "edu-primary", line: "Primary school, City School, 2008" },
  { id: "edu-high", line: "High school, Central High, 2012" },
  { id: "edu-bachelor", line: "Bachelor of Arts, State University, 2016" },
  { id: "edu-master", line: "Master of Science, State University, 2018" },
];
for (const id of ["t101", "t103", "t105"] as const) {
  const mapped = mapGeneratedResume(readTemplate(id), id, several, defaultSelection(several, id));
  const text = snapshotText(mapped.snapshot);
  for (const line of several.education) assert.match(text, new RegExp(line.line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(mapped.unplaced.some((fact) => fact.kind === "education"), false);
  assert.equal(educationOverlaps(mapped.snapshot), false, `${id} several education entries overlap`);
  assert.equal(contentStaysOnPage(mapped.snapshot), true, `${id} education leaves the page`);
}

const none = profile();
none.education = [{ id: "edu-empty", line: "   " }];
const noEducation = mapGeneratedResume(readTemplate("t101"), "t101", none, defaultSelection(none, "t101"));
assert.equal(sectionHidden(noEducation.snapshot, "education"), true);

function educationOverlaps(snapshot: unknown): boolean {
  const record = snapshot as { generatedPages?: Array<{ objects?: Array<Record<string, unknown>> }>; objects?: Array<Record<string, unknown>> };
  const pages = Array.isArray(record.generatedPages) && record.generatedPages.length ? record.generatedPages : [record];
  for (const page of pages) {
    const objects = page.objects || [];
    const boxes = objects.flatMap((obj) => {
      const data = obj.data as { section?: string; role?: string } | undefined;
      if (obj.visible === false) return [];
      const text = typeof obj.text === "string" ? obj.text.trim() : "";
      const height = Number(obj.height) || 0;
      const width = Number(obj.width) || 0;
      const isEducation = data?.section === "education" && text;
      const isText = Boolean(text);
      const isRule = obj.type === "Rect" && height > 0 && height <= 8;
      if (!isEducation && !isText && !isRule) return [];
      return [{
        education: isEducation,
        top: Number(obj.top) || 0,
        bottom: (Number(obj.top) || 0) + height,
        left: Number(obj.left) || 0,
        right: (Number(obj.left) || 0) + width,
      }];
    });
    const education = boxes.filter((box) => box.education);
    const others = boxes.filter((box) => !box.education);
    for (const entry of education) {
      for (const other of [...education.filter((box) => box !== entry), ...others]) {
        const separated = entry.bottom <= other.top + 0.5 || other.bottom <= entry.top + 0.5 || entry.right <= other.left + 0.5 || other.right <= entry.left + 0.5;
        if (!separated) return true;
      }
    }
  }
  return false;
}

function contentStaysOnPage(snapshot: unknown): boolean {
  const record = snapshot as { generatedPages?: Array<{ height?: number; objects?: Array<Record<string, unknown>> }>; height?: number; objects?: Array<Record<string, unknown>> };
  const pages = Array.isArray(record.generatedPages) && record.generatedPages.length ? record.generatedPages : [record];
  return pages.every((page) => {
    const limit = (Number(page.height) || 1123) - 32;
    return (page.objects || []).every((obj) => {
      const data = obj.data as { role?: string; kind?: string; id?: string } | undefined;
      if (data?.role === "pageBackground" || data?.kind === "page-bg" || data?.id === "page-root") return true;
      if (obj.visible === false) return true;
      return (Number(obj.top) || 0) + (Number(obj.height) || 0) <= limit + 0.5;
    });
  });
}
assert.equal(suggested.skills, "Analysis");
assert.equal(suggested.headline, "Mathematician");
assert.equal(suggested.contact, "ada@example.com");
const merged = mergePdfSuggestion(emptyResumeProfile(), "No headings here but enough characters to keep.");
assert.match(merged.importedText, /No headings/);
assert.equal(merged.jobs.length, 0);
assert.match(merged.needsPlacement, /No headings/);
assert.equal(merged.fullName, "");

const reversedExtract = `Alex Rivera
Product Manager
alex.rivera@example.com alex.rivera@example.com
(555) 010-0199
LinkedIn.com/in/example-person
Springfield, IL
Analyst — Northwind Labs
2019 – 2023
• Shipped the onboarding flow
Editor — Example Press
2016 – 2019
• Kept the second fact
Keeper — Kept Employer
2014 – 2016
• Opened the archive
W O R K E X P E R I E N C E
Communication
Analysis
S K I L L S
B.A. State College
City High School
E D U C A T I O N
Wrote launch notes for the team.
P R O F E S S I O N A L   S U M M A R Y`;
const reversed = suggestProfileFromText(reversedExtract);
assert.equal(reversed.fullName, "Alex Rivera");
assert.equal(reversed.headline, "Product Manager");
assert.equal(reversed.contact.includes("alex.rivera@example.com"), true);
assert.equal(reversed.contact.split("alex.rivera@example.com").length - 1, 1);
assert.equal(reversed.contact.includes("(555) 010-0199"), true);
assert.equal(reversed.contact.includes("LinkedIn.com/in/example-person"), true);
assert.equal(reversed.contact.includes("Springfield, IL"), true);
assert.equal(reversed.headline.includes("@"), false);
assert.equal(reversed.headline.includes("555"), false);
assert.equal(reversed.jobs.length, 3);
assert.equal(reversed.jobs[0]?.organization, "Northwind Labs");
assert.equal(reversed.jobs[0]?.bullets[0], "Shipped the onboarding flow");
assert.equal(reversed.jobs[2]?.organization, "Kept Employer");
assert.equal(reversed.skills, "Communication, Analysis");
assert.equal(reversed.education.length, 2);
assert.match(reversed.summary, /launch notes/);
assert.equal(profileSupportsDesign(reversed as ResumeProfile, "t101"), true);

const spacedForward = suggestProfileFromText(`Alex Rivera
Product Manager
alex.rivera@example.com
W O R K E X P E R I E N C E
Analyst — Northwind Labs
2019 – 2023
• Shipped the onboarding flow
S K I L L S
Writing
`);
assert.equal(spacedForward.jobs.length, 1);
assert.equal(spacedForward.skills, "Writing");
assert.equal(spacedForward.headline, "Product Manager");

const equivalents = suggestProfileFromText(`Alex Rivera
Product Manager
alex.rivera@example.com
PROFESSIONAL EXPERIENCE
Analyst — Northwind Labs
2019 – 2023
• Shipped the onboarding flow
CORE COMPETENCIES
Writing
`);
assert.equal(equivalents.jobs[0]?.title, "Analyst");
assert.equal(equivalents.skills, "Writing");

const bulletBeforeTitle = suggestProfileFromText(`Alex Rivera
Product Manager
alex.rivera@example.com
• Shipped the onboarding flow
Analyst — Northwind Labs
2019 – 2023
W O R K E X P E R I E N C E
`);
assert.equal(bulletBeforeTitle.jobs.length, 1);
assert.equal(bulletBeforeTitle.jobs[0]?.title, "Analyst");
assert.equal(bulletBeforeTitle.jobs[0]?.bullets[0], "Shipped the onboarding flow");

const headerFieldsOnly = emptyResumeProfile();
headerFieldsOnly.fullName = "Alex Rivera";
headerFieldsOnly.headline = "Product Manager";
headerFieldsOnly.contact = "alex.rivera@example.com";
headerFieldsOnly.importedText = reversedExtract;
assert.equal(profileSupportsDesign(headerFieldsOnly, "t101"), false);
assert.equal(profileSupportsDesign(headerFieldsOnly, "t103"), false);
assert.equal(profileSupportsDesign(headerFieldsOnly, "t105"), false);

const typed = emptyResumeProfile();
typed.summary = "Already written";
typed.jobs = [{ id: "job-kept", title: "Editor", organization: "Example Press", dates: "2016", bullets: ["Kept"] }];
const preserved = mergePdfSuggestion(typed, reversedExtract);
assert.equal(preserved.summary, "Already written");
assert.equal(preserved.jobs.length, 1);
assert.equal(preserved.jobs[0]?.title, "Editor");
assert.equal(preserved.fullName, "Alex Rivera");
const editedExtract = replaceImportedText(preserved, "A different raw extract");
assert.equal(editedExtract.importedText, "A different raw extract");
assert.equal(editedExtract.summary, "Already written");
assert.equal(editedExtract.jobs[0]?.organization, "Example Press");
typed.headline = "Product Manager";
const roleKept = mergePdfSuggestion(typed, reversedExtract);
assert.equal(roleKept.headline, "Product Manager");

assert.equal(dedupeTokens("alex.rivera@example.com alex.rivera@example.com"), "alex.rivera@example.com");

const chosen = selectionForGenerate(reversed as ResumeProfile, "t101", {
  jobIds: [reversed.jobs[1].id, reversed.jobs[2].id],
  bulletIndexesByJob: {},
  educationIds: [],
  projectIds: [],
  certificationIds: [],
});
const chosenMap = mapGeneratedResume(readTemplate("t101"), "t101", reversed as ResumeProfile, chosen);
assert.match(snapshotText(chosenMap.snapshot), /Example Press/);
assert.match(snapshotText(chosenMap.snapshot), /Kept Employer/);
assert.equal(snapshotText(chosenMap.snapshot).includes("Northwind Labs"), false);
assert.equal(chosenMap.unplaced.some((fact) => fact.label.includes("Northwind")), true);
assert.equal(reversed.jobs.length, 3);

const defaultMap = mapGeneratedResume(readTemplate("t101"), "t101", reversed as ResumeProfile, defaultSelection(reversed as ResumeProfile, "t101"));
assert.equal(defaultMap.unplaced.some((fact) => fact.kind === "job" && fact.label.includes("Kept Employer")), true);
assert.equal(snapshotText(defaultMap.snapshot).includes("Kept Employer"), false);

console.log("mapGeneratedResume.verify: ok");
