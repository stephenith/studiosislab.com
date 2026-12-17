/**
 * Institution Projects font registration, wrapping, and selectable PDF proof.
 * Run: npx --yes tsx src/lib/institutionProjects/fonts.verify.ts
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { jsPDF } from "jspdf";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { exportReportPdfBytes } from "./exportPdf";
import { layoutReport } from "./layout";
import {
  PROJECT_FONTS,
  ProjectFontPendingError,
  cssFontFamily,
  installProjectFontBytes,
  projectFontPostScript,
  resolveReportFont,
  type ProjectFontStyle,
} from "./projectFonts";
import { emptyCover, type InstitutionReport, type ReportFont } from "./types";

const ROOT = process.cwd();
const STYLES: { paint: { bold?: boolean; italic?: boolean }; name: ProjectFontStyle }[] = [
  { paint: {}, name: "normal" },
  { paint: { bold: true }, name: "bold" },
  { paint: { italic: true }, name: "italic" },
  { paint: { bold: true, italic: true }, name: "bolditalic" },
];
const SAMPLE = "The riverside campus study followed ordinary classroom practice and recorded only fictional observations.";

function report(font: string, style: { bold?: boolean; italic?: boolean } = {}, text = SAMPLE): InstitutionReport {
  return {
    title: "Font sample",
    pageSize: "A4",
    marginsMm: { top: 20, right: 20, bottom: 20, left: 20 },
    coverHidden: true,
    cover: emptyCover(),
    blocks: [
      {
        id: "body",
        kind: "paragraph",
        text,
        fontFamily: font as ReportFont,
        fontSizePt: 12,
        ...style,
      },
    ],
  };
}

function bodyLines(value: InstitutionReport) {
  return layoutReport(value).pages.flatMap((page) => page.lines).filter((line) => line.blockId === "body");
}

function standardWidth(font: "helvetica" | "times" | "courier", text: string, style: ProjectFontStyle = "normal"): number {
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: false });
  pdf.setFont(font, style);
  pdf.setFontSize(12);
  return pdf.getTextWidth(text);
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  const doc = await getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: false }).promise;
  const parts: string[] = [];
  for (let index = 1; index <= doc.numPages; index += 1) {
    const page = await doc.getPage(index);
    const content = await page.getTextContent();
    parts.push(content.items.map((item) => ("str" in item ? item.str : "")).join(""));
  }
  return parts.join("\n");
}

function installFonts() {
  for (const font of PROJECT_FONTS) {
    const directory = path.join(ROOT, "public", "institution-fonts", font.id);
    const license = readFileSync(path.join(directory, "OFL.txt"), "utf8");
    assert.match(license, /SIL Open Font License, Version 1\.1/, `${font.label} keeps its OFL 1.1 notice`);
    const files = {
      regular: readFileSync(path.join(directory, "regular.ttf")),
      bold: readFileSync(path.join(directory, "bold.ttf")),
      italic: readFileSync(path.join(directory, "italic.ttf")),
      bolditalic: readFileSync(path.join(directory, "bolditalic.ttf")),
    };
    for (const [style, bytes] of Object.entries(files)) {
      assert.equal(bytes.subarray(0, 4).toString("hex"), "00010000", `${font.label} ${style} is a static TrueType file`);
    }
    installProjectFontBytes(font.id, files);
  }
}

function sourceFiles(directory: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(directory)) {
    const full = path.join(directory, name);
    if (statSync(full).isDirectory()) found.push(...sourceFiles(full));
    else if (name.endsWith(".ts") || name.endsWith(".tsx")) found.push(full);
  }
  return found;
}

const pending = report("poppins");
assert.throws(() => layoutReport(pending), ProjectFontPendingError, "a known custom font is not measured before its files are registered");
assert.equal(pending.blocks[0]?.fontFamily, "poppins", "waiting for a font does not rewrite the saved id");

installFonts();

async function verifyFonts() {
for (const font of PROJECT_FONTS) {
  for (const style of STYLES) {
    const value = report(font.id, style.paint, `${font.label} ${style.name} fictional line`);
    const lines = bodyLines(value);
    assert.equal(lines.length, 1, `${font.label} ${style.name} stays on one line`);
    assert.equal(lines[0]?.fontFamily, font.id);
    assert.equal(lines[0]?.fontStyle, style.name);
    const helvetica = standardWidth("helvetica", lines[0]!.text, style.name);
    assert.notEqual(Number(lines[0]?.widthMm.toFixed(2)), Number(helvetica.toFixed(2)), `${font.label} ${style.name} is not measured as Helvetica`);
    const bytes = exportReportPdfBytes(value);
    const pdf = Buffer.from(bytes).toString("latin1");
    const used = projectFontPostScript(font.id, style.name);
    const utf16 = used ? Buffer.from(used, "utf16le").toString("latin1") : "";
    assert.ok(used && (pdf.includes(used) || pdf.includes(utf16)), `${font.label} ${style.name} PDF embeds ${used}`);
    assert.ok(pdf.includes(font.id), `${font.label} PDF uses the ${font.id} font`);
    assert.ok((await pdfText(bytes)).includes(lines[0]!.text), `${font.label} ${style.name} PDF contains the laid line`);
  }
  const regularPdf = exportReportPdfBytes(report(font.id, {}, `${font.label} style comparison`));
  const boldPdf = exportReportPdfBytes(report(font.id, { bold: true }, `${font.label} style comparison`));
  assert.notEqual(Buffer.from(regularPdf).toString("latin1"), Buffer.from(boldPdf).toString("latin1"), `${font.label} bold PDF differs from regular`);
}

const longText = `${SAMPLE} `.repeat(8).trim();
const poppinsLines = bodyLines(report("poppins", {}, longText));
const helveticaLines = bodyLines(report("helvetica", {}, longText));
assert.ok(poppinsLines.length > 1, "Poppins wraps the long paragraph");
assert.notEqual(poppinsLines.length, helveticaLines.length, "Poppins wrapping differs from Helvetica");
const poppinsPdf = await pdfText(exportReportPdfBytes(report("poppins", {}, longText)));
for (const line of poppinsLines) assert.ok(poppinsPdf.includes(line.text), `PDF keeps the Poppins line: ${line.text}`);

const mixed: InstitutionReport = {
  title: "Saved font sample",
  pageSize: "A4",
  marginsMm: { top: 20, right: 25, bottom: 20, left: 25 },
  cover: {
    ...emptyCover(),
    institution: "Northwind College",
    fieldStyles: { institution: { fontFamily: "spectral", bold: true, italic: true } },
  },
  blocks: [{ id: "body", kind: "paragraph", text: "Body keeps Lato after the project is saved and opened.", fontFamily: "lato", italic: true }],
};
const saved = JSON.parse(JSON.stringify(mixed)) as InstitutionReport;
assert.equal(saved.blocks[0]?.fontFamily, "lato");
assert.equal(saved.cover.fieldStyles?.institution?.fontFamily, "spectral");
const reopened = layoutReport(saved);
const coverLine = reopened.pages[0]?.lines.find((line) => line.coverField === "institution");
const body = reopened.pages.flatMap((page) => page.lines).find((line) => line.blockId === "body");
assert.equal(coverLine?.fontFamily, "spectral");
assert.equal(coverLine?.fontStyle, "bolditalic");
assert.equal(body?.fontFamily, "lato");
assert.equal(body?.fontStyle, "italic");
const mixedPdf = Buffer.from(exportReportPdfBytes(saved)).toString("latin1");
assert.ok(mixedPdf.includes("Spectral-BoldItalic") || mixedPdf.includes(Buffer.from("Spectral-BoldItalic", "utf16le").toString("latin1")));
assert.ok(mixedPdf.includes("Lato-Italic") || mixedPdf.includes(Buffer.from("Lato-Italic", "utf16le").toString("latin1")));
const reopenedPdf = await pdfText(exportReportPdfBytes(saved));
assert.ok(reopenedPdf.includes("Northwind College"));
assert.ok(reopenedPdf.includes("Body keeps Lato after the project is saved and opened."));

const unknown = report("not-a-font");
assert.equal(unknown.blocks[0]?.fontFamily, "not-a-font");
const unknownLines = bodyLines(unknown);
const helveticaSame = bodyLines(report("helvetica"));
assert.equal(resolveReportFont("not-a-font"), "helvetica");
assert.equal(unknownLines[0]?.fontFamily, "helvetica");
assert.equal(unknownLines[0]?.widthMm, helveticaSame[0]?.widthMm);
assert.equal(unknown.blocks[0]?.fontFamily, "not-a-font", "an unknown id is left stored and rendered as Helvetica");
const unknownPdf = Buffer.from(exportReportPdfBytes(unknown)).toString("latin1");
assert.equal(unknownPdf.includes("not-a-font"), false);

for (const font of ["helvetica", "times", "courier"] as const) {
  const lines = bodyLines(report(font));
  assert.equal(lines[0]?.fontFamily, font);
  assert.equal(lines[0]?.widthMm, standardWidth(font, lines[0]!.text));
}
assert.equal(cssFontFamily("times"), '"Times New Roman", Times, serif');
assert.equal(cssFontFamily("courier"), '"Courier New", Courier, monospace');
assert.equal(cssFontFamily("helvetica"), "Helvetica, Arial, sans-serif");
assert.equal(cssFontFamily("missing"), "Helvetica, Arial, sans-serif");
assert.equal(cssFontFamily("lato"), '"Lato", sans-serif');
assert.equal(cssFontFamily("ibm-plex-mono"), '"IBM Plex Mono", monospace');

const watched = [
  ...sourceFiles(path.join(ROOT, "src", "components", "institutionProjects")),
  ...sourceFiles(path.join(ROOT, "src", "lib", "institutionProjects")),
  path.join(ROOT, "src", "components", "selection", "ProjectSelectionSurface.tsx"),
];
for (const file of watched.filter((item) => !item.endsWith(".verify.ts"))) {
  const source = readFileSync(file, "utf8");
  assert.equal(source.includes("catalog.json"), false, `${file} does not import the Resume font catalog`);
  assert.equal(source.includes("FontPicker"), false, `${file} does not import the Resume font picker`);
  assert.equal(source.includes("useFabricEditor"), false, `${file} does not import the Resume editor`);
  assert.equal(/from ["'][^"']+\.ttf["']/.test(source), false, `${file} does not bundle font files`);
}

console.log(`fonts.verify: pass (${PROJECT_FONTS.length} families, ${STYLES.length} styles)`);
}

verifyFonts();
