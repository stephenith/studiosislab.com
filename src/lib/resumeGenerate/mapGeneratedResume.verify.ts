/**
 * Generated resumes place confirmed facts and drop fictional sample text.
 * Run: npx tsx src/lib/resumeGenerate/mapGeneratedResume.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { jsPDF } from "jspdf";
import { buildPDFFromPages } from "@/lib/editor/exportCanvas";
import { GENERATION_DESIGNS, type GenerationTemplateId } from "./designs";
import {
  desktopGeneratedDraftKey,
  fabricPageFromAutosaveSnapshot,
  generatedFabricPages,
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

const ADDED_DESIGN_IDS = ["t106", "t107", "t108", "t109", "t110", "t111"] as const;
const PLACEMENT_DESIGN_IDS = ["t101", "t103", "t105", ...ADDED_DESIGN_IDS] as const;

for (const id of PLACEMENT_DESIGN_IDS) {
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
  assert.match(text, /Kept Employer/);
  assert.match(text, /fifth bullet/);
  assert.match(text, /Second school/);
  for (const name of sampleNames) assert.doesNotMatch(text, new RegExp(name));
  assert.equal(mapped.unplaced.some((fact) => fact.kind === "job"), false);
  assert.equal(mapped.unplaced.some((fact) => fact.kind === "bullet"), false);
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
for (const id of PLACEMENT_DESIGN_IDS) {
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
for (const id of PLACEMENT_DESIGN_IDS) {
  assert.equal(profileSupportsDesign(headerFieldsOnly, id), false);
}

const addedHeadingOrder: Record<(typeof ADDED_DESIGN_IDS)[number], string[]> = {
  t106: ["SUMMARY", "EXPERIENCE", "EDUCATION", "SKILLS", "PROJECTS", "CERTIFICATIONS", "LANGUAGES"],
  t107: ["SUMMARY", "EXPERIENCE", "EDUCATION", "SKILLS", "PROJECTS", "CERTIFICATIONS", "LANGUAGES"],
  t108: ["SUMMARY", "SKILLS", "EXPERIENCE", "PROJECTS", "EDUCATION", "CERTIFICATIONS", "LANGUAGES"],
  t109: ["SUMMARY", "EXPERIENCE", "EDUCATION", "CERTIFICATIONS", "SKILLS", "LANGUAGES", "PROJECTS"],
  t110: ["SUMMARY", "EDUCATION", "PROJECTS", "SKILLS", "EXPERIENCE", "CERTIFICATIONS", "LANGUAGES"],
  t111: ["SKILLS", "SUMMARY", "PROJECTS", "EXPERIENCE", "EDUCATION", "CERTIFICATIONS", "LANGUAGES"],
};

function headingSequence(snapshot: unknown): string[] {
  const pages = generatedFabricPages(snapshot);
  const items: Array<{ page: number; top: number; text: string }> = [];
  pages.forEach((page, pageIndex) => {
    const objects = (page as { objects?: Array<{ text?: string; top?: number; visible?: boolean }> }).objects || [];
    for (const obj of objects) {
      const match = /^(SUMMARY|EXPERIENCE|EDUCATION|SKILLS|PROJECTS|CERTIFICATIONS|LANGUAGES)\b/i.exec(String(obj.text || "").trim());
      if (obj.visible === false || !match) continue;
      items.push({ page: pageIndex, top: Number(obj.top) || 0, text: match[1].toUpperCase() });
    }
  });
  items.sort((a, b) => a.page - b.page || a.top - b.top);
  return items.map((item) => item.text);
}

for (const id of ADDED_DESIGN_IDS) {
  const facts = profile();
  facts.projects.push(
    { id: "proj-2", title: "Second project", description: "Also placed" },
    { id: "proj-extra", title: "Extra project", description: "Stays off this design" }
  );
  facts.certifications.push({ id: "cert-extra", line: "Extra certificate" }, { id: "cert-third", line: "Third certificate" });
  const mapped = mapGeneratedResume(readTemplate(id), id, facts, defaultSelection(facts, id));
  assert.deepEqual(headingSequence(mapped.snapshot), addedHeadingOrder[id], `${id} section order`);
  assert.equal(mapped.unplaced.some((fact) => fact.kind === "project" && fact.label === "Extra project"), true, `${id} hides the project limit`);
  assert.equal(mapped.unplaced.filter((fact) => fact.kind === "certification").length, 1, `${id} hides the certification limit`);
  const text = snapshotText(mapped.snapshot);
  assert.match(text, /Analysis/);
  assert.match(text, /English/);
  assert.match(text, /Notes/);
  assert.match(text, /No invented certificate/);
  assert.doesNotMatch(text, /Extra project/);
}

for (const file of [
  "src/data/templateCatalog.generated.ts",
  "src/data/templates.generated.ts",
  "src/data/templateSnapshots.generated.ts",
  "src/data/templateSeoContent.ts",
  "src/data/systemTemplates/registry.generated.ts",
]) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  for (const id of ADDED_DESIGN_IDS) assert.equal(text.includes(`"${id}"`), false, `${id} appeared in ${file}`);
}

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
assert.deepEqual(chosen.jobIds, reversed.jobs.map((job) => job.id));
assert.match(snapshotText(chosenMap.snapshot), /Example Press/);
assert.match(snapshotText(chosenMap.snapshot), /Kept Employer/);
assert.match(snapshotText(chosenMap.snapshot), /Northwind Labs/);
assert.equal(chosenMap.unplaced.some((fact) => fact.kind === "job"), false);
assert.equal(reversed.jobs.length, 3);

const defaultMap = mapGeneratedResume(readTemplate("t101"), "t101", reversed as ResumeProfile, defaultSelection(reversed as ResumeProfile, "t101"));
assert.equal(defaultMap.unplaced.some((fact) => fact.kind === "job"), false);
assert.match(snapshotText(defaultMap.snapshot), /Kept Employer/);

const columnExtract = `Alex Rivera
Illustrator | 2D Artist
Springfield, IL | (555) 010-0199 | alex.rivera@example.com
LinkedIn : linkedin.com/in/example-person
Traditional illustration: Observational drawing, pencil and ink, animal studies, gesture and movement, tonal shading,
composition, visual storytelling
Digital tools: Docs, Slides, Sheets, Studio suite
Applied design: Figurative studies, character imagery, brand and campaign visuals, typography, layout,
visual communication
S K I L L S
Springfield-based illustrator and visual designer with hands on practice in pencil and ink studies, studio artwork and
commercial graphics. Creates animal studies and figurative illustrations, alongside illustration led brand and
campaign visuals. Uses a small studio tool set.
P R O F E S S I O N A L S U M M A R Y
Create digital illustrations and visual artwork for brand and product communication using a studio tool set and
layout notes.
Develop campaign concepts and graphic assets that combine illustration, composition and typography.
Creative & Marketing Manager
Northwind Studio
W O R K E X P E R I E N C E
Graphic Designer / Illustrator
Example Press
Designed commercial graphics and illustration-led visuals for marketing communication.
Developed visual concepts and layouts for digital design work.
2024 - Present
2023–2024
E D U C A T I O N
Bachelor of Arts, State College | 2018–2020
Diploma, General Studies — City School | 2016–2017
Diploma, Drafting — Central Polytechnic | 2012–2015
Product Designer
Kept Employer
Bring a product-design perspective to user-focused visual problem-solving.
2020–2022
Ask for the studio samples.`;
const column = suggestProfileFromText(columnExtract);
assert.equal(column.fullName, "Alex Rivera");
assert.equal(column.headline, "Illustrator | 2D Artist");
assert.equal(column.headline.includes("@"), false);
assert.equal(column.headline.includes("555"), false);
assert.equal(/linkedin/i.test(column.headline), false);
assert.equal(column.contact.includes("alex.rivera@example.com"), true);
assert.equal(column.contact.split("alex.rivera@example.com").length - 1, 1);
assert.equal(column.contact.includes("(555) 010-0199"), true);
assert.equal(column.contact.includes("linkedin.com/in/example-person"), true);
assert.equal(column.contact.includes("Springfield, IL"), true);
assert.match(column.summary, /hands on practice/);
assert.match(column.summary, /studio tool set/);
assert.equal(/creative & marketing manager/i.test(column.summary), false);
assert.equal(/develop campaign/i.test(column.summary), false);
assert.match(column.skills, /Traditional illustration:/);
assert.match(column.skills, /composition, visual storytelling/);
assert.match(column.skills, /Digital tools:/);
assert.match(column.skills, /Applied design:/);
assert.match(column.skills, /visual communication/);
assert.equal(/hands on practice/i.test(column.skills), false);
assert.equal(column.jobs.length, 3);
assert.equal(column.jobs[0]?.title, "Creative & Marketing Manager");
assert.equal(column.jobs[0]?.organization, "Northwind Studio");
assert.equal(column.jobs[0]?.dates, "2024 - Present");
assert.equal(column.jobs[0]?.bullets.some((bullet) => /2024|2023/.test(bullet)), false);
assert.match(column.jobs[0]?.bullets[0] || "", /layout notes/);
assert.match(column.jobs[0]?.bullets[1] || "", /typography/);
assert.equal(column.jobs[1]?.title, "Graphic Designer / Illustrator");
assert.equal(column.jobs[1]?.organization, "Example Press");
assert.equal(column.jobs[1]?.dates, "2023–2024");
assert.equal(column.jobs[1]?.bullets.some((bullet) => /2024|2023|Example Press/.test(bullet)), false);
assert.match(column.jobs[1]?.bullets[0] || "", /commercial graphics/);
assert.match(column.jobs[1]?.bullets[1] || "", /visual concepts/);
assert.equal(column.jobs[2]?.title, "Product Designer");
assert.equal(column.jobs[2]?.organization, "Kept Employer");
assert.equal(column.jobs[2]?.dates, "2020–2022");
assert.match(column.jobs[2]?.bullets[0] || "", /product-design perspective/);
assert.equal(column.jobs.some((job) => job.title === "Example Press" || job.title === "Northwind Studio" || job.title === "Kept Employer"), false);
assert.equal(column.jobs.some((job) => /\d{4}/.test(job.title)), false);
assert.equal(column.education.length, 3);
assert.match(column.education[0]?.line || "", /Bachelor of Arts, State College/);
assert.match(column.education[1]?.line || "", /City School/);
assert.match(column.education[2]?.line || "", /Central Polytechnic/);
assert.equal(column.education.some((item) => /Product Designer|Kept Employer|problem-solving|2020–2022/.test(item.line)), false);
assert.match(column.needsPlacement, /Ask for the studio samples/);
assert.equal(/Traditional illustration/i.test(column.needsPlacement), false);
assert.equal(/hands on practice/i.test(column.needsPlacement), false);
const columnProfile = column as ResumeProfile;
const columnDefault = mapGeneratedResume(readTemplate("t101"), "t101", columnProfile, defaultSelection(columnProfile, "t101"));
assert.equal(columnDefault.unplaced.some((fact) => fact.kind === "education"), false);
for (const line of column.education) assert.match(snapshotText(columnDefault.snapshot), new RegExp(line.line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
assert.equal(columnDefault.unplaced.some((fact) => fact.kind === "job"), false);
assert.match(snapshotText(columnDefault.snapshot), /Product Designer/);
assert.match(snapshotText(columnDefault.snapshot), /Kept Employer/);
assert.match(snapshotText(columnDefault.snapshot), /Northwind Studio/);
assert.match(snapshotText(columnDefault.snapshot), /Example Press/);
const columnChosen = selectionForGenerate(columnProfile, "t101", {
  jobIds: [column.jobs[1].id, column.jobs[2].id],
  bulletIndexesByJob: {},
  educationIds: [],
  projectIds: [],
  certificationIds: [],
});
const columnChosenMap = mapGeneratedResume(readTemplate("t101"), "t101", columnProfile, columnChosen);
assert.match(snapshotText(columnChosenMap.snapshot), /Example Press/);
assert.match(snapshotText(columnChosenMap.snapshot), /Kept Employer/);
assert.match(snapshotText(columnChosenMap.snapshot), /Northwind Studio/);
assert.equal(columnChosenMap.unplaced.some((fact) => fact.kind === "job"), false);
const columnTyped = emptyResumeProfile();
columnTyped.summary = "Already written";
columnTyped.headline = "Product Manager";
columnTyped.skills = "Kept skills";
columnTyped.jobs = [{ id: "job-kept", title: "Editor", organization: "Example Press", dates: "2016", bullets: ["Kept"] }];
columnTyped.education = [{ id: "edu-kept", line: "Kept school" }];
const columnPreserved = mergePdfSuggestion(columnTyped, columnExtract);
assert.equal(columnPreserved.summary, "Already written");
assert.equal(columnPreserved.headline, "Product Manager");
assert.equal(columnPreserved.skills, "Kept skills");
assert.equal(columnPreserved.jobs.length, 1);
assert.equal(columnPreserved.jobs[0]?.title, "Editor");
assert.equal(columnPreserved.education.length, 1);
assert.equal(columnPreserved.education[0]?.line, "Kept school");
assert.equal(columnPreserved.fullName, "Alex Rivera");
const columnEdited = replaceImportedText(columnPreserved, "A different raw extract");
assert.equal(columnEdited.importedText, "A different raw extract");
assert.equal(columnEdited.summary, "Already written");
assert.equal(columnEdited.jobs[0]?.organization, "Example Press");
assert.equal(columnEdited.education[0]?.line, "Kept school");

const previousImport = emptyResumeProfile();
previousImport.importedText = "previous extract";
previousImport.fullName = "Alex Rivera";
previousImport.headline = "Illustrator | 2D Artist";
previousImport.contact = "Springfield, IL · (555) 010-0199 · alex.rivera@example.com · linkedin.com/in/example-person";
previousImport.summary = "Create digital illustrations and visual artwork for brand and product communication. Creative & Marketing Manager Northwind Studio";
previousImport.skills = "Springfield-based illustrator and visual designer with hands on practice in pencil and ink studies.";
previousImport.needsPlacement = "Traditional illustration: Observational drawing\nDigital tools: Docs\nApplied design: Figurative studies";
previousImport.jobs = [
  { id: "job-old-1", title: "Graphic Designer / Illustrator", organization: "", dates: "", bullets: [""] },
  { id: "job-old-2", title: "Example Press", organization: "", dates: "", bullets: [""] },
  { id: "job-old-3", title: "Designed commercial graphics and illustration-led visuals for marketing communication.", organization: "", dates: "", bullets: [""] },
  { id: "job-old-4", title: "Developed visual concepts and layouts for digital design work.", organization: "", dates: "2024 - Present", bullets: ["2023–2024"] },
];
previousImport.education = [
  { id: "edu-old-1", line: "Bachelor of Arts, State College | 2018–2020" },
  { id: "edu-old-2", line: "Diploma, General Studies — City School | 2016–2017" },
  { id: "edu-old-3", line: "Diploma, Drafting — Central Polytechnic | 2012–2015" },
  { id: "edu-old-4", line: "Product Designer" },
  { id: "edu-old-5", line: "Kept Employer" },
  { id: "edu-old-6", line: "Bring a product-design perspective to user-focused visual problem-solving." },
  { id: "edu-old-7", line: "2020–2022" },
];
const reimported = mergePdfSuggestion(previousImport, columnExtract);
assert.match(reimported.summary, /hands on practice/);
assert.equal(/creative & marketing manager/i.test(reimported.summary), false);
assert.match(reimported.skills, /Traditional illustration:/);
assert.match(reimported.skills, /Digital tools:/);
assert.match(reimported.skills, /Applied design:/);
assert.equal(/hands on practice/i.test(reimported.skills), false);
assert.equal(/Traditional illustration/i.test(reimported.needsPlacement), false);
assert.equal(reimported.jobs.length, 3);
assert.equal(reimported.jobs[0]?.title, "Creative & Marketing Manager");
assert.equal(reimported.jobs[0]?.organization, "Northwind Studio");
assert.equal(reimported.jobs[0]?.dates, "2024 - Present");
assert.equal(reimported.jobs[1]?.title, "Graphic Designer / Illustrator");
assert.equal(reimported.jobs[1]?.organization, "Example Press");
assert.equal(reimported.jobs[1]?.dates, "2023–2024");
assert.equal(reimported.jobs[1]?.bullets.some((bullet) => /2023/.test(bullet)), false);
assert.equal(reimported.jobs[2]?.title, "Product Designer");
assert.equal(reimported.jobs[2]?.organization, "Kept Employer");
assert.equal(reimported.jobs[2]?.dates, "2020–2022");
assert.equal(reimported.education.length, 3);
assert.equal(reimported.education.some((item) => /Product Designer|Kept Employer|2020–2022/.test(item.line)), false);
const graphicProfile = reimported;
const graphicMap = mapGeneratedResume(readTemplate("t103"), "t103", graphicProfile, defaultSelection(graphicProfile, "t103"));
const graphicText = snapshotText(graphicMap.snapshot);
assert.match(graphicText, /hands on practice/);
assert.match(graphicText, /Traditional illustration/);
assert.match(graphicText, /Northwind Studio/);
assert.match(graphicText, /Example Press/);
assert.match(graphicText, /Product Designer/);
assert.match(graphicText, /Kept Employer/);
for (const line of reimported.education) assert.match(graphicText, new RegExp(line.line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
assert.equal(graphicMap.unplaced.filter((fact) => fact.kind === "education").length, 0);
assert.equal(graphicMap.unplaced.some((fact) => fact.kind === "job"), false);
assert.equal(reimported.jobs.length, 3);

type LayoutBox = { page: number; top: number; bottom: number; left: number; right: number; text: string; section: string };

function layoutBoxes(snapshot: unknown): LayoutBox[] {
  const pages = generatedFabricPages(snapshot) as Array<{ objects?: Array<Record<string, unknown>> }>;
  const boxes: LayoutBox[] = [];
  pages.forEach((page, pageIndex) => {
    for (const obj of page.objects || []) {
      if (obj.visible === false || typeof obj.text !== "string" || !obj.text.trim()) continue;
      const data = obj.data as { section?: string } | undefined;
      const top = Number(obj.top) || 0;
      const left = Number(obj.left) || 0;
      boxes.push({
        page: pageIndex,
        top,
        bottom: top + (Number(obj.height) || 0),
        left,
        right: left + (Number(obj.width) || 0),
        text: obj.text.trim(),
        section: String(data?.section || ""),
      });
    }
  });
  return boxes;
}

function assertPackedExperience(snapshot: unknown, label: string) {
  assert.equal(contentStaysOnPage(snapshot), true, `${label} clips past the page`);
  const boxes = layoutBoxes(snapshot);
  const experience = boxes.filter((box) => box.section === "experience");
  for (let index = 0; index < experience.length; index += 1) {
    for (let other = index + 1; other < experience.length; other += 1) {
      const a = experience[index];
      const b = experience[other];
      if (a.page !== b.page) continue;
      const separated = a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5 || a.right <= b.left + 0.5 || b.right <= a.left + 0.5;
      assert.equal(separated, true, `${label} overlaps “${a.text.slice(0, 24)}” and “${b.text.slice(0, 24)}”`);
    }
  }
  for (const box of experience) {
    for (const other of boxes) {
      if (other.page !== box.page || other.section === "experience") continue;
      const separated = box.bottom <= other.top + 0.5 || other.bottom <= box.top + 0.5 || box.right <= other.left + 0.5 || other.right <= box.left + 0.5;
      assert.equal(separated, true, `${label} experience overlaps “${other.text.slice(0, 24)}”`);
    }
  }
  const byPage = new Map<number, LayoutBox[]>();
  for (const box of boxes.filter((item) => item.section === "experience" && !/EXPERIENCE/i.test(item.text))) {
    const list = byPage.get(box.page) || [];
    list.push(box);
    byPage.set(box.page, list);
  }
  for (const list of byPage.values()) {
    list.sort((a, b) => a.top - b.top);
    for (let index = 1; index < list.length; index += 1) {
      const gap = list[index].top - list[index - 1].bottom;
      assert.ok(gap >= 1.5 && gap <= 12, `${label} experience gap ${gap} is outside the compact range`);
    }
  }
}

const staleSelection = {
  jobIds: [column.jobs[0].id],
  bulletIndexesByJob: { [column.jobs[0].id]: [0] },
  educationIds: [],
  projectIds: [],
  certificationIds: [],
};
for (const id of ["t101", "t103", "t105"] as const) {
  const source = readTemplate(id) as { objects?: Array<{ top?: number; text?: string; type?: string; data?: { section?: string } }> };
  const originalEducation = (source.objects || []).find((obj) => obj.data?.section === "education" && obj.type !== "Rect" && !/EDUCATION/i.test(String(obj.text || "")));
  const mapped = mapGeneratedResume(source, id, columnProfile, staleSelection);
  const text = snapshotText(mapped.snapshot);
  const order = [
    "Creative & Marketing Manager",
    "Northwind Studio",
    "2024 - Present",
    "layout notes",
    "typography",
    "Graphic Designer / Illustrator",
    "Example Press",
    "2023–2024",
    "commercial graphics",
    "visual concepts",
    "Product Designer",
    "Kept Employer",
    "2020–2022",
    "product-design perspective",
  ];
  let cursor = -1;
  for (const fact of order) {
    const at = text.indexOf(fact, cursor + 1);
    assert.ok(at > cursor, `${id} is missing “${fact}” in reading order`);
    cursor = at;
  }
  assert.equal(mapped.unplaced.some((fact) => fact.kind === "job" || fact.kind === "bullet"), false);
  assertPackedExperience(mapped.snapshot, id);
  const movedEducation = layoutBoxes(mapped.snapshot).find((box) => box.section === "education" && !/EDUCATION/i.test(box.text));
  assert.ok(movedEducation && originalEducation && movedEducation.top < Number(originalEducation.top), `${id} did not move later sections up`);
  const editorPages = generatedFabricPages(mapped.snapshot);
  const editorText = editorPages
    .flatMap((page) => ((page as { objects?: Array<{ text?: string; visible?: boolean }> }).objects || []).map((obj) => (obj.visible === false ? "" : obj.text || "")))
    .join("\n");
  assert.match(editorText, /Product Designer/);
  assert.match(editorText, /Kept Employer/);
  assert.match(editorText, /2020–2022/);
  assert.match(editorText, /product-design perspective/);
}

const crowded = emptyResumeProfile();
crowded.fullName = "Alex Rivera";
crowded.headline = "Illustrator";
crowded.summary = "A short summary.";
crowded.jobs = Array.from({ length: 8 }, (_, index) => ({
  id: `crowd-${index}`,
  title: `Role ${index + 1}`,
  organization: `Employer ${index + 1}`,
  dates: `201${index} – 202${index}`,
  bullets: Array.from({ length: 6 }, (_, bullet) => `Bullet ${index + 1}.${bullet + 1} describes the work in full.`),
}));
for (const id of PLACEMENT_DESIGN_IDS) {
  const mapped = mapGeneratedResume(readTemplate(id), id, crowded, defaultSelection(crowded, id));
  const pages = generatedFabricPages(mapped.snapshot);
  assert.ok(pages.length > 1, `${id} keeps eight jobs on one page`);
  const text = snapshotText(mapped.snapshot);
  for (const job of crowded.jobs) {
    assert.match(text, new RegExp(`Role ${job.title.slice(5)}`));
    assert.match(text, new RegExp(job.organization));
    assert.match(text, new RegExp(job.dates.replace(/[–]/g, "–")));
    for (const bullet of job.bullets) assert.match(text, new RegExp(bullet.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  assertPackedExperience(mapped.snapshot, `${id} continuation`);
  const pageTexts = pages.map((page) =>
    ((page as { objects?: Array<{ text?: string; visible?: boolean }> }).objects || [])
      .filter((obj) => obj.visible !== false && obj.text)
      .map((obj) => obj.text)
      .join("\n")
  );
  assert.match(pageTexts[1] || "", /EXPERIENCE/);
  assert.match(pageTexts[1] || "", /Role [3-8]/);
}

const graphicSnapshot = mapGeneratedResume(readTemplate("t103"), "t103", columnProfile, staleSelection).snapshot;
const readingOrder = layoutBoxes(graphicSnapshot).sort((a, b) => a.page - b.page || a.top - b.top || a.left - b.left);
const textPdf = new jsPDF({ unit: "pt", format: [794, 1123] });
let textY = 28;
let textPage = 0;
for (const box of readingOrder) {
  if (box.page !== textPage || textY > 1090) {
    textPdf.addPage([794, 1123]);
    textPage = box.page;
    textY = 28;
  }
  textPdf.text(box.text.replace(/\s+/g, " "), 36, textY, { maxWidth: 720 });
  textY += 16;
}
const textBytes = new Uint8Array(textPdf.output("arraybuffer"));

async function extractedPdfText(data: Uint8Array): Promise<string> {
  const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as {
    getDocument: (src: { data: Uint8Array; disableWorker: boolean; isEvalSupported: boolean }) => { promise: Promise<{ numPages: number; getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: Array<{ str?: string; transform?: number[] }> }> }> }> };
  };
  const doc = await pdfjs.getDocument({ data, disableWorker: true, isEvalSupported: false }).promise;
  const lines: string[] = [];
  for (let index = 1; index <= doc.numPages; index += 1) {
    const content = await (await doc.getPage(index)).getTextContent();
    const items = content.items.flatMap((item) => {
      const y = item.transform?.[5];
      if (!item.str || typeof y !== "number") return [];
      return [{ str: item.str, y, x: item.transform?.[4] || 0 }];
    });
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    let currentY = Number.POSITIVE_INFINITY;
    let buffer = "";
    for (const item of items) {
      if (currentY - item.y > 2) {
        if (buffer.trim()) lines.push(buffer.trim());
        buffer = item.str;
        currentY = item.y;
      } else buffer += item.str;
    }
    if (buffer.trim()) lines.push(buffer.trim());
  }
  return lines.join("\n");
}

const imageBlob = buildPDFFromPages([
  {
    dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    width: 794,
    height: 1123,
  },
]);

extractedPdfText(textBytes)
  .then(async (extracted) => {
    let extractedCursor = -1;
    for (const fact of ["Creative & Marketing Manager", "Northwind Studio", "2024 - Present", "Graphic Designer / Illustrator", "Example Press", "2023–2024", "Product Designer", "Kept Employer", "2020–2022", "product-design perspective"]) {
      const at = extracted.indexOf(fact, extractedCursor + 1);
      assert.ok(at > extractedCursor, `extracted PDF text is missing “${fact}” in reading order`);
      extractedCursor = at;
    }
    const imageExtracted = await extractedPdfText(new Uint8Array(await imageBlob.arrayBuffer()));
    assert.equal(imageExtracted.includes("Product Designer"), false);
    assert.equal(imageExtracted.includes("Northwind Studio"), false);
    console.log("mapGeneratedResume.verify: ok");
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
