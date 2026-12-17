import type { jsPDF } from "jspdf";
import type { CoverFields, InstitutionReport, ReportBlock, ReportFont, TextPaint } from "./types";

export type CatalogVariant = {
  id: string;
  label: string;
  weight: number;
  style: "normal" | "italic";
  fileUrl?: string;
};

export type CatalogFamily = {
  family: string;
  category?: string;
  variants: CatalogVariant[];
};

export type ResolvedFace = {
  family: string;
  style: string;
  weight: number;
  italic: boolean;
};

export const STANDARD_FONT_VARIANTS: CatalogVariant[] = [
  { id: "normal", label: "Regular", weight: 400, style: "normal" },
  { id: "bold", label: "Bold", weight: 700, style: "normal" },
  { id: "italic", label: "Italic", weight: 400, style: "italic" },
  { id: "bolditalic", label: "Bold Italic", weight: 700, style: "italic" },
];

/** Saved ids from the earlier local families. They now load from the catalog. */
const LEGACY_FAMILY: Record<string, string> = {
  lato: "Lato",
  poppins: "Poppins",
  "fira-sans": "Fira Sans",
  "pt-sans": "PT Sans",
  "pt-serif": "PT Serif",
  "crimson-text": "Crimson Text",
  spectral: "Spectral",
  "space-mono": "Space Mono",
  "courier-prime": "Courier Prime",
  "ibm-plex-mono": "IBM Plex Mono",
};

type CachedFace = { bytes: Uint8Array; base64: string; weight: number; italic: boolean };

const families = new Map<string, CatalogFamily>();
const cache = new Map<string, CachedFace>();
const inflight = new Map<string, Promise<void>>();
const facesReady = new Set<string>();
let catalogPromise: Promise<CatalogFamily[]> | null = null;

export class ProjectFontPendingError extends Error {
  readonly ids: readonly string[];

  constructor(ids: readonly string[]) {
    super(ids.length ? `Could not load ${ids.join(", ")}.` : "The selected font is not loaded.");
    this.name = "ProjectFontPendingError";
    this.ids = ids;
  }
}

export function isStandardFont(value: string | undefined): value is ReportFont {
  return value === "helvetica" || value === "times" || value === "courier";
}

export function loadFontCatalog(): Promise<CatalogFamily[]> {
  if (!catalogPromise) {
    catalogPromise = import("@/data/fonts/catalog.json").then((mod) => {
      const list = ((mod as { default?: CatalogFamily[] }).default ?? mod) as CatalogFamily[];
      for (const family of list) families.set(family.family, family);
      return list;
    });
  }
  return catalogPromise;
}

export function catalogFamilies(): CatalogFamily[] {
  return [...families.values()];
}

export function catalogFamily(value: string | undefined): CatalogFamily | null {
  if (!value) return null;
  return families.get(LEGACY_FAMILY[value] || value) || null;
}

export function projectFontLabel(value: string | undefined): string {
  if (!value || value === "helvetica") return "Helvetica";
  if (value === "times") return "Times";
  if (value === "courier") return "Courier";
  if (LEGACY_FAMILY[value]) return LEGACY_FAMILY[value];
  if (families.has(value)) return value;
  if (families.size > 0) return "Helvetica";
  return value;
}

export function cssFontFamily(value: string | undefined): string {
  const family = displayFamily(value);
  if (family === "times") return '"Times New Roman", Times, serif';
  if (family === "courier") return '"Courier New", Courier, monospace';
  if (family === "helvetica") return "Helvetica, Arial, sans-serif";
  const category = families.get(family)?.category;
  const fallback = category === "serif" ? "serif" : category === "monospace" ? "monospace" : "sans-serif";
  return `"${family}", ${fallback}`;
}

export function defaultCatalogVariant(family: CatalogFamily): CatalogVariant {
  return family.variants.find((variant) => variant.weight === 400 && variant.style === "normal") || family.variants[0];
}

export function catalogBoldTarget(family: CatalogFamily, weight: number, italic: boolean): CatalogVariant | null {
  const target = weight >= 600 ? 400 : 700;
  const style = italic ? "italic" : "normal";
  return family.variants.find((variant) => variant.weight === target && variant.style === style) || null;
}

export function catalogItalicTarget(family: CatalogFamily, weight: number, italic: boolean): CatalogVariant | null {
  const style = italic ? "normal" : "italic";
  return family.variants.find((variant) => variant.weight === weight && variant.style === style) || null;
}

export function paintIsBold(paint: TextPaint | undefined, heading = false): boolean {
  if (paint?.fontWeight != null) return paint.fontWeight >= 600;
  if (paint?.bold != null) return paint.bold;
  return heading;
}

export function paintIsItalic(paint: TextPaint | undefined): boolean {
  if (paint?.italic != null) return paint.italic;
  return Boolean(paint?.fontVariantId && paint.fontVariantId.endsWith("italic"));
}

type PaintSource = TextPaint & { fontFamily?: string };

export function resolvePaintFace(paint: PaintSource | undefined, headingBold = false): ResolvedFace {
  const stored = paint?.fontFamily;
  if (!stored || isStandardFont(stored)) {
    const bold = paint?.bold != null ? paint.bold : headingBold;
    const italic = Boolean(paint?.italic);
    const style = bold && italic ? "bolditalic" : bold ? "bold" : italic ? "italic" : "normal";
    return { family: stored || "helvetica", style, weight: bold ? 700 : 400, italic };
  }
  const family = catalogFamily(stored);
  if (!family) {
    if (families.size === 0) throw new ProjectFontPendingError([LEGACY_FAMILY[stored] || stored]);
    const bold = paint?.bold != null ? paint.bold : headingBold;
    const italic = Boolean(paint?.italic);
    const style = bold && italic ? "bolditalic" : bold ? "bold" : italic ? "italic" : "normal";
    return { family: "helvetica", style, weight: bold ? 700 : 400, italic };
  }
  const variant = variantFor(family, paint, headingBold);
  return { family: family.family, style: variant.id, weight: variant.weight, italic: variant.style === "italic" };
}

export function variantFor(family: CatalogFamily, paint: PaintSource | undefined, headingBold = false): CatalogVariant {
  if (paint?.fontVariantId) {
    const named = family.variants.find((variant) => variant.id === paint.fontVariantId);
    if (!named) throw new ProjectFontPendingError([`${family.family} ${paint.fontVariantId}`]);
    return named;
  }
  const italic = paintIsItalic(paint);
  const weight = paint?.fontWeight ?? (paintIsBold(paint, headingBold) ? 700 : 400);
  const match = family.variants.find((variant) => variant.weight === weight && variant.style === (italic ? "italic" : "normal"));
  if (!match) throw new ProjectFontPendingError([`${family.family} ${weight} ${italic ? "italic" : "normal"}`]);
  return match;
}

function displayFamily(value: string | undefined): string {
  if (!value || isStandardFont(value)) return value || "helvetica";
  const known = catalogFamily(value);
  if (known) return known.family;
  if (LEGACY_FAMILY[value]) return LEGACY_FAMILY[value];
  if (families.size === 0) return value;
  return "helvetica";
}

function visitPaints(report: InstitutionReport, visit: (paint: PaintSource, heading: boolean) => void) {
  const cover = (fields: CoverFields | undefined) => {
    if (!fields) return;
    for (const paint of Object.values(fields.fieldStyles || {})) if (paint) visit(paint, false);
    for (const row of fields.extraRows || []) visit(row, false);
  };
  cover(report.cover);
  for (const block of report.blocks) {
    visit(block, block.kind === "heading");
    cover(block.cover);
  }
}

function customNames(report: InstitutionReport): string[] {
  const names = new Set<string>();
  visitPaints(report, (paint) => {
    const name = paint.fontFamily;
    if (name && !isStandardFont(name)) names.add(name);
  });
  return [...names];
}

export function reportFontKey(report: InstitutionReport): string {
  const parts: string[] = [];
  visitPaints(report, (paint, heading) => {
    if (!paint.fontFamily || isStandardFont(paint.fontFamily)) return;
    parts.push([paint.fontFamily, paint.fontVariantId || "", paint.fontWeight ?? "", paint.bold ?? "", paint.italic ?? "", heading ? "h" : ""].join(":"));
  });
  return parts.join("|");
}

function faceKey(family: string, style: string): string {
  return `${family}::${style}`;
}

export function facesIn(report: InstitutionReport): ResolvedFace[] {
  const faces: ResolvedFace[] = [];
  const seen = new Set<string>();
  visitPaints(report, (paint, heading) => {
    if (!paint.fontFamily || isStandardFont(paint.fontFamily)) return;
    const face = resolvePaintFace(paint, heading);
    if (isStandardFont(face.family)) return;
    const key = faceKey(face.family, face.style);
    if (seen.has(key)) return;
    seen.add(key);
    faces.push(face);
  });
  return faces;
}

export function projectFontsReady(report: InstitutionReport): boolean {
  if (!customNames(report).length) return true;
  if (families.size === 0) return false;
  try {
    return facesIn(report).every((face) => cache.has(faceKey(face.family, face.style)));
  } catch {
    return false;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, Math.min(index + chunk, bytes.length)));
  }
  return btoa(binary);
}

function assertTrueType(bytes: Uint8Array, label: string) {
  if (bytes.length < 16 || bytes[0] !== 0 || bytes[1] !== 1 || bytes[2] !== 0 || bytes[3] !== 0) {
    throw new ProjectFontPendingError([`${label} is not an embeddable TrueType font.`]);
  }
}

async function proveEmbed(bytes: Uint8Array, family: string, style: string) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: false });
  const filename = `${family}-${style}.ttf`;
  pdf.addFileToVFS(filename, bytesToBase64(bytes));
  pdf.addFont(filename, family, style);
  selectPdfFont(pdf, family, style);
}

function withTimeout<T>(work: Promise<T>, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new ProjectFontPendingError([label])), 20000);
  });
  return Promise.race([work, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function decodeWoff2(bytes: Uint8Array, label: string): Promise<Uint8Array> {
  const loaded = await import("wawoff2/decompress");
  const decompress = typeof loaded === "function" ? loaded : loaded.default;
  if (typeof decompress !== "function") throw new ProjectFontPendingError([label]);
  return new Uint8Array(await withTimeout(decompress(bytes), label));
}

async function installFace(family: CatalogFamily, variant: CatalogVariant): Promise<void> {
  const key = faceKey(family.family, variant.id);
  if (cache.has(key)) {
    await ensureScreenFace(family, variant, cache.get(key)!);
    return;
  }
  const pending = inflight.get(key);
  if (pending) {
    await pending;
    return;
  }
  const work = (async () => {
    if (!variant.fileUrl) throw new ProjectFontPendingError([`${family.family} ${variant.label} has no font file.`]);
    const response = await fetch(variant.fileUrl);
    if (!response.ok) throw new ProjectFontPendingError([`${family.family} ${variant.label}`]);
    const decoded = await decodeWoff2(new Uint8Array(await response.arrayBuffer()), `${family.family} ${variant.label}`);
    assertTrueType(decoded, `${family.family} ${variant.label}`);
    await proveEmbed(decoded, family.family, variant.id);
    const cached = { bytes: decoded, base64: bytesToBase64(decoded), weight: variant.weight, italic: variant.style === "italic" };
    cache.set(key, cached);
    await ensureScreenFace(family, variant, cached);
  })();
  inflight.set(key, work);
  try {
    await work;
  } finally {
    inflight.delete(key);
  }
}

function faceBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function ensureScreenFace(family: CatalogFamily, variant: CatalogVariant, cached: CachedFace) {
  const key = faceKey(family.family, variant.id);
  if (typeof FontFace === "undefined" || typeof document === "undefined" || facesReady.has(key)) return;
  const face = new FontFace(family.family, faceBuffer(cached.bytes), {
    weight: String(variant.weight),
    style: variant.style,
  });
  await face.load();
  document.fonts.add(face);
  facesReady.add(key);
}

export async function ensureReportFonts(report: InstitutionReport): Promise<void> {
  if (!customNames(report).length) return;
  await loadFontCatalog();
  const faces = facesIn(report);
  await Promise.all(faces.map(async (face) => {
    const family = families.get(face.family);
    const variant = family?.variants.find((item) => item.id === face.style);
    if (!family || !variant) throw new ProjectFontPendingError([`${face.family} ${face.style}`]);
    await installFace(family, variant);
  }));
}

export async function ensureCatalogVariant(familyName: string, variantId: string): Promise<void> {
  await loadFontCatalog();
  const family = families.get(familyName);
  const variant = family?.variants.find((item) => item.id === variantId);
  if (!family || !variant) throw new ProjectFontPendingError([`${familyName} ${variantId}`]);
  await installFace(family, variant);
}

export function selectPdfFont(pdf: jsPDF, family: string, style: string) {
  const list = pdf.getFontList();
  const styles = list[family] || list[family.toLowerCase()];
  if (!styles?.includes(style)) throw new ProjectFontPendingError([`${family} ${style}`]);
  pdf.setFont(family, style);
}

export function registerLayoutFonts(pdf: jsPDF, lines: Array<{ fontFamily: string; fontStyle: string }>) {
  const needed = new Set<string>();
  for (const line of lines) {
    if (!line.fontFamily || isStandardFont(line.fontFamily)) continue;
    needed.add(faceKey(line.fontFamily, line.fontStyle));
  }
  for (const key of needed) {
    const cached = cache.get(key);
    if (!cached) throw new ProjectFontPendingError([key]);
    const split = key.indexOf("::");
    const family = key.slice(0, split);
    const style = key.slice(split + 2);
    const filename = `${encodeURIComponent(key)}.ttf`;
    if (!pdf.existsFileInVFS(filename)) pdf.addFileToVFS(filename, cached.base64);
    const present = new Set((pdf.getFontList()[family] || pdf.getFontList()[family.toLowerCase()] || []) as string[]);
    if (!present.has(style)) pdf.addFont(filename, family, style);
  }
}

export function blockFace(block: ReportBlock): ResolvedFace {
  return resolvePaintFace(block, block.kind === "heading");
}
