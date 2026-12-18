/**
 * Pagination and selectable PDF proof for Institution Projects.
 * Run: npx --yes tsx src/lib/institutionProjects/layout.verify.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { applyCropToBlock } from "./cropCommit";
import { mergeUploadedAssets } from "./imageAssets";
import { cappedImageMm, fittedImageMm, imageFrameLimits } from "./imageFit";
import { exportReportPdfBytes } from "./exportPdf";
import { DEFAULT_PAGE_CHROME, borderFrames, guideLines, pageChromeForEdit, pageChromeForToggle, pageChromePayload, resolvePageChrome, sanitizePageChrome, sanitizePageChromeSettings } from "./pageChrome";
import { blockSpansPages, clampBox, clampCrop, layoutReport, listMarker, placedTextFits, pointerToPageMm, sourceTextOfBlock } from "./layout";
import { addBlankPageAfter, deleteReportPage, duplicateReportPage, insertReportBlock } from "./pageActions";
import { pixabayImageUrl } from "./pixabay";
import { cropFractionsFromRects, cropFrameFromRects, croppedSourceScale } from "@/lib/selection/session";
import { createReportFromTemplate } from "./templates";
import { A4_MM, DEFAULT_MARGINS_MM, emptyCover, newBlockId, type InstitutionReport, type ReportBlock } from "./types";

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function compact(value: string): string {
  return value.replace(/\s+/g, "");
}

function words(value: string): string[] {
  return value.split(/\s+/).filter(Boolean);
}

function sampleReport(): { report: InstitutionReport; marker: string } {
  const marker = "FICTIONALMARKERALPHA";
  const sentence =
    "The riverside campus study followed ordinary classroom practice and recorded only fictional observations for this sample report.";
  const blocks: ReportBlock[] = [
    {
      id: "intro-heading",
      kind: "heading",
      text: "1. Introduction",
      level: 1,
    },
  ];
  for (let index = 0; index < 320; index += 1) {
    const token = index === 17 ? ` ${marker}` : "";
    blocks.push({
      id: `para-${index}`,
      kind: "paragraph",
      text: `${sentence} Section ${index + 1} repeats the method with a new sample notebook, a new chart, and a short discussion of what the fictional students observed.${token}`,
      align: "left",
      fontSizePt: 11,
    });
  }
  blocks.push({ id: "break-1", kind: "pageBreak", text: "" });
  blocks.push({
    id: "after-break",
    kind: "heading",
    text: "4. Findings after the manual break",
    level: 1,
  });
  blocks.push({
    id: "list-1",
    kind: "list",
    text: "First fictional finding about attendance\nSecond fictional finding about lab notes\nThird fictional finding about the supervisor review",
    listKind: "number",
  });
  blocks.push({
    id: "image-1",
    kind: "image",
    text: "",
    image: { src: TINY_PNG, storagePath: null, widthMm: 80, heightMm: 40, alt: "Fictional chart" },
  });
  blocks.push({
    id: "closing",
    kind: "paragraph",
    text: "The closing paragraph stays available for search after the chart and must not be dropped or repeated.",
    underline: true,
  });
  const report: InstitutionReport = {
    title: "Fictional campus study",
    pageSize: "A4",
    marginsMm: { ...DEFAULT_MARGINS_MM },
    cover: {
      ...emptyCover(),
      institution: "Northwind College",
      projectTitle: "Fictional campus study",
      studentName: "Amina Rao",
      studentId: "NC-2048",
      course: "BSc Environmental Science",
      department: "Department of Science",
      supervisor: "Dr Lila Sen",
      academicYear: "2026-2027",
      logoSrc: TINY_PNG,
    },
    blocks,
  };
  return { report, marker };
}

function assertInside(report: InstitutionReport, label: string) {
  const layout = layoutReport(report);
  const contentRight = layout.pageWidthMm - report.marginsMm.right;
  const contentBottom = layout.pageHeightMm - report.marginsMm.bottom;
  for (const page of layout.pages) {
    for (const image of page.images) {
      if (image.blockId === "cover-logo") continue;
      assert.ok(image.x >= report.marginsMm.left - 0.2, `${label} image left`);
      assert.ok(image.x + image.widthMm <= contentRight + 0.2, `${label} image right`);
      assert.ok(image.y >= report.marginsMm.top - 0.2, `${label} image top`);
      assert.ok(image.y + image.heightMm <= contentBottom + 0.2, `${label} image bottom`);
    }
    for (const line of page.lines) {
      if (line.blockId === "page-number" || line.blockId === "cover") continue;
      assert.ok(line.x >= report.marginsMm.left - 0.6, `${label} line left ${line.text}`);
      assert.ok(line.x + line.widthMm <= contentRight + 0.6, `${label} line right ${line.text}`);
    }
  }
  return layout;
}

const { report, marker } = sampleReport();
const layout = assertInside(report, "default");
const bodyPages = layout.pages.filter((page) => page.kind === "body");
assert.ok(bodyPages.length >= 20, `expected at least 20 body pages, got ${bodyPages.length}`);

for (const block of report.blocks) {
  if (block.kind === "pageBreak" || block.kind === "image") continue;
  const laid = compact(sourceTextOfBlock(layout, block.id));
  assert.equal(laid, compact(block.text), `missing or duplicated text in ${block.id}`);
  assert.deepEqual(
    words(layout.pages.flatMap((page) => page.lines).filter((line) => line.blockId === block.id).map((line) => line.sourceText).join(" ")),
    words(block.text),
    `word order changed in ${block.id}`
  );
}

const breakPage = layout.pages.find((page) => page.lines.some((line) => line.blockId === "after-break"));
assert.ok(breakPage, "manual page break heading missing");
const headingLine = breakPage!.lines.find((line) => line.blockId === "after-break");
assert.ok(headingLine && headingLine.y < report.marginsMm.top + 12, "heading after a page break should start near the top");
assert.equal(breakPage!.lines.some((line) => line.blockId === "para-319"), false);

function letters(value: string): string {
  return value.replace(/\s+/g, "");
}

function reportLetters(value: InstitutionReport): string {
  return letters(value.blocks.filter((block) => block.kind !== "pageBreak" && block.kind !== "image").map((block) => block.text).join(""));
}

function actionReport(): InstitutionReport {
  const sentence = "The fictional garden trial recorded rainfall, soil notes, and one careful observation from each student in the group.";
  return {
    title: "Fictional page actions",
    pageSize: "A4",
    marginsMm: { ...DEFAULT_MARGINS_MM },
    cover: { ...emptyCover(), institution: "Northwind College", projectTitle: "Fictional page actions", studentName: "Amina Rao" },
    blocks: [
      { id: "span", kind: "paragraph", text: Array.from({ length: 40 }, () => sentence).join(" ") },
      {
        id: "items",
        kind: "list",
        listKind: "number",
        text: ["First fictional finding", "Second fictional finding", "Third fictional finding", "Fourth fictional finding", "Fifth fictional finding", "Sixth fictional finding"].join("\n"),
      },
      { id: "chart", kind: "image", text: "", image: { src: TINY_PNG, storagePath: null, widthMm: 40, heightMm: 20, alt: "Fictional chart" } },
      { id: "close", kind: "paragraph", text: "The closing paragraph must stay once." },
    ],
  };
}

function blankAt(value: InstitutionReport, pageIndex: number): boolean {
  const page = layoutReport(value).pages[pageIndex];
  return Boolean(page && page.placedBlockIds.length === 0 && page.images.length === 0);
}

const actions = actionReport();
const actionLayout = layoutReport(actions);
const added = addBlankPageAfter(actions, 1);
assert.ok(added, "add page should succeed");
assert.equal(layoutReport(added!).pages.length, actionLayout.pages.length + 1, "add page should insert one page");
assert.ok(blankAt(added!, 2), "the inserted page should be blank");
assert.equal(reportLetters(added!), reportLetters(actions), "add page should keep every letter");

const addedCover = addBlankPageAfter(actions, 0);
assert.ok(addedCover && blankAt(addedCover, 1), "adding after the cover should leave a blank first body page");
assert.equal(reportLetters(addedCover!), reportLetters(actions), "cover add should keep the body text");

const copied = duplicateReportPage(actions, 1);
assert.ok(copied, "duplicate page should succeed");
const copiedLayout = layoutReport(copied!);
const originalPageText = letters(actionLayout.pages[1]!.lines.filter((line) => line.blockId !== "page-number").map((line) => line.sourceText).join(""));
const duplicatePageText = letters(copiedLayout.pages[2]!.lines.filter((line) => line.blockId !== "page-number").map((line) => line.sourceText).join(""));
assert.equal(duplicatePageText, originalPageText, "duplicate should copy only the selected page");
assert.ok(copiedLayout.pages.length >= actionLayout.pages.length + 1, "duplicate should add a page");
const hiddenCover = deleteReportPage(actions, 0);
assert.ok(hiddenCover?.coverHidden, "the original cover can be hidden");
assert.equal(hiddenCover?.cover.institution, actions.cover.institution, "hiding the cover keeps its fields");
assert.equal(layoutReport(hiddenCover!).pages.some((page) => page.kind === "cover"), false, "a hidden cover leaves the document");
assert.equal(reportLetters(hiddenCover!), reportLetters(actions), "hiding the cover keeps the body text");

const firstBody = deleteReportPage(actions, 1);
assert.ok(firstBody, "the first body page can be deleted");
assert.equal(reportLetters(firstBody!).includes(reportLetters(actions)), false, "deleting the first body page removes some of its text");
assert.ok(reportLetters(firstBody!).length > 0, "deleting the first body page keeps the remaining text");

const coverCopy = duplicateReportPage(actions, 0);
assert.ok(coverCopy, "the cover can be duplicated");
const editedCopy: InstitutionReport = {
  ...coverCopy!,
  blocks: coverCopy!.blocks.map((block) => (block.kind === "coverPage" && block.cover ? { ...block, cover: { ...block.cover, institution: "Copy College" } } : block)),
};
const coverPages = layoutReport(editedCopy).pages.filter((page) => page.kind === "cover");
assert.equal(coverPages.length, 2, "a duplicated cover is its own page");
const coverText = coverPages.map((page) => page.lines.map((line) => line.sourceText).join(" "));
assert.ok(coverText.some((text) => text.includes("Northwind College")), "the original cover stays unchanged");
assert.ok(coverText.some((text) => text.includes("Copy College")), "the copied cover can change on its own");
assert.equal(editedCopy.cover.institution, "Northwind College", "editing a copied cover does not change the stored original");

const leadingBlank = addBlankPageAfter(actions, 0);
assert.ok(leadingBlank, "a blank page can be added after the cover");
const leadingLayout = layoutReport(leadingBlank!);
const leadingIndex = leadingLayout.pages.findIndex((page, index) => index > 0 && page.placedBlockIds.length === 0 && page.images.length === 0);
assert.ok(leadingIndex > 0, "the blank page after the cover should be visible");
const restoredLeading = deleteReportPage(leadingBlank!, leadingIndex);
assert.ok(restoredLeading, "a leading blank page can be deleted");
assert.equal(layoutReport(restoredLeading!).pages.length, actionLayout.pages.length, "deleting the leading blank page restores the page count");
assert.equal(reportLetters(restoredLeading!), reportLetters(actions), "deleting the leading blank page keeps the text");

const lone: InstitutionReport = {
  ...actions,
  coverHidden: true,
  blocks: [{ id: "only", kind: "paragraph", text: "ONLYTHISPAGE stays until that page is deleted." }],
};
const lonePage = layoutReport(lone).pages.findIndex((page) => page.lines.some((line) => line.sourceText.includes("ONLYTHISPAGE")));
const emptied = deleteReportPage(lone, lonePage);
assert.ok(emptied, "the last page can be deleted");
assert.equal(reportLetters(emptied!).includes("ONLYTHISPAGE"), false, "the last page's text is removed");
assert.ok(layoutReport(emptied!).pages.length >= 1, "deleting the last page keeps a page");
assert.ok(emptied!.blocks.some((block) => block.kind === "paragraph"), "the remaining page has an editable paragraph");

const removed = deleteReportPage(added!, 2);
assert.ok(removed, "a blank page can be deleted");
assert.equal(layoutReport(removed!).pages.length, actionLayout.pages.length, "deleting the blank page restores the page count");
assert.equal(reportLetters(removed!), reportLetters(actions), "deleting a blank page keeps the text");

const separated: InstitutionReport = {
  ...actions,
  blocks: [
    { id: "head", kind: "paragraph", text: "KEEPHEAD stays on the opening report page." },
    { id: "break-a", kind: "pageBreak", text: "" },
    { id: "middle", kind: "paragraph", text: "DELETEMEPAGE belongs on the middle page." },
    { id: "break-b", kind: "pageBreak", text: "" },
    { id: "tail", kind: "paragraph", text: "KEEPMELATER stays on the following page." },
    { id: "list", kind: "list", listKind: "number", text: "Alpha item\nBeta item\nGamma item" },
    { id: "chart", kind: "image", text: "", image: { src: TINY_PNG, storagePath: null, widthMm: 40, heightMm: 20, alt: "Fictional chart" } },
  ],
};
const separatedLayout = layoutReport(separated);
const middlePage = separatedLayout.pages.findIndex((page) => page.placedBlockIds.includes("middle"));
assert.ok(middlePage >= 2, "the middle page should be deletable");
const dropped = deleteReportPage(separated, middlePage);
assert.ok(dropped, "a later page can be deleted");
const droppedLetters = reportLetters(dropped!);
assert.ok(droppedLetters.includes("KEEPHEAD"), "text on an earlier page stays");
assert.ok(!droppedLetters.includes("DELETEMEPAGE"), "text on the deleted page is removed");
assert.ok(droppedLetters.includes("KEEPMELATER"), "text on a later page stays");
assert.ok(droppedLetters.includes("Alphaitem") && droppedLetters.includes("Gammaitem"), "a later list stays intact");
assert.ok(dropped!.blocks.some((block) => block.kind === "image"), "a later image stays");
const droppedList = layoutReport(dropped!).pages.flatMap((page) => page.lines).filter((line) => line.text.startsWith("1. ") || line.text.startsWith("2. ") || line.text.startsWith("3. "));
assert.equal(droppedList.length, 3, "the remaining list keeps consecutive numbers");

const spanning: InstitutionReport = {
  ...actions,
  blocks: [{ id: "span", kind: "paragraph", text: `KEEPHEAD ${"alpha ".repeat(1100)} DELETETAIL ${"beta ".repeat(80)}` }],
};
const spanningLayout = layoutReport(spanning);
const tailPage = spanningLayout.pages.findIndex((page) => page.lines.some((line) => line.sourceText.includes("DELETETAIL")));
assert.ok(tailPage >= 2, "the tail should land on a later page");
const trimmed = deleteReportPage(spanning, tailPage);
assert.ok(trimmed, "a spanned page can be deleted");
const trimmedLetters = reportLetters(trimmed!);
assert.ok(trimmedLetters.includes("KEEPHEAD"), "the start of a spanned paragraph stays");
assert.ok(!trimmedLetters.includes("DELETETAIL"), "the deleted part of a spanned paragraph is removed");

const shortPage: InstitutionReport = {
  ...actions,
  blocks: [
    { id: "lead", kind: "paragraph", text: "SHORTPAGE stays on its own page." },
    { id: "tall-chart", kind: "image", text: "", image: { src: TINY_PNG, storagePath: null, widthMm: 40, heightMm: 400, alt: "Tall fictional chart" } },
  ],
};
const shortLayout = layoutReport(shortPage);
assert.equal(shortLayout.pages[1]!.images.length, 0, "a tall image should move to the following page");
assert.equal(shortPage.blocks.find((block) => block.id === "tall-chart")?.image?.heightMm, 400, "layout leaves a saved image's stored size unchanged");
const shortCopy = duplicateReportPage(shortPage, 1);
assert.ok(shortCopy, "a short page should duplicate");
const shortCopyLayout = layoutReport(shortCopy!);
assert.ok(shortCopyLayout.pages[2]!.lines.some((line) => line.sourceText.includes("SHORTPAGE")), "the duplicate should keep the short page text");
assert.equal(shortCopyLayout.pages[2]!.images.length, 0, "the duplicate should not take the following image");
assert.equal(shortCopy!.blocks.filter((block) => block.kind === "image").length, 1, "the following image should stay once");

const listText = Array.from({ length: 90 }, (_, index) => `Kept item ${String(index + 1).padStart(2, "0")}`).join("\n");
const longList: InstitutionReport = { ...actions, blocks: [{ id: "long-list", kind: "list" as const, listKind: "number" as const, text: listText }] };
const longLayout = layoutReport(longList);
const listMiddle = longLayout.pages.findIndex((page, index) => index >= 2 && page.lines.some((line) => line.blockId === "long-list"));
assert.ok(listMiddle >= 2, "a long list should reach a deletable page");
const removedItem = longLayout.pages[listMiddle]!.lines.find((line) => line.sourceText.startsWith("Kept item"))!.sourceText;
const earlierItem = longLayout.pages[1]!.lines.find((line) => line.sourceText.startsWith("Kept item"))!.sourceText;
const laterLine = longLayout.pages[listMiddle + 1]?.lines.find((line) => /^\d+\. Kept item/.test(line.text));
const deletedList = deleteReportPage(longList, listMiddle);
assert.ok(deletedList, "a page in a long list should delete");
const deletedListLetters = reportLetters(deletedList!);
assert.ok(deletedListLetters.includes(letters(earlierItem)), "an earlier list item stays");
assert.ok(!deletedListLetters.includes(letters(removedItem)), "a list item on the deleted page is removed");
if (laterLine) {
  const laterItem = laterLine.sourceText;
  const laterNumber = laterLine.text.slice(0, laterLine.text.indexOf("."));
  assert.ok(deletedListLetters.includes(letters(laterItem)), "a later list item stays");
  const renumbered = layoutReport(deletedList!);
  assert.ok(renumbered.pages.some((page) => page.lines.some((line) => line.text.startsWith(`${laterNumber}. `))), "a later list item keeps its number");
}

const numbered = layoutReport({
  ...actions,
  blocks: [{ id: newBlockId(), kind: "list", listKind: "number", listStart: 4, text: "Fourth kept item\nFifth kept item" }],
});
assert.ok(numbered.pages[1]!.lines.some((line) => line.text.startsWith("4. ")), "a saved list start should keep its number");
assert.ok(numbered.pages[1]!.lines.some((line) => line.text.startsWith("5. ")), "the next list item should follow the saved start");

const trailingList = layoutReport({
  ...actions,
  blocks: [{ id: "trail", kind: "list", listKind: "bullet", text: "Alpha\n" }],
});
const trailLines = trailingList.pages.flatMap((page) => page.lines).filter((line) => line.blockId === "trail");
assert.equal(trailLines.length, 2, "Enter keeps a blank list item");
assert.equal(trailLines[0]?.text, "• Alpha");
assert.equal(trailLines[0]?.sourceText, "Alpha");
assert.equal(trailLines[1]?.text, "• ");
assert.equal(trailLines[1]?.sourceText, "");
assert.equal(listMarker("• Alpha", "Alpha"), "• ");
assert.equal(listMarker("• ", ""), "• ");
assert.equal(listMarker("Alpha", "Alpha"), "", "plain text is not given a list marker");
const trailingNumber = layoutReport({
  ...actions,
  blocks: [{ id: "trail-number", kind: "list", listKind: "number", listStart: 4, text: "Fourth\n" }],
});
const trailNumbers = trailingNumber.pages.flatMap((page) => page.lines).filter((line) => line.blockId === "trail-number");
assert.equal(trailNumbers[0]?.text, "4. Fourth");
assert.equal(trailNumbers[1]?.text, "5. ");
assert.equal(listMarker("4. Fourth", "Fourth"), "4. ");
assert.equal(listMarker("5. ", ""), "5. ");

const wide = layoutReport({ ...report, marginsMm: { top: 32, right: 32, bottom: 32, left: 32 } });
assert.ok(wide.pages.length > layout.pages.length, "larger margins should add pages");
assertInside({ ...report, marginsMm: { top: 32, right: 32, bottom: 32, left: 32 } }, "wide");

function verifyBlankAndTemplates() {
  const blank = createReportFromTemplate("blank");
  assert.equal(blank.title, "Untitled project");
  assert.equal(blank.coverHidden, true);
  assert.equal(blank.cover.projectTitle, "");
  assert.equal(blank.blocks.length, 1);
  assert.equal(blank.blocks[0]?.kind, "heading");
  assert.equal(blank.blocks[0]?.level, 1);
  assert.equal(blank.blocks[0]?.text, "New project");
  assert.equal(blank.blocks[0]?.fontSizePt, 22);
  assert.equal(blank.blocks[0]?.bold, true);
  assert.equal(blank.blocks[0]?.align, "left");
  const blankLayout = layoutReport(blank);
  assert.equal(blankLayout.pages.length, 1, "a new blank project is one page");
  assert.equal(blankLayout.pages[0]?.kind, "body");
  assert.equal(blankLayout.pages[0]?.rules.length, 0, "a blank page has no cover rules");
  const titleLine = blankLayout.pages[0]?.lines.find((line) => line.text.includes("New project"));
  assert.equal(titleLine?.fontSizePt, 22, "the default title is 22pt");
  assert.equal(titleLine?.fontStyle, "bold", "the default title is bold");
  const blankPainted = blankLayout.pages.flatMap((page) => page.lines).map((line) => line.text).join("\n");
  for (const label of ["Institution", "Project Report", "Student name", "Supervisor", "Student ID", "Course", "Department", "Academic year", "Untitled project"]) {
    assert.equal(blankPainted.includes(label), false, `blank page must not paint ${label}`);
  }
  assert.ok(blankPainted.includes("New project"), "a blank page shows the editable title");
  assert.ok(blankPainted.includes("Page 1"), "a blank page keeps the page number");
  const blankPdf = Buffer.from(exportReportPdfBytes(blank)).toString("latin1");
  assert.equal(blankPdf.includes("Project Report"), false, "a blank pdf must not contain the cover subtitle");
  assert.equal(blankPdf.includes("Untitled project"), false, "the header title must not be written into a blank pdf");
  assert.ok(blankPdf.includes("New project"), "the default title is included in the pdf");
  const afterTitle = insertReportBlock(blank, 0, { id: "body-added", kind: "paragraph", text: "Body text", align: "left", fontSizePt: 11 }, blank.blocks[0]?.id || null);
  assert.deepEqual(afterTitle.blocks.map((block) => block.text), ["New project", "Body text"], "a selected title inserts the next block after it");
  const atPageEnd = insertReportBlock(blank, 0, { id: "end-added", kind: "heading", text: "Heading 2", level: 2, bold: true, fontSizePt: 14 }, null);
  assert.equal(atPageEnd.blocks.at(-1)?.text, "Heading 2", "an empty selection inserts at the end of the page");
  const sizes = layoutReport({
    title: "Heading sizes",
    pageSize: "A4",
    marginsMm: { ...DEFAULT_MARGINS_MM },
    cover: emptyCover(),
    coverHidden: true,
    blocks: [
      { id: "h1", kind: "heading", text: "Heading 1", level: 1 },
      { id: "h2", kind: "heading", text: "Heading 2", level: 2 },
      { id: "h3", kind: "heading", text: "Heading 3", level: 3 },
      { id: "legacy", kind: "heading", text: "Legacy heading" },
      { id: "body", kind: "paragraph", text: "Body text", fontSizePt: 11 },
    ],
  });
  const sizeOf = (text: string) => sizes.pages.flatMap((page) => page.lines).find((line) => line.text === text);
  assert.equal(sizeOf("Heading 1")?.fontSizePt, 16);
  assert.equal(sizeOf("Heading 2")?.fontSizePt, 14);
  assert.equal(sizeOf("Heading 3")?.fontSizePt, 12);
  assert.equal(sizeOf("Heading 3")?.fontStyle, "bold");
  assert.equal(sizeOf("Legacy heading")?.fontSizePt, 16, "a saved heading without a level stays 16pt");
  assert.equal(sizeOf("Body text")?.fontSizePt, 11);
  const long = Array.from({ length: 220 }, () => "Fictional observation sentence for pagination.").join(" ");
  const spanning: InstitutionReport = {
    title: "Spanning",
    pageSize: "A4",
    marginsMm: { ...DEFAULT_MARGINS_MM },
    cover: emptyCover(),
    coverHidden: true,
    blocks: [{ id: "long", kind: "paragraph", text: long, fontSizePt: 11 }],
  };
  assert.ok(layoutReport(spanning).pages.length > 1, "the fixture paragraph spans pages");
  const splitInsert = insertReportBlock(spanning, 0, { id: "added", kind: "paragraph", text: "Inserted heading line", fontSizePt: 11 }, null);
  const addedAt = splitInsert.blocks.findIndex((block) => block.id === "added");
  assert.ok(addedAt > 0 && addedAt < splitInsert.blocks.length - 1, "a full page inserts before the text that continues");
  assert.equal(splitInsert.blocks.filter((block) => block.id !== "added").map((block) => block.text).join(""), long);
  const wholeBlock = insertReportBlock(spanning, 0, { id: "after-all", kind: "paragraph", text: "After the paragraph", fontSizePt: 11 }, "long");
  assert.deepEqual(wholeBlock.blocks.map((block) => block.id), ["long", "after-all"]);
  assert.equal(pixabayImageUrl("https://cdn.pixabay.com/photo/example.jpg")?.hostname, "cdn.pixabay.com");
  assert.equal(pixabayImageUrl("https://pixabay.com/get/example.jpg")?.hostname, "pixabay.com");
  assert.equal(pixabayImageUrl("https://example.com/a.jpg"), null);
  assert.equal(pixabayImageUrl("http://cdn.pixabay.com/a.jpg"), null);
  assert.equal(pixabayImageUrl("https://user:pass@cdn.pixabay.com/a.jpg"), null);
  for (const id of ["college-project", "academic-assignment", "laboratory-record", "research-report", "internship-report"]) {
    const laid = layoutReport(createReportFromTemplate(id));
    assert.equal(laid.pages[0]?.kind, "cover", `${id} keeps its cover`);
    assert.ok(laid.pages[0]?.rules.length, `${id} keeps its cover rules`);
    assert.ok(laid.pages[0]?.lines.some((line) => line.text.includes("Project Report")), `${id} keeps the cover subtitle`);
  }
}

verifyBlankAndTemplates();

function verifyFormatting() {
  const styled: InstitutionReport = {
    title: "Styled fictional report",
    pageSize: "A4",
    marginsMm: { ...DEFAULT_MARGINS_MM },
    cover: {
      ...emptyCover(),
      institution: "Northwind College",
      projectTitle: "",
      studentName: "Amina Rao",
      course: "Do not save this placeholder",
      omittedFields: ["course"],
      fieldStyles: { institution: { color: "#112233", fontFamily: "times" } },
      extraRows: [{ id: "extra-1", after: "studentName", text: "Fictional extra row" }],
    },
    blocks: [
      {
        id: "styled",
        kind: "paragraph",
        text: "Colored spacing sample",
        color: "#123456",
        letterSpacingMm: 0.2,
        lineSpacing: 1.8,
        opacity: 0.5,
        fontFamily: "courier",
        bold: true,
        italic: true,
      },
    ],
  };
  const laid = layoutReport(styled);
  const cover = laid.pages[0]!;
  assert.equal(cover.lines.some((line) => line.text.includes("Course")), false, "an omitted cover field stays off the page");
  assert.equal(cover.lines.some((line) => line.coverValue === "Do not save this placeholder"), false, "an omitted cover value is not painted");
  const extra = cover.lines.find((line) => line.text.includes("Fictional extra row"));
  assert.ok(extra, "a duplicated cover row is painted");
  assert.equal(extra?.selectKey, "extra:cover:extra-1");
  assert.equal(extra?.coverValue, "Fictional extra row");
  const institution = cover.lines.find((line) => line.coverField === "institution");
  assert.equal(institution?.color, "#112233");
  assert.equal(institution?.fontFamily, "times");
  const title = cover.lines.find((line) => line.coverField === "projectTitle");
  assert.equal(title?.coverValue, "", "an empty project title is not replaced by the report title in stored cover text");
  assert.ok(title?.text.includes("Styled fictional report"), "an empty project title still displays the report title");
  const body = laid.pages.flatMap((page) => page.lines).find((line) => line.sourceText === "Colored spacing sample");
  assert.ok(body, "styled body text is laid out");
  assert.equal(body?.color, "#123456");
  assert.equal(body?.fontFamily, "courier");
  assert.equal(body?.fontStyle, "bolditalic");
  assert.equal(body?.charSpaceMm, 0.2);
  assert.equal(body?.lineSpacing, 1.8);
  assert.equal(body?.opacity, 0.5);
  const justified = layoutReport({
    ...styled,
    blocks: [{ id: "justified", kind: "paragraph", text: "One two three four five six seven eight nine ten eleven twelve thirteen", align: "justify", letterSpacingMm: 2 }],
  });
  const justifiedLine = justified.pages.flatMap((page) => page.lines).find((line) => line.blockId === "justified");
  assert.ok(justifiedLine);
  assert.notEqual(justifiedLine?.charSpaceMm, 2, "justify keeps its own spacing instead of manual letter spacing");
  const untouched = layoutReport({
    title: "Plain",
    pageSize: "A4",
    marginsMm: { ...DEFAULT_MARGINS_MM },
    cover: emptyCover(),
    blocks: [{ id: "plain", kind: "paragraph", text: "Plain fictional sentence.", fontSizePt: 11 }],
  });
  const plainLine = untouched.pages.flatMap((page) => page.lines).find((line) => line.blockId === "plain");
  assert.equal(plainLine?.color, undefined, "missing color keeps the original text color");
  assert.equal(plainLine?.opacity, undefined, "missing opacity keeps the original text");
  assert.equal(plainLine?.charSpaceMm, 0, "missing letter spacing adds no tracking");
  assert.equal(plainLine?.lineSpacing, 1.35, "missing line spacing keeps the original line height");
  assert.equal(plainLine?.fontFamily, "helvetica");
  return styled;
}

const styledReport = verifyFormatting();

function shortReport(blocks: ReportBlock[]): InstitutionReport {
  return {
    title: "Placement sample",
    pageSize: "A4",
    marginsMm: { ...DEFAULT_MARGINS_MM },
    coverHidden: true,
    cover: emptyCover(),
    blocks,
  };
}

function verifyPlacement() {
  const plain = shortReport([
    { id: "move", kind: "paragraph", text: "Move this short note." },
    { id: "keep", kind: "paragraph", text: "This paragraph stays in the original flow." },
    { id: "shot", kind: "image", text: "", image: { src: TINY_PNG, storagePath: null, widthMm: 40, heightMm: 20, alt: "Fictional photo" } },
  ]);
  const before = layoutReport(plain);
  const keptBefore = before.pages[0].lines.find((line) => line.blockId === "keep");
  const imageBefore = before.pages.flatMap((page) => page.images).find((image) => image.blockId === "shot");
  assert.ok(keptBefore);
  assert.ok(imageBefore);
  assert.equal(imageBefore.positioned, undefined);
  assert.equal(before.pages.every((page) => page.overlays.length === 0), true, "legacy documents have no positioned objects");

  const moved = shortReport(plain.blocks.map((block) => {
    if (block.id === "move") return { ...block, placement: { pageIndex: 0, xMm: 30, yMm: 40, widthMm: 70 } };
    if (block.id === "shot" && block.image) {
      return { ...block, placement: { pageIndex: 0, xMm: 12, yMm: 18 }, image: { ...block.image, crop: { x: 0.25, y: 0.1, width: 0.5, height: 0.4 } } };
    }
    return block;
  }));
  const after = layoutReport(moved);
  const keptAfter = after.pages[0].lines.find((line) => line.blockId === "keep");
  assert.equal(keptAfter?.x, keptBefore.x, "a placed block must not move an unrelated paragraph");
  assert.equal(keptAfter?.y, keptBefore.y, "flow reservation keeps the following gap");
  const placedLine = after.pages.flatMap((page) => page.lines).find((line) => line.blockId === "move" && line.positioned);
  assert.ok(placedLine);
  assert.ok(Math.abs(placedLine.x - 30) < 0.2);
  assert.ok(Math.abs(placedLine.y - (40 + placedLine.fontSizePt * (25.4 / 72))) < 0.2);
  const placedImage = after.pages.flatMap((page) => page.images).find((image) => image.blockId === "shot" && image.positioned);
  assert.ok(placedImage);
  assert.equal(placedImage.x, 12);
  assert.equal(placedImage.y, 18);
  assert.deepEqual(placedImage.crop, { x: 0.25, y: 0.1, width: 0.5, height: 0.4 });
  const overlayKinds = after.pages[0].overlays.map((item) => item.kind);
  assert.deepEqual(overlayKinds, ["line", "image"], "positioned objects paint after flowing content, later blocks above earlier ones");

  const zoomed = pointerToPageMm(105, 148.5, { left: 0, top: 0, width: 210, height: 297 });
  const half = pointerToPageMm(52.5, 74.25, { left: 0, top: 0, width: 105, height: 148.5 });
  assert.ok(Math.abs(zoomed.xMm - 105) < 0.01 && Math.abs(half.xMm - 105) < 0.01, "pointer conversion stays in millimetres at two zoom levels");
  assert.ok(Math.abs(zoomed.yMm - 148.5) < 0.01 && Math.abs(half.yMm - 148.5) < 0.01);

  const clamped = clampBox({ x: -20, y: 290, width: 300, height: 40 });
  assert.ok(clamped.x >= 0 && clamped.y >= 0 && clamped.x + clamped.width <= 210 && clamped.y + clamped.height <= 297);
  assert.deepEqual(clampCrop({ x: -1, y: 2, width: 3, height: 0.01 }), { x: 0, y: 0.95, width: 1, height: 0.05 });

  const longText = Array.from({ length: 220 }, () => "Fictional observation sentence for pagination.").join(" ");
  const spanning = shortReport([{ id: "long", kind: "paragraph", text: longText }]);
  const spanned = layoutReport(spanning);
  assert.equal(blockSpansPages(spanned, "long"), true);
  assert.equal(compact(sourceTextOfBlock(spanned, "long")), compact(longText), "text that crosses a page stays complete");
  const refused = shortReport([{ id: "long", kind: "paragraph", text: longText, placement: { pageIndex: 0, xMm: 20, yMm: 250, widthMm: 40 } }]);
  assert.equal(placedTextFits(refused, "long"), false, "a box that runs off the page is rejected");
  const fitted = shortReport([{ id: "note", kind: "paragraph", text: "Short note", placement: { pageIndex: 0, xMm: 20, yMm: 30, widthMm: 80 } }]);
  assert.equal(placedTextFits(fitted, "note"), true);

  const crop = { x: 0.25, y: 0.1, width: 0.5, height: 0.4 };
  const box = { width: 40, height: 20 };
  const fullWidth = box.width / crop.width;
  const fullHeight = box.height / crop.height;
  const pdfOrigin = { x: 12 - crop.x * fullWidth, y: 18 - crop.y * fullHeight };
  const screenWindow = { x: -crop.x / crop.width, y: -crop.y / crop.height, width: 1 / crop.width, height: 1 / crop.height };
  assert.ok(Math.abs(pdfOrigin.x - (12 - 0.25 * 80)) < 0.001);
  assert.equal(screenWindow.width, 2);
  assert.equal(screenWindow.height, 2.5);
  assert.ok(pdfOrigin.x < 12 && screenWindow.x < 0, "canvas and pdf crop the same source window");
}

verifyPlacement();

const PT = 72 / 25.4;

function textTop(line: { y: number; fontSizePt: number }) {
  return line.y - line.fontSizePt * (25.4 / 72);
}

function verifyCropFrame() {
  const note = "Following fictional note.";
  const base = shortReport([
    {
      id: "shot",
      kind: "image",
      text: "",
      image: { src: TINY_PNG, storagePath: null, widthMm: 80, heightMm: 40, alt: "Fictional photo", opacity: 0.8, attribution: "Fictional archive" },
    },
    { id: "after", kind: "paragraph", text: note },
  ]);
  const before = layoutReport(base);
  const image = before.pages[0].images[0];
  const beforeLine = before.pages[0].lines.find((line) => line.blockId === "after");
  assert.ok(image && beforeLine);
  assert.equal(image.positioned, undefined);
  const imageRect = { left: image.x, top: image.y, width: image.widthMm, height: image.heightMm };
  const rightRect = { left: image.x + 40, top: image.y, width: 40, height: 40 };
  const frame = cropFrameFromRects({ width: 80, height: 40 }, imageRect, rightRect);
  const crop = cropFractionsFromRects({ x: 0, y: 0, width: 1, height: 1 }, imageRect, rightRect);
  assert.ok(frame);
  assert.deepEqual(crop, { x: 0.5, y: 0, width: 0.5, height: 1 });
  assert.equal(frame.width, 40);
  assert.equal(frame.height, 40);
  const scale = croppedSourceScale(frame, crop, { width: 200, height: 100 });
  assert.equal(scale.scaleX, 0.4);
  assert.equal(scale.scaleY, 0.4);
  const committed = applyCropToBlock(base.blocks[0], {
    pageIndex: 0,
    xMm: frame.x,
    yMm: frame.y,
    widthMm: frame.width,
    heightMm: frame.height,
    previousTopMm: image.y,
    previousHeightMm: image.heightMm,
    crop,
  });
  assert.equal(base.blocks[0].image?.widthMm, 80, "the saved undo snapshot keeps the original frame");
  assert.equal(base.blocks[0].image?.crop, undefined);
  assert.equal(base.blocks[0].placement, undefined);
  const after = layoutReport({ ...base, blocks: [committed, base.blocks[1]] });
  const painted = after.pages.flatMap((page) => page.images).find((item) => item.blockId === "shot");
  const afterLine = after.pages[0].lines.find((line) => line.blockId === "after");
  assert.ok(painted && afterLine);
  assert.equal(painted.widthMm, 40);
  assert.equal(painted.heightMm, 40);
  assert.equal(painted.x, frame.x);
  assert.equal(painted.y, frame.y);
  assert.equal(painted.positioned, true);
  assert.equal(painted.opacity, 0.8);
  assert.deepEqual(painted.crop, crop);
  assert.ok(Math.abs(afterLine.y - beforeLine.y) < 0.01, "a full-height crop keeps the following line");
  assert.ok(textTop(afterLine) + 0.05 >= painted.y + painted.heightMm);

  const insetRect = { left: image.x + 10, top: image.y + 10, width: 30, height: 15 };
  const insetFrame = cropFrameFromRects({ width: 80, height: 40 }, imageRect, insetRect);
  const insetCrop = cropFractionsFromRects({ x: 0, y: 0, width: 1, height: 1 }, imageRect, insetRect);
  assert.ok(insetFrame);
  const inset = applyCropToBlock(base.blocks[0], {
    pageIndex: 0,
    xMm: insetFrame.x,
    yMm: insetFrame.y,
    widthMm: insetFrame.width,
    heightMm: insetFrame.height,
    previousTopMm: image.y,
    previousHeightMm: image.heightMm,
    crop: insetCrop,
  });
  const insetLayout = layoutReport({ ...base, blocks: [inset, base.blocks[1]] });
  const insetImage = insetLayout.pages.flatMap((page) => page.images).find((item) => item.blockId === "shot");
  const insetLine = insetLayout.pages[0].lines.find((line) => line.blockId === "after");
  assert.ok(insetImage && insetLine);
  assert.equal(insetImage.widthMm, 30);
  assert.equal(insetImage.heightMm, 15);
  assert.equal(insetImage.x, insetFrame.x);
  assert.equal(insetImage.y, insetFrame.y);
  assert.ok(textTop(insetLine) + 0.05 >= insetImage.y + insetImage.heightMm, "an inset crop does not overlap the following text");

  const placed = applyCropToBlock(
    { ...base.blocks[0], placement: { pageIndex: 0, xMm: image.x, yMm: image.y, widthMm: 80, heightMm: 40 } },
    {
      pageIndex: 0,
      xMm: image.x + 40,
      yMm: image.y,
      widthMm: 40,
      heightMm: 40,
      previousTopMm: image.y,
      previousHeightMm: 40,
      crop,
    },
  );
  assert.equal(placed.placement?.xMm, image.x + 40);
  assert.equal(placed.placement?.widthMm, 40);
  const placedLayout = layoutReport({ ...base, blocks: [placed, base.blocks[1]] });
  const placedImage = placedLayout.pages.flatMap((page) => page.images).find((item) => item.blockId === "shot");
  const placedLine = placedLayout.pages[0].lines.find((line) => line.blockId === "after");
  assert.ok(placedImage && placedLine);
  assert.equal(placedImage.x, image.x + 40);
  assert.equal(placedImage.widthMm, 40);
  assert.ok(textTop(placedLine) + 0.05 >= placedImage.y + placedImage.heightMm);

  const legacy = layoutReport(shortReport([{
    id: "shot",
    kind: "image",
    text: "",
    image: { src: TINY_PNG, storagePath: null, widthMm: 80, heightMm: 40, alt: "Fictional photo", crop: { x: 0.5, y: 0, width: 0.5, height: 1 } },
  }]));
  const legacyImage = legacy.pages[0].images[0];
  assert.equal(legacyImage.widthMm, 80, "an older oversized crop keeps its saved frame when opened");
  assert.equal(legacyImage.heightMm, 40);
  assert.equal(legacyImage.positioned, undefined);
  return { report: { ...base, blocks: [committed, base.blocks[1]] }, frame, crop };
}

const croppedFrame = verifyCropFrame();

async function verifyPdf() {
  const bytes = exportReportPdfBytes(report);
  const pdfBytes = bytes.byteLength;
  assert.ok(pdfBytes > 20_000, "pdf should contain the long report");

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const standardFonts = pathToFileURL(path.join(process.cwd(), "node_modules/pdfjs-dist/standard_fonts/")).href;
  const loaded = await pdfjs.getDocument({
    data: bytes,
    standardFontDataUrl: standardFonts,
    verbosity: 0,
  }).promise;
  assert.equal(loaded.numPages, layout.pages.length);
  let extracted = "";
  for (let pageNumber = 1; pageNumber <= loaded.numPages; pageNumber += 1) {
    const page = await loaded.getPage(pageNumber);
    const content = await page.getTextContent();
    extracted += content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
    extracted += "\n";
  }
  const flat = compact(extracted);
  assert.ok(flat.includes(compact("Northwind College")), "cover institution missing from pdf text");
  assert.ok(flat.includes(compact("Amina Rao")), "student name missing from pdf text");
  assert.ok(flat.includes(compact("NC-2048")), "student id missing from pdf text");
  assert.ok(flat.includes(compact(marker)), "marker missing from pdf text");
  assert.equal(flat.split(marker).length - 1, 1, "marker should appear once");
  assert.ok(flat.includes(compact("The closing paragraph stays available for search")), "closing paragraph missing");
  assert.equal(flat.split(compact("The closing paragraph stays available for search")).length - 1, 1);

  const styledBytes = exportReportPdfBytes(styledReport);
  const styledPdf = await pdfjs.getDocument({ data: styledBytes, standardFontDataUrl: standardFonts, verbosity: 0 }).promise;
  let styledText = "";
  for (let pageNumber = 1; pageNumber <= styledPdf.numPages; pageNumber += 1) {
    const page = await styledPdf.getPage(pageNumber);
    const content = await page.getTextContent();
    styledText += content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
  }
  const styledFlat = compact(styledText);
  assert.ok(styledFlat.includes(compact("Fictional extra row")), "duplicated cover text should be selectable in the pdf");
  assert.ok(styledFlat.includes(compact("Colored spacing sample")), "styled body text should be selectable in the pdf");
  assert.equal(styledFlat.includes(compact("Course")), false, "an omitted cover field should stay out of the pdf");
  assert.equal(styledFlat.includes(compact("Do not save this placeholder")), false, "omitted cover text should stay out of the pdf");

  const cropped = shortReport([
    { id: "note", kind: "paragraph", text: "Placed fictional note", placement: { pageIndex: 0, xMm: 30, yMm: 40, widthMm: 80 } },
    {
      id: "shot",
      kind: "image",
      text: "",
      placement: { pageIndex: 0, xMm: 12, yMm: 18 },
      image: { src: TINY_PNG, storagePath: null, widthMm: 40, heightMm: 20, alt: "Fictional photo", crop: { x: 0.25, y: 0.1, width: 0.5, height: 0.4 } },
    },
  ]);
  const croppedPdf = await pdfjs.getDocument({ data: exportReportPdfBytes(cropped), standardFontDataUrl: standardFonts, verbosity: 0 }).promise;
  const croppedPage = await croppedPdf.getPage(1);
  const croppedText = await croppedPage.getTextContent();
  const croppedFlat = compact(croppedText.items.map((item) => ("str" in item ? item.str : "")).join(" "));
  assert.ok(croppedFlat.includes(compact("Placed fictional note")), "placed text is in the pdf");
  const operatorName = (fn: number) => (Object.keys(pdfjs.OPS) as Array<keyof typeof pdfjs.OPS>).find((key) => pdfjs.OPS[key] === fn);
  const operators = await croppedPage.getOperatorList();
  const operatorNames = operators.fnArray.map((fn) => operatorName(fn));
  assert.ok(operatorNames.includes("clip"), "a cropped image clips the pdf to the same box");
  const plainImage = shortReport([{ id: "shot", kind: "image", text: "", image: { src: TINY_PNG, storagePath: null, widthMm: 40, heightMm: 20, alt: "Fictional photo" } }]);
  const plainPdf = await pdfjs.getDocument({ data: exportReportPdfBytes(plainImage), standardFontDataUrl: standardFonts, verbosity: 0 }).promise;
  const plainOps = await (await plainPdf.getPage(1)).getOperatorList();
  const plainNames = plainOps.fnArray.map((fn) => operatorName(fn));
  assert.equal(plainNames.includes("clip"), false, "an image without a crop keeps the original pdf path");

  const framedPdf = await pdfjs.getDocument({ data: exportReportPdfBytes(croppedFrame.report), standardFontDataUrl: standardFonts, verbosity: 0 }).promise;
  const framedPage = await framedPdf.getPage(1);
  const framedOps = await framedPage.getOperatorList();
  const framedNames = framedOps.fnArray.map((fn) => operatorName(fn));
  const clipAt = framedNames.lastIndexOf("clip");
  assert.ok(clipAt > 0, "the resized crop clips the pdf");
  const pathAt = framedNames.lastIndexOf("constructPath", clipAt);
  assert.ok(pathAt >= 0, "clip path missing");
  const pathArgs = framedOps.argsArray[pathAt];
  const numbers = JSON.stringify(pathArgs).match(/-?\d+(?:\.\d+)?/g)?.map(Number) || [];
  assert.ok(numbers.length >= 8, `clip path ${JSON.stringify(pathArgs)}`);
  const coords = numbers.filter((value) => value > 50);
  const xs = coords.filter((_, index) => index % 2 === 0);
  const ys = coords.filter((_, index) => index % 2 === 1);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const pageHeight = 297 * PT;
  const { frame, crop } = croppedFrame;
  assert.ok(Math.abs(maxX - minX - frame.width * PT) < 0.8, `clip width ${maxX - minX}`);
  assert.ok(Math.abs(maxY - minY - frame.height * PT) < 0.8, `clip height ${maxY - minY}`);
  assert.ok(Math.abs(minX - frame.x * PT) < 0.8, `clip x ${minX}`);
  const clipTop = pageHeight - frame.y * PT;
  const clipBottom = pageHeight - (frame.y + frame.height) * PT;
  assert.ok(Math.abs(maxY - clipTop) < 0.8, `clip top ${maxY}`);
  assert.ok(Math.abs(minY - clipBottom) < 0.8, `clip bottom ${minY}`);
  const paintAt = framedNames.lastIndexOf("paintImageXObject");
  assert.ok(paintAt > clipAt);
  let draw: number[] | null = null;
  for (let index = paintAt; index > clipAt; index -= 1) {
    if (framedNames[index] !== "transform") continue;
    const args = framedOps.argsArray[index];
    if (Array.isArray(args) && args.length >= 6 && args.every((value) => typeof value === "number")) {
      draw = args as number[];
      break;
    }
  }
  assert.ok(draw, "cropped image draw transform missing");
  const fullWidth = frame.width / crop.width;
  const fullHeight = frame.height / crop.height;
  assert.ok(Math.abs(draw[0] - fullWidth * PT) < 0.8, `source width ${draw[0]}`);
  assert.ok(Math.abs(Math.abs(draw[3]) - fullHeight * PT) < 0.8, `source height ${draw[3]}`);
  const drawX = (frame.x - crop.x * fullWidth) * PT;
  assert.ok(Math.abs(draw[4] - drawX) < 0.8, `source x ${draw[4]}`);

  console.log(`layout.verify: pass (${layout.pages.length} pages, pdf ${pdfBytes} bytes)`);
}

function verifyImageFit() {
  const limits = imageFrameLimits(DEFAULT_MARGINS_MM);
  assert.equal(limits.maxWidthMm, 160);
  assert.ok(limits.maxHeightMm >= 100 && limits.maxHeightMm <= 110, `height cap ${limits.maxHeightMm}`);
  assert.equal(limits.minHeightMm, 40);

  const phone = cappedImageMm(1170, 2532, DEFAULT_MARGINS_MM);
  assert.ok(phone.heightMm <= limits.maxHeightMm + 0.05 && phone.heightMm >= 100, `phone height ${phone.heightMm}`);
  assert.ok(phone.widthMm < 160, "a phone screenshot stays narrower than the width cap");
  assert.ok(Math.abs(phone.widthMm / phone.heightMm - 1170 / 2532) < 0.02, "phone aspect is preserved");

  const portrait = cappedImageMm(3024, 4032, DEFAULT_MARGINS_MM);
  assert.ok(portrait.heightMm <= limits.maxHeightMm + 0.05);
  assert.ok(Math.abs(portrait.widthMm / portrait.heightMm - 3024 / 4032) < 0.02);

  const tiny = cappedImageMm(40, 20, DEFAULT_MARGINS_MM);
  assert.ok(tiny.widthMm < 12 && tiny.heightMm < 7, "a small image is not upscaled");

  const blank = createReportFromTemplate("blank");
  let stacked = blank;
  let afterId: string | null = blank.blocks[0]?.id || null;
  const placedIds: string[] = [];
  for (let index = 0; index < 3; index += 1) {
    const size = fittedImageMm(stacked, 0, afterId, { widthPx: 3024, heightPx: 4032 });
    assert.ok(size.heightMm <= limits.maxHeightMm + 0.05 && size.widthMm <= 160);
    const id = `photo-${index}`;
    stacked = insertReportBlock(stacked, 0, {
      id,
      kind: "image",
      text: "",
      image: { src: TINY_PNG, storagePath: null, widthMm: size.widthMm, heightMm: size.heightMm, alt: "Fictional portrait" },
    }, afterId);
    afterId = id;
    placedIds.push(id);
  }
  const stackedLayout = layoutReport(stacked);
  const pageOf = (id: string) => stackedLayout.pages.findIndex((page) => page.images.some((image) => image.blockId === id));
  assert.equal(pageOf("photo-0"), pageOf("photo-1"), "the first portraits share the selected page");
  assert.ok(pageOf("photo-2") <= pageOf("photo-0") + 1, "a third portrait continues by one page at most");
  assert.equal(new Set(placedIds.map(pageOf)).size < placedIds.length, true, "images do not each open a page");
  for (const id of placedIds) {
    const block = stacked.blocks.find((item) => item.id === id);
    const painted = stackedLayout.pages.flatMap((page) => page.images).find((image) => image.blockId === id);
    assert.ok(block?.image && painted);
    assert.equal(painted.widthMm, block.image.widthMm, `${id} width control matches the page`);
    assert.equal(painted.heightMm, block.image.heightMm, `${id} height matches the page`);
    const contentWidth = 210 - stacked.marginsMm.left - stacked.marginsMm.right;
    assert.ok(Math.abs(painted.x - (stacked.marginsMm.left + (contentWidth - painted.widthMm) / 2)) < 0.2, `${id} stays centered`);
  }

  const legacy = shortReport([
    { id: "lead", kind: "paragraph", text: "Saved fictional note." },
    { id: "old", kind: "image", text: "", image: { src: TINY_PNG, storagePath: "projects/old/images/a", widthMm: 160, heightMm: 213, alt: "Saved portrait" } },
  ]);
  const legacyLaid = layoutReport(legacy);
  const oldPainted = legacyLaid.pages.flatMap((page) => page.images).find((image) => image.blockId === "old");
  assert.ok(oldPainted && oldPainted.heightMm > 180, "an older saved portrait keeps its stored height");

  const crowded = shortReport([
    { id: "lead", kind: "paragraph", text: "Saved fictional note." },
    { id: "old", kind: "image", text: "", image: { src: TINY_PNG, storagePath: "projects/old/images/a", widthMm: 80, heightMm: 180, alt: "Saved chart" } },
  ]);
  const fitted = fittedImageMm(crowded, 0, "old", { widthPx: 3024, heightPx: 4032 });
  assert.ok(fitted.heightMm < limits.maxHeightMm && fitted.heightMm >= limits.minHeightMm, `fitted into the remainder ${fitted.heightMm}`);
  const withNew = insertReportBlock(crowded, 0, {
    id: "new",
    kind: "image",
    text: "",
    image: { src: TINY_PNG, storagePath: null, widthMm: fitted.widthMm, heightMm: fitted.heightMm, alt: "New fictional photo" },
  }, "old");
  const crowdedLayout = layoutReport(withNew);
  const oldPage = crowdedLayout.pages.findIndex((page) => page.images.some((image) => image.blockId === "old"));
  const newPage = crowdedLayout.pages.findIndex((page) => page.images.some((image) => image.blockId === "new"));
  assert.equal(newPage, oldPage, "a readable remainder keeps the new image on the same page");
  const oldStill = crowdedLayout.pages[oldPage]?.images.find((image) => image.blockId === "old");
  assert.equal(oldStill?.heightMm, 180, "fitting a new image does not resize the saved one");

  const dataUrl = "data:image/png;base64,AAAA";
  const snapshot = shortReport([
    { id: "img", kind: "image", text: "", image: { src: dataUrl, storagePath: null, widthMm: 40, heightMm: 30, alt: "Fictional photo" } },
  ]);
  const uploaded = {
    ...snapshot,
    blocks: snapshot.blocks.map((block) =>
      block.id === "img" && block.image
        ? { ...block, image: { ...block.image, src: "https://example.test/projects/p/images/a", storagePath: "projects/p/images/a" } }
        : block,
    ),
  };
  const cropped = {
    ...snapshot,
    title: "Newer title",
    blocks: snapshot.blocks.map((block) =>
      block.id === "img" && block.image ? { ...block, image: { ...block.image, crop: { x: 0, y: 0, width: 0.5, height: 0.5 } } } : block,
    ),
  };
  const merged = mergeUploadedAssets(cropped, snapshot, uploaded);
  assert.equal(merged.title, "Newer title");
  assert.equal(merged.blocks[0]?.image?.src, "https://example.test/projects/p/images/a");
  assert.equal(merged.blocks[0]?.image?.crop?.width, 0.5);
  const replaced = {
    ...snapshot,
    blocks: snapshot.blocks.map((block) =>
      block.id === "img" && block.image ? { ...block, image: { ...block.image, src: "data:image/png;base64,BBBB" } } : block,
    ),
  };
  assert.equal(mergeUploadedAssets(replaced, snapshot, uploaded).blocks[0]?.image?.src, "data:image/png;base64,BBBB");
  const removed = { ...snapshot, blocks: [] };
  assert.equal(mergeUploadedAssets(removed, snapshot, uploaded).blocks.length, 0);
}

function lineSignature(report: InstitutionReport): string {
  return layoutReport(report).pages.map((page) => page.lines.map((line) => `${line.blockId}@${line.x.toFixed(2)},${line.y.toFixed(2)}:${line.text}`).join("|")).join("\n");
}

function verifyPageChrome() {
  const sentence = Array.from({ length: 180 }, () => "Fictional classroom note.").join(" ");
  const base = shortReport([{ id: "body", kind: "paragraph", text: sentence, fontSizePt: 11 }]);
  const plain = layoutReport(base);
  assert.ok(plain.pages.length > 1, "the chrome fixture overflows");
  assert.equal(plain.pages[0].chromeKey, "flow");
  assert.equal(plain.pages[1].chromeKey, "continue:body:1");
  assert.ok(plain.pages.every((page) => page.chrome.border === "none" && page.chrome.guides === false), "a project without settings has no decoration");
  assert.equal(new Set(plain.pages.map((page) => page.chromeKey)).size, plain.pages.length, "page keys are unique");
  assert.equal(pageChromePayload(base), undefined, "older projects omit page chrome when saved");

  const decorated = {
    ...base,
    pageChrome: pageChromeForEdit(undefined, plain.pages[1].chromeKey, { border: "dotted", guides: true }),
  };
  const next = layoutReport(decorated);
  assert.equal(next.pages.length, plain.pages.length, "a border does not change the page count");
  assert.equal(lineSignature(decorated), lineSignature(base), "a border and guides do not move text");
  assert.equal(next.pages[1].chrome.border, "dotted");
  assert.equal(next.pages[1].chrome.guides, true);
  assert.equal(next.pages[1].chrome.borderThicknessMm, 0.6, "the first border style uses 0.6 mm");
  assert.equal(next.pages[0].chrome.border, "none");
  assert.equal(next.pages[0].chrome.guides, false, "an unchecked edit stays on the selected page");

  const shifted = layoutReport({
    ...decorated,
    blocks: [{ id: "head", kind: "heading", text: "Added heading", level: 1 }, ...decorated.blocks],
  });
  const dotted = shifted.pages.filter((page) => page.chrome.border === "dotted");
  assert.equal(dotted.length, 1, "reflow keeps the decoration on one page");
  assert.equal(dotted[0]?.chromeKey, "continue:body:1");
  assert.equal(dotted[0]?.placedBlockIds.includes("head"), false, "the decoration does not move onto the new heading page");

  const guides = guideLines(210, 297, DEFAULT_MARGINS_MM);
  assert.equal(guides[0]?.y, 28);
  assert.equal(guides.length, 32);
  assert.ok(guides.every((line, index) => index === 0 || line.y - guides[index - 1].y === 8));
  assert.ok(guides.every((line) => line.x1 === 20 && line.x2 === 190 && line.y < 277));
  const narrow = guideLines(210, 297, { top: 30, right: 25, bottom: 30, left: 25 });
  assert.equal(narrow[0]?.y, 38);
  assert.equal(narrow[0]?.x1, 25);
  assert.equal(narrow[0]?.x2, 185);
  const frames = borderFrames(210, 297, { ...DEFAULT_PAGE_CHROME, border: "double", borderThicknessMm: 1.5 });
  assert.equal(frames.length, 2);
  assert.equal(frames[0]?.x, 3.25);
  assert.equal(frames[1]?.x, 6.25);
  assert.equal(borderFrames(210, 297, DEFAULT_PAGE_CHROME).length, 0);

  const wide = layoutReport({ ...decorated, marginsMm: { top: 20, right: 20, bottom: 20, left: 35 } });
  const moved = wide.pages.flatMap((page) => page.lines).find((line) => line.blockId === "body");
  assert.ok(moved && moved.x >= 35, "margin changes still move the text");

  const shared = { ...base, pageChrome: pageChromeForToggle(decorated.pageChrome, next.pages, next.pages[1].chromeKey, true) };
  const addedAll = addBlankPageAfter(shared, 0);
  assert.ok(addedAll);
  assert.ok(layoutReport(addedAll).pages.every((page) => page.chrome.border === "dotted" && page.chrome.guides), "apply to all covers a newly added page");
  assert.equal(layoutReport(shared).pages.length, plain.pages.length);

  const breaks = shortReport([
    { id: "a", kind: "paragraph", text: "Alpha page." },
    { id: "break-b", kind: "pageBreak", text: "" },
    { id: "b", kind: "paragraph", text: "Beta page." },
    { id: "break-c", kind: "pageBreak", text: "" },
    { id: "c", kind: "paragraph", text: "Gamma page." },
  ]);
  const broken = layoutReport(breaks);
  assert.equal(broken.pages[1]?.chromeKey, "block:break-b");
  assert.equal(broken.pages[2]?.chromeKey, "block:break-c");
  let chrome = pageChromeForEdit(undefined, broken.pages[0].chromeKey, { border: "single" });
  chrome = pageChromeForEdit(chrome, broken.pages[1].chromeKey, { border: "double" });
  chrome = pageChromeForEdit(chrome, broken.pages[2].chromeKey, { border: "dotted" });
  const marked = { ...breaks, pageChrome: chrome };
  assert.deepEqual(layoutReport(marked).pages.map((page) => page.chrome.border), ["single", "double", "dotted"]);

  const inserted = addBlankPageAfter(marked, 0);
  assert.ok(inserted);
  const insertedLayout = layoutReport(inserted);
  assert.equal(insertedLayout.pages.length, broken.pages.length + 1);
  assert.equal(insertedLayout.pages[0]?.chrome.border, "single");
  assert.equal(insertedLayout.pages[1]?.chrome.border, "none", "a new page keeps the plain default while apply-to-all is off");
  assert.equal(insertedLayout.pages.find((page) => page.chromeKey === "block:break-b")?.chrome.border, "double");
  assert.equal(insertedLayout.pages.find((page) => page.chromeKey === "block:break-c")?.chrome.border, "dotted");

  const copied = duplicateReportPage(marked, 1);
  assert.ok(copied);
  const copiedLayout = layoutReport(copied);
  assert.equal(copiedLayout.pages[1]?.chrome.border, "double");
  assert.equal(copiedLayout.pages[2]?.chrome.border, "double", "duplicating a page copies its decoration");
  assert.equal(copiedLayout.pages.find((page) => page.chromeKey === "block:break-c")?.chrome.border, "dotted");

  const removed = deleteReportPage(marked, 1);
  assert.ok(removed);
  const removedLayout = layoutReport(removed);
  assert.equal(removedLayout.pages.find((page) => page.placedBlockIds.includes("a"))?.chrome.border, "single");
  assert.equal(removedLayout.pages.find((page) => page.chromeKey === "block:break-c")?.chrome.border, "dotted");
  assert.equal(removedLayout.pages.some((page) => page.chrome.border === "double"), false, "deleting a page does not leave its border on a neighbor");

  const turnedOff = pageChromeForToggle(shared.pageChrome, layoutReport(shared).pages, "continue:body:1", false);
  const edited = pageChromeForEdit(turnedOff, "flow", { border: "single" });
  assert.equal(edited.overrides?.flow?.border, "single");
  assert.equal(edited.overrides?.["continue:body:1"]?.border, "dotted", "turning apply-to-all off keeps every current page");
  const restored = sanitizePageChromeSettings(pageChromePayload({ ...base, pageChrome: edited }));
  assert.equal(restored?.overrides?.flow?.border, "single");
  assert.equal(restored?.applyToAll, false);
  assert.equal(sanitizePageChromeSettings(undefined), undefined);
  assert.equal(sanitizePageChromeSettings({ border: "single" }), undefined);

  const plainPdf = exportReportPdfBytes(base).byteLength;
  const fancyPdf = exportReportPdfBytes(shared).byteLength;
  assert.ok(fancyPdf > plainPdf, "the exported pdf includes the border and guides");
  console.log("page chrome: pass");
}

function verifyPageNumbers() {
  const sentence = "The fictional observation continues across the page.";
  const numbered: InstitutionReport = {
    title: "Numbered sample",
    pageSize: "A4",
    marginsMm: { ...DEFAULT_MARGINS_MM },
    cover: { ...emptyCover(), institution: "Northwind College" },
    blocks: [{ id: "body", kind: "paragraph", text: Array.from({ length: 160 }, () => sentence).join(" "), fontSizePt: 11 }],
  };
  const shown = layoutReport(numbered);
  const overflow = shown.pages.find((page) => page.chromeKey.startsWith("continue:"));
  assert.equal(shown.pages[0]?.kind, "cover");
  assert.ok(overflow, "the numbering fixture overflows");
  for (const page of shown.pages) {
    const number = page.lines.find((line) => line.blockId === "page-number");
    assert.equal(number?.text, `Page ${page.index + 1}`, "every laid page keeps the index sequence");
    assert.equal(number?.y, A4_MM.height - 8, "the footer stays 8 mm from the bottom");
    assert.equal(number?.fontSizePt, 9);
    assert.equal(number?.align, "center");
    assert.equal(number?.fontStyle, "normal");
    assert.equal(number?.sourceText, "");
    assert.equal(number?.selectKey, undefined, "the footer is not selectable");
  }
  assert.equal(shown.pages.find((page) => page.kind === "body")?.lines.find((line) => line.blockId === "page-number")?.text, "Page 2");
  const hiddenReport = { ...numbered, showPageNumbers: false as const };
  const hidden = layoutReport(hiddenReport);
  assert.equal(hidden.pages.length, shown.pages.length, "hiding numbers does not change pagination");
  assert.equal(hidden.pages.some((page) => page.lines.some((line) => line.blockId === "page-number")), false);
  const content = (pages: typeof shown.pages) => pages.map((page) => page.lines.filter((line) => line.blockId !== "page-number").map((line) => `${line.blockId}:${line.text}@${line.x},${line.y}`).join("|"));
  assert.deepEqual(content(hidden.pages), content(shown.pages), "hiding numbers leaves text where it was");
  assert.deepEqual(hidden.pages.map((page) => page.chromeKey), shown.pages.map((page) => page.chromeKey));
  const added = addBlankPageAfter(numbered, shown.pages.length - 1);
  assert.ok(added);
  const addedPages = layoutReport(added).pages;
  assert.equal(addedPages.length, shown.pages.length + 1);
  assert.ok(addedPages.every((page) => page.lines.some((line) => line.blockId === "page-number" && line.text === `Page ${page.index + 1}`)), "a later page gets the next number");
  const shownPdf = Buffer.from(exportReportPdfBytes(numbered)).toString("latin1");
  const hiddenPdf = Buffer.from(exportReportPdfBytes(hiddenReport)).toString("latin1");
  assert.ok(shownPdf.includes("Page 1") && shownPdf.includes("Page 2"), "the pdf uses the laid footer");
  assert.equal(hiddenPdf.includes("Page 1"), false, "a hidden footer is absent from the pdf");
  const blank = createReportFromTemplate("blank");
  assert.equal(blank.showPageNumbers, undefined, "a new project omits the field and stays numbered");
  const editor = readFileSync(path.join(process.cwd(), "src/components/institutionProjects/ProjectEditor.tsx"), "utf8");
  const store = readFileSync(path.join(process.cwd(), "src/lib/institutionProjects/store.ts"), "utf8");
  assert.equal(editor.includes('page.kind === "cover" ? "Cover" : `Page ${page.index + 1}`'), true, "sidebar labels stay on the laid index");
  assert.equal(editor.includes('page.lines.filter((line) => line.blockId !== "page-number")'), true, "thumbnails skip the footer");
  assert.equal(editor.includes("Add Page Number"), true);
  assert.equal(editor.includes("aria-pressed={report.showPageNumbers !== false}"), true);
  assert.equal((store.match(/showPageNumbers === false/g) || []).length, 2, "save and load both keep an explicit false");
  console.log("page numbers: pass");
}

function verifyBorderInset() {
  const legacy = sanitizePageChrome({ border: "single", borderThicknessMm: 0.6, borderColor: "#141414", borderOpacity: 1, guides: false, guideOpacity: 0.35 });
  assert.deepEqual(legacy?.borderInsetMm, { top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 }, "a missing inset is 2.5 mm on every edge");
  const legacyFrames = borderFrames(210, 297, { ...DEFAULT_PAGE_CHROME, border: "single", borderInsetMm: undefined });
  const mm = (value: number | undefined) => Math.round((value ?? Number.NaN) * 100) / 100;
  assert.equal(mm(legacyFrames[0]?.x), 2.8);
  assert.equal(mm(legacyFrames[0]?.y), 2.8);
  assert.equal(mm(legacyFrames[0]?.width), 204.4);
  assert.equal(mm(legacyFrames[0]?.height), 291.4);

  const even = { ...DEFAULT_PAGE_CHROME, border: "single" as const, borderThicknessMm: 0.6, borderInsetMm: { top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 } };
  const movedTop = borderFrames(210, 297, { ...even, borderInsetMm: { ...even.borderInsetMm, top: 8 } })[0];
  assert.equal(mm(movedTop?.y), 8.3, "top inset moves the top edge");
  assert.equal(mm(movedTop?.x), 2.8, "top inset leaves the left edge");
  assert.equal(mm(movedTop?.height), 285.9);
  assert.equal(mm(movedTop?.width), 204.4);
  const movedLeft = borderFrames(210, 297, { ...even, borderInsetMm: { ...even.borderInsetMm, left: 12 } })[0];
  assert.equal(mm(movedLeft?.x), 12.3);
  assert.equal(mm(movedLeft?.y), 2.8);
  const doubled = borderFrames(210, 297, { ...even, border: "double", borderThicknessMm: 1.5, borderInsetMm: { top: 5, right: 8, bottom: 12, left: 16 } });
  assert.equal(doubled.length, 2);
  assert.equal(doubled[0]?.x, 16.75);
  assert.equal(doubled[0]?.y, 5.75);
  assert.equal(doubled[1]?.x, 19.75, "the inner double line follows the outer edge");
  assert.equal(doubled[1]?.y, 8.75);
  assert.equal(doubled[0]?.dotted, false);
  assert.equal(borderFrames(210, 297, { ...even, border: "dotted" })[0]?.dotted, true);
  assert.equal(borderFrames(210, 297, { ...even, border: "none" }).length, 0);

  const sentence = Array.from({ length: 80 }, () => "Fictional classroom note.").join(" ");
  const sample = shortReport([{ id: "body", kind: "paragraph", text: sentence, fontSizePt: 11 }]);
  const wideMargins = { ...sample, marginsMm: { top: 20, right: 20, bottom: 20, left: 35 } };
  const bordered = {
    ...wideMargins,
    pageChrome: pageChromeForEdit(undefined, "flow", { border: "single", borderInsetMm: { top: 8, right: 5, bottom: 12, left: 16 } }),
  };
  const plainLayout = layoutReport(wideMargins);
  const borderLayout = layoutReport(bordered);
  assert.equal(borderLayout.pages.length, plainLayout.pages.length, "an inset does not change the page count");
  assert.equal(lineSignature(bordered), lineSignature(wideMargins), "an inset does not move text or page numbers");
  assert.deepEqual(guideLines(210, 297, wideMargins.marginsMm), guideLines(210, 297, bordered.marginsMm));
  assert.equal(guideLines(210, 297, bordered.marginsMm)[0]?.x1, 35, "writing guides still follow the content margin");
  assert.equal(borderLayout.pages.find((page) => page.chromeKey === "flow")?.chrome.borderInsetMm?.top, 8);
  assert.ok(borderLayout.pages.filter((page) => page.chromeKey !== "flow").every((page) => page.chrome.border === "none"), "the inset stays on the edited page");

  let stored = pageChromeForEdit(undefined, "flow", { border: "single", borderInsetMm: { top: 8, right: 5, bottom: 12, left: 16 } });
  stored = pageChromeForEdit(stored, "flow", { border: "none" });
  assert.equal(resolvePageChrome(stored, "flow").border, "none");
  assert.deepEqual(resolvePageChrome(stored, "flow").borderInsetMm, { top: 8, right: 5, bottom: 12, left: 16 }, "hiding the border keeps the inset");
  assert.equal(borderFrames(210, 297, resolvePageChrome(stored, "flow")).length, 0);
  stored = pageChromeForEdit(stored, "flow", { border: "dotted" });
  assert.equal(resolvePageChrome(stored, "flow").border, "dotted");
  assert.deepEqual(resolvePageChrome(stored, "flow").borderInsetMm, { top: 8, right: 5, bottom: 12, left: 16 }, "turning the border back on restores the inset");

  const shared = pageChromeForToggle(stored, [{ chromeKey: "flow" }, { chromeKey: "continue:body:1" }], "flow", true);
  const sharedEdit = pageChromeForEdit(shared, "continue:body:1", { borderInsetMm: { top: 20, right: 5, bottom: 12, left: 16 } });
  assert.equal(resolvePageChrome(sharedEdit, "flow").borderInsetMm?.top, 20, "apply to all pages moves every border");
  assert.equal(resolvePageChrome(sharedEdit, "continue:body:1").borderInsetMm?.top, 20);
  const alone = pageChromeForEdit(pageChromeForToggle(sharedEdit, [{ chromeKey: "flow" }, { chromeKey: "continue:body:1" }], "flow", false), "flow", {
    borderInsetMm: { top: 8, right: 5, bottom: 12, left: 16 },
  });
  assert.equal(resolvePageChrome(alone, "flow").borderInsetMm?.top, 8);
  assert.equal(resolvePageChrome(alone, "continue:body:1").borderInsetMm?.top, 20, "an individual page keeps its own inset");

  const loaded = sanitizePageChromeSettings({
    applyToAll: false,
    style: { border: "none" },
    overrides: { flow: { border: "single", borderInsetMm: { top: 8, right: 100, bottom: "nope", left: 12 } } },
  });
  assert.deepEqual(loaded?.overrides?.flow?.borderInsetMm, { top: 8, right: 20, bottom: 2.5, left: 12 }, "save and load keep a valid inset and clamp the rest");
  assert.equal(loaded?.style.borderInsetMm?.top, 2.5);
  const editor = readFileSync(path.join(process.cwd(), "src/components/institutionProjects/ProjectEditor.tsx"), "utf8");
  assert.equal(editor.includes("top margin"), false, "page settings no longer edit content margins");
  assert.equal(editor.includes('chrome.border !== "none"'), true, "edge controls appear only when a border is drawn");
  assert.equal(editor.includes("border inset"), true);
  console.log("border inset: pass");
}

verifyBorderInset();
verifyPageNumbers();
verifyPageChrome();
verifyImageFit();

void verifyPdf();
