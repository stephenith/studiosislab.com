/**
 * Institution Projects catalog fonts, wrapping, and selectable PDF proof.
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
  ProjectFontPendingError,
  catalogBoldTarget,
  catalogFamily,
  catalogItalicTarget,
  cssFontFamily,
  defaultCatalogVariant,
  ensureReportFonts,
  loadFontCatalog,
  projectFontLabel,
} from "./projectFonts";
import { emptyCover, type InstitutionReport } from "./types";

const SAMPLE = "The riverside campus study followed ordinary classroom practice and recorded only fictional observations.";

function report(font: string, style: { bold?: boolean; italic?: boolean; fontWeight?: number; fontVariantId?: string } = {}, text = SAMPLE): InstitutionReport {
  return {
    title: "Font sample",
    pageSize: "A4",
    marginsMm: { top: 20, right: 20, bottom: 20, left: 20 },
    coverHidden: true,
    cover: emptyCover(),
    blocks: [{ id: "body", kind: "paragraph", text, fontFamily: font, fontSizePt: 12, ...style }],
  };
}

function bodyLines(value: InstitutionReport) {
  return layoutReport(value).pages.flatMap((page) => page.lines).filter((line) => line.blockId === "body");
}

function standardWidth(font: "helvetica" | "times" | "courier", text: string, style: "normal" | "bold" | "italic" | "bolditalic" = "normal"): number {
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

function sourceFiles(directory: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(directory)) {
    const full = path.join(directory, name);
    if (statSync(full).isDirectory()) found.push(...sourceFiles(full));
    else if (name.endsWith(".ts") || name.endsWith(".tsx")) found.push(full);
  }
  return found;
}

async function verifyFonts() {
  const catalog = await loadFontCatalog();
  assert.equal(catalog.length, 300, "the project list uses the full Resume catalog");
  const roboto = catalogFamily("Roboto");
  const pacifico = catalogFamily("Pacifico");
  assert.ok(roboto && pacifico);
  assert.equal(defaultCatalogVariant(roboto).id, "400-normal");
  assert.equal(catalogBoldTarget(roboto, 400, false)?.id, "700-normal");
  assert.equal(catalogItalicTarget(roboto, 500, false)?.id, "500-italic");
  assert.equal(catalogBoldTarget(pacifico, 400, false), null, "Bold does not invent a missing weight");
  assert.equal(catalogItalicTarget(pacifico, 400, false), null, "Italic does not invent a missing style");

  const pending = report("Roboto");
  assert.throws(() => layoutReport(pending), ProjectFontPendingError);
  assert.equal(pending.blocks[0]?.fontFamily, "Roboto", "waiting for a font does not rewrite the saved id");

  const short = "Font width";
  for (const font of ["helvetica", "times", "courier"] as const) {
    const lines = bodyLines(report(font, { italic: true }, short));
    assert.equal(lines.length, 1, font);
    assert.equal(lines[0]?.fontFamily, font);
    assert.equal(lines[0]?.fontStyle, "italic");
    assert.equal(lines[0]?.widthMm.toFixed(2), standardWidth(font, short, "italic").toFixed(2), font);
  }
  assert.equal(cssFontFamily("times"), '"Times New Roman", Times, serif');
  assert.equal(cssFontFamily("courier"), '"Courier New", Courier, monospace');
  assert.equal(cssFontFamily("helvetica"), "Helvetica, Arial, sans-serif");
  assert.equal(cssFontFamily(undefined), "Helvetica, Arial, sans-serif");

  const styles = [
    { paint: {}, id: "400-normal", weight: 400, italic: false },
    { paint: { bold: true }, id: "700-normal", weight: 700, italic: false },
    { paint: { italic: true }, id: "400-italic", weight: 400, italic: true },
    { paint: { bold: true, italic: true }, id: "700-italic", weight: 700, italic: true },
  ];
  const helveticaWidth = standardWidth("helvetica", "Roboto style sample");
  for (const style of styles) {
    const value = report("Roboto", style.paint, "Roboto style sample");
    await ensureReportFonts(value);
    const lines = bodyLines(value);
    assert.equal(lines.length, 1);
    assert.equal(lines[0]?.fontFamily, "Roboto");
    assert.equal(lines[0]?.fontStyle, style.id);
    assert.equal(lines[0]?.fontWeight, style.weight);
    assert.equal(lines[0]?.fontItalic, style.italic);
    assert.notEqual(lines[0]?.widthMm.toFixed(2), helveticaWidth.toFixed(2));
    const bytes = exportReportPdfBytes(value);
    const encoded = Buffer.from(bytes);
    const text = await pdfText(bytes);
    assert.ok(text.includes(lines[0]?.text || ""), "the selectable PDF contains the laid line");
    assert.ok(encoded.includes(Buffer.from("Roboto")) || encoded.includes(Buffer.from("Roboto", "utf16le")), "the PDF embeds Roboto");
  }
  const regularPdf = exportReportPdfBytes(report("Roboto"));
  const boldPdf = exportReportPdfBytes(report("Roboto", { bold: true }));
  assert.notEqual(Buffer.from(regularPdf).toString("latin1"), Buffer.from(boldPdf).toString("latin1"));

  let phrase = "M";
  while (standardWidth("helvetica", `${phrase}M`) < 168) phrase += "M";
  const helveticaLines = bodyLines(report("helvetica", {}, phrase));
  const longReport = report("Roboto", {}, phrase);
  await ensureReportFonts(longReport);
  const longLines = bodyLines(longReport);
  assert.equal(helveticaLines.length, 1);
  assert.ok(longLines.length > 1 || longLines[0]?.widthMm.toFixed(2) !== helveticaLines[0]?.widthMm.toFixed(2), "Roboto measurement differs from Helvetica");
  const longPdf = await pdfText(exportReportPdfBytes(longReport));
  for (const line of longLines) assert.ok(longPdf.includes(line.text), "each laid line is selectable");

  const legacy = report("lato", { italic: true }, "Legacy Lato stays italic.");
  await ensureReportFonts(legacy);
  const legacyLine = bodyLines(legacy)[0];
  assert.equal(legacy.blocks[0]?.fontFamily, "lato");
  assert.equal(legacyLine?.fontFamily, "Lato");
  assert.equal(legacyLine?.fontStyle, "400-italic");
  assert.ok((await pdfText(exportReportPdfBytes(legacy))).includes("Legacy Lato stays italic."));

  const saved = report("Roboto", { fontWeight: 500, fontVariantId: "500-italic", italic: true }, "Body keeps Roboto after the project is saved and opened.");
  saved.coverHidden = false;
  saved.cover = {
    ...emptyCover(),
    institution: "North Campus",
    fieldStyles: { institution: { fontFamily: "Pacifico", fontWeight: 400, fontVariantId: "400-normal", bold: false, italic: false } },
  };
  const roundTrip = JSON.parse(JSON.stringify(saved)) as InstitutionReport;
  await ensureReportFonts(roundTrip);
  assert.equal(roundTrip.blocks[0]?.fontFamily, "Roboto");
  assert.equal(roundTrip.blocks[0]?.fontVariantId, "500-italic");
  assert.equal(roundTrip.cover.fieldStyles?.institution?.fontFamily, "Pacifico");
  const reopened = layoutReport(roundTrip);
  const body = reopened.pages.flatMap((page) => page.lines).find((line) => line.blockId === "body");
  const coverLine = reopened.pages.flatMap((page) => page.lines).find((line) => line.coverField === "institution");
  assert.equal(body?.fontStyle, "500-italic");
  assert.equal(body?.fontWeight, 500);
  assert.equal(coverLine?.fontFamily, "Pacifico");
  assert.equal(coverLine?.fontStyle, "400-normal");
  const savedText = await pdfText(exportReportPdfBytes(roundTrip));
  assert.ok(savedText.includes("Body keeps Roboto"));
  assert.ok(savedText.includes("North Campus"));

  const unknown = report("not-a-font");
  await ensureReportFonts(unknown);
  const unknownLines = bodyLines(unknown);
  assert.equal(unknown.blocks[0]?.fontFamily, "not-a-font");
  assert.equal(projectFontLabel("not-a-font"), "Helvetica");
  assert.equal(unknownLines[0]?.fontFamily, "helvetica");
  assert.equal(unknownLines[0]?.widthMm.toFixed(2), bodyLines(report("helvetica"))[0]?.widthMm.toFixed(2));
  assert.equal(Buffer.from(exportReportPdfBytes(unknown)).includes(Buffer.from("not-a-font")), false);

  const roots = [
    path.join(process.cwd(), "src/components/institutionProjects"),
    path.join(process.cwd(), "src/lib/institutionProjects"),
    path.join(process.cwd(), "src/components/selection/ProjectSelectionSurface.tsx"),
  ];
  const sources = roots.flatMap((entry) => (entry.endsWith(".tsx") ? [entry] : sourceFiles(entry))).filter((file) => !file.endsWith(".verify.ts"));
  for (const file of sources) {
    const source = readFileSync(file, "utf8");
    assert.equal(source.includes("FontPicker"), false, file);
    assert.equal(source.includes("useFabricEditor"), false, file);
    assert.equal(source.includes("TextInspectorPanel"), false, file);
    assert.equal(/from ["']@\/data\/fonts\/catalog\.json["']/.test(source), false, file);
    assert.equal(source.includes("institution-fonts"), false, file);
  }

  console.log("fonts.verify: pass (300 families, Roboto styles, legacy id, unknown fallback)");
}

verifyFonts().catch((error) => {
  console.error(error);
  process.exit(1);
});
