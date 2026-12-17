import type { jsPDF } from "jspdf";
import type { CoverFields, InstitutionReport, ReportFont } from "./types";

/**
 * Institution Projects faces whose static regular, bold, italic, and bold-italic
 * files and SIL Open Font License 1.1 text were read from the Google Fonts
 * repository. Helvetica, Times, and Courier stay on jsPDF's built-in fonts.
 */
export const PROJECT_FONTS = [
  { id: "lato", label: "Lato", cssFamily: "Lato", generic: "sans-serif", postScript: { normal: "Lato-Regular", bold: "Lato-Bold", italic: "Lato-Italic", bolditalic: "Lato-BoldItalic" } },
  { id: "poppins", label: "Poppins", cssFamily: "Poppins", generic: "sans-serif", postScript: { normal: "Poppins-Regular", bold: "Poppins-Bold", italic: "Poppins-Italic", bolditalic: "Poppins-BoldItalic" } },
  { id: "fira-sans", label: "Fira Sans", cssFamily: "Fira Sans", generic: "sans-serif", postScript: { normal: "FiraSans-Regular", bold: "FiraSans-Bold", italic: "FiraSans-Italic", bolditalic: "FiraSans-BoldItalic" } },
  { id: "pt-sans", label: "PT Sans", cssFamily: "PT Sans", generic: "sans-serif", postScript: { normal: "PTSans-Regular", bold: "PTSans-Bold", italic: "PTSans-Italic", bolditalic: "PTSans-BoldItalic" } },
  { id: "pt-serif", label: "PT Serif", cssFamily: "PT Serif", generic: "serif", postScript: { normal: "PTSerif-Regular", bold: "PTSerif-Bold", italic: "PTSerif-Italic", bolditalic: "PTSerif-BoldItalic" } },
  { id: "crimson-text", label: "Crimson Text", cssFamily: "Crimson Text", generic: "serif", postScript: { normal: "CrimsonText-Regular", bold: "CrimsonText-Bold", italic: "CrimsonText-Italic", bolditalic: "CrimsonText-BoldItalic" } },
  { id: "spectral", label: "Spectral", cssFamily: "Spectral", generic: "serif", postScript: { normal: "Spectral-Regular", bold: "Spectral-Bold", italic: "Spectral-Italic", bolditalic: "Spectral-BoldItalic" } },
  { id: "space-mono", label: "Space Mono", cssFamily: "Space Mono", generic: "monospace", postScript: { normal: "SpaceMono-Regular", bold: "SpaceMono-Bold", italic: "SpaceMono-Italic", bolditalic: "SpaceMono-BoldItalic" } },
  { id: "courier-prime", label: "Courier Prime", cssFamily: "Courier Prime", generic: "monospace", postScript: { normal: "CourierPrime-Regular", bold: "CourierPrime-Bold", italic: "CourierPrime-Italic", bolditalic: "CourierPrime-BoldItalic" } },
  { id: "ibm-plex-mono", label: "IBM Plex Mono", cssFamily: "IBM Plex Mono", generic: "monospace", postScript: { normal: "IBMPlexMono-Regular", bold: "IBMPlexMono-Bold", italic: "IBMPlexMono-Italic", bolditalic: "IBMPlexMono-BoldItalic" } },
] as const;

export type ProjectFontId = (typeof PROJECT_FONTS)[number]["id"];
export type ProjectFontStyle = "normal" | "bold" | "italic" | "bolditalic";

type AssertProjectFontId = ProjectFontId extends ReportFont ? true : never;
const projectFontIdIsReportFont: AssertProjectFontId = true;
void projectFontIdIsReportFont;

const FILE_STYLES = [
  { file: "regular", pdf: "normal", weight: "400", css: "normal" },
  { file: "bold", pdf: "bold", weight: "700", css: "normal" },
  { file: "italic", pdf: "italic", weight: "400", css: "italic" },
  { file: "bolditalic", pdf: "bolditalic", weight: "700", css: "italic" },
] as const;

type FileStyle = (typeof FILE_STYLES)[number]["file"];

type CachedFamily = {
  bytes: Record<FileStyle, Uint8Array>;
  base64: Record<FileStyle, string>;
};

const byId = new Map<string, (typeof PROJECT_FONTS)[number]>(PROJECT_FONTS.map((font) => [font.id, font]));
const cache = new Map<string, CachedFamily>();
const facesReady = new Set<string>();

export class ProjectFontPendingError extends Error {
  readonly ids: readonly string[];

  constructor(ids: readonly string[]) {
    const labels = ids.map((id) => byId.get(id)?.label || id);
    super(labels.length ? `Could not load ${labels.join(", ")}.` : "The selected font is not loaded.");
    this.name = "ProjectFontPendingError";
    this.ids = ids;
  }
}

export function isProjectFontId(value: string | undefined): value is ProjectFontId {
  return Boolean(value && byId.has(value));
}

/** Known families stay themselves. A missing or unknown stored id stays Helvetica. */
export function resolveReportFont(value: string | undefined): ReportFont {
  if (value === "helvetica" || value === "times" || value === "courier") return value;
  if (isProjectFontId(value)) return value;
  return "helvetica";
}

export function projectFontLabel(value: string | undefined): string {
  const resolved = resolveReportFont(value);
  if (resolved === "times") return "Times";
  if (resolved === "courier") return "Courier";
  if (resolved === "helvetica") return "Helvetica";
  return byId.get(resolved)?.label || "Helvetica";
}

export function projectFontPostScript(id: string, style: ProjectFontStyle): string | null {
  const font = byId.get(id);
  return font ? font.postScript[style] : null;
}

/** The three built-in stacks stay exact. Added families use the same files as the PDF. */
export function cssFontFamily(value: string | undefined): string {
  const resolved = resolveReportFont(value);
  if (resolved === "times") return '"Times New Roman", Times, serif';
  if (resolved === "courier") return '"Courier New", Courier, monospace';
  if (resolved === "helvetica") return "Helvetica, Arial, sans-serif";
  const font = byId.get(resolved);
  if (!font) return "Helvetica, Arial, sans-serif";
  return `"${font.cssFamily}", ${font.generic}`;
}

function consider(value: string | undefined, into: Set<ProjectFontId>) {
  if (isProjectFontId(value)) into.add(value);
}

function considerCover(fields: CoverFields | undefined, into: Set<ProjectFontId>) {
  if (!fields) return;
  for (const paint of Object.values(fields.fieldStyles || {})) consider(paint?.fontFamily, into);
  for (const row of fields.extraRows || []) consider(row.fontFamily, into);
}

export function projectFontIdsIn(report: InstitutionReport): ProjectFontId[] {
  const ids = new Set<ProjectFontId>();
  considerCover(report.cover, ids);
  for (const block of report.blocks) {
    consider(block.fontFamily, ids);
    considerCover(block.cover, ids);
  }
  return [...ids];
}

export function projectFontsReady(ids: readonly string[]): boolean {
  return ids.every((id) => !isProjectFontId(id) || cache.has(id));
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, Math.min(index + chunk, bytes.length)));
  }
  return btoa(binary);
}

export function installProjectFontBytes(
  id: string,
  files: Record<FileStyle, Uint8Array>,
): void {
  if (!isProjectFontId(id)) throw new Error(`Unknown project font ${id}.`);
  cache.set(id, {
    bytes: files,
    base64: {
      regular: bytesToBase64(files.regular),
      bold: bytesToBase64(files.bold),
      italic: bytesToBase64(files.italic),
      bolditalic: bytesToBase64(files.bolditalic),
    },
  });
}

function faceBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function ensureFaces(id: ProjectFontId): Promise<void> {
  if (typeof FontFace === "undefined" || typeof document === "undefined" || facesReady.has(id)) return;
  const font = byId.get(id);
  const cached = cache.get(id);
  if (!font || !cached) throw new ProjectFontPendingError([id]);
  const faces = FILE_STYLES.map((style) => new FontFace(font.cssFamily, faceBuffer(cached.bytes[style.file]), { weight: style.weight, style: style.css }));
  await Promise.all(faces.map((face) => face.load()));
  for (const face of faces) document.fonts.add(face);
  facesReady.add(id);
}

async function loadFamily(id: ProjectFontId): Promise<void> {
  if (cache.has(id)) {
    await ensureFaces(id);
    return;
  }
  const files = {} as Record<FileStyle, Uint8Array>;
  await Promise.all(FILE_STYLES.map(async (style) => {
    const response = await fetch(`/institution-fonts/${id}/${style.file}.ttf`);
    if (!response.ok) throw new ProjectFontPendingError([id]);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length < 16 || bytes[0] !== 0 || bytes[1] !== 1 || bytes[2] !== 0 || bytes[3] !== 0) {
      throw new ProjectFontPendingError([id]);
    }
    files[style.file] = bytes;
  }));
  installProjectFontBytes(id, files);
  await ensureFaces(id);
}

/** Fetches only the families a report uses, then registers them for screen text before layout. */
export async function ensureProjectFonts(ids: readonly string[]): Promise<void> {
  const needed = [...new Set(ids.filter(isProjectFontId))];
  const missing = needed.filter((id) => !cache.has(id));
  if (!missing.length) {
    await Promise.all(needed.map((id) => ensureFaces(id)));
    return;
  }
  if (typeof window === "undefined") throw new ProjectFontPendingError(missing);
  await Promise.all(missing.map((id) => loadFamily(id)));
}

export function registerProjectFonts(pdf: jsPDF, ids: readonly string[]): void {
  for (const id of ids) {
    if (!isProjectFontId(id)) continue;
    const cached = cache.get(id);
    if (!cached) throw new ProjectFontPendingError([id]);
    const present = new Set(pdf.getFontList()[id] || []);
    for (const style of FILE_STYLES) {
      const filename = `${id}-${style.file}.ttf`;
      if (!pdf.existsFileInVFS(filename)) pdf.addFileToVFS(filename, cached.base64[style.file]);
      if (!present.has(style.pdf)) {
        pdf.addFont(filename, id, style.pdf);
        present.add(style.pdf);
      }
    }
  }
}
