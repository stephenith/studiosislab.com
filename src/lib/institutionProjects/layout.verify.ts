/**
 * Pagination and selectable PDF proof for Institution Projects.
 * Run: npx --yes tsx src/lib/institutionProjects/layout.verify.ts
 */
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { exportReportPdfBytes } from "./exportPdf";
import { layoutReport, sourceTextOfBlock } from "./layout";
import { DEFAULT_MARGINS_MM, emptyCover, type InstitutionReport, type ReportBlock } from "./types";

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

const wide = layoutReport({ ...report, marginsMm: { top: 32, right: 32, bottom: 32, left: 32 } });
assert.ok(wide.pages.length > layout.pages.length, "larger margins should add pages");
assertInside({ ...report, marginsMm: { top: 32, right: 32, bottom: 32, left: 32 } }, "wide");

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
  console.log(`layout.verify: pass (${layout.pages.length} pages, pdf ${pdfBytes} bytes)`);
}

void verifyPdf();
