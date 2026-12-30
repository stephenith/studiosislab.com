import { ensureFontLoaded } from "@/lib/fonts/fontLoader";

export type MobileFontVariant = {
  weight: number;
  style: "normal" | "italic";
  fileUrl?: string;
  label?: string;
};

export type MobileFontFamily = {
  family: string;
  variants: MobileFontVariant[];
};

export type MobileTextFontFace = {
  family: string;
  weight: number;
  style: "normal" | "italic";
};

const FALLBACK_FAMILIES = ["Poppins", "Inter"];

let catalogPromise: Promise<MobileFontFamily[]> | null = null;

export function loadMobileFontCatalog(): Promise<MobileFontFamily[]> {
  if (!catalogPromise) {
    catalogPromise = import("@/data/fonts/catalog.json")
      .then((mod) => {
        const catalog = ((mod as { default?: MobileFontFamily[] }).default || mod) as MobileFontFamily[];
        return Array.isArray(catalog) ? catalog : [];
      })
      .catch(() => []);
  }
  return catalogPromise;
}

export function mobileFontWeightLabel(weight: number): string {
  switch (weight) {
    case 100:
      return "Thin";
    case 200:
      return "Extra Light";
    case 300:
      return "Light";
    case 400:
      return "Regular";
    case 500:
      return "Medium";
    case 600:
      return "Semibold";
    case 700:
      return "Bold";
    case 800:
      return "Extra Bold";
    case 900:
      return "Black";
    default:
      return String(weight);
  }
}

export function mobileFontFamilyOptions(catalog: MobileFontFamily[], currentFamily: string): string[] {
  const names = catalog.map((font) => font.family).filter(Boolean);
  const unique = Array.from(new Set(names)).sort((a, b) => a.localeCompare(b));
  const options = unique.length ? unique : [...FALLBACK_FAMILIES];
  if (currentFamily && !options.includes(currentFamily)) return [currentFamily, ...options];
  return options;
}

export function mobileFontWeightsForFamily(
  catalog: MobileFontFamily[],
  family: string,
  style: "normal" | "italic",
  currentWeight: number
): number[] {
  const font = catalog.find((item) => item.family === family);
  const variants = font?.variants || [];
  const styled = variants.filter((variant) => variant.style === style);
  const source = styled.length ? styled : variants.filter((variant) => variant.style === "normal");
  const weights = Array.from(
    new Set(source.map((variant) => Number(variant.weight)).filter((weight) => weight >= 100 && weight <= 900))
  ).sort((a, b) => a - b);
  if (!font) {
    const fallback = Array.from(new Set([currentWeight || 400, 400, 700])).sort((a, b) => a - b);
    return fallback;
  }
  if (currentWeight && !weights.includes(currentWeight)) weights.push(currentWeight);
  weights.sort((a, b) => a - b);
  return weights.length ? weights : [currentWeight || 400];
}

export function nearestMobileFontWeight(weights: number[], target: number): number {
  if (!weights.length) return target || 400;
  return weights.reduce((best, weight) => (Math.abs(weight - target) < Math.abs(best - target) ? weight : best), weights[0]);
}

export function nextMobileBoldWeight(currentWeight: number, weights: number[]): number {
  const available = weights.length ? weights : [400, 700];
  if (currentWeight >= 600) {
    if (available.includes(400)) return 400;
    return available[0];
  }
  if (available.includes(700)) return 700;
  const heavier = available.filter((weight) => weight >= 600);
  return heavier[0] ?? available[available.length - 1];
}

export function pickMobileFontVariant(
  font: MobileFontFamily | undefined,
  weight: number,
  style: "normal" | "italic"
): MobileFontVariant {
  const variants = font?.variants || [];
  return (
    variants.find((variant) => variant.weight === weight && variant.style === style) ||
    variants.find((variant) => variant.weight === weight && variant.style === "normal") ||
    variants.find((variant) => variant.weight === 400 && variant.style === style) ||
    variants[0] || { weight: weight || 400, style }
  );
}

export async function ensureMobileTextFont(
  family: string,
  weight: number,
  style: "normal" | "italic"
): Promise<void> {
  const catalog = await loadMobileFontCatalog();
  const font = catalog.find((item) => item.family === family);
  const variant = pickMobileFontVariant(font, weight, style);
  await ensureFontLoaded(family, variant);
}

function collectSnapshotTextFonts(nodes: unknown, into: Map<string, MobileTextFontFace>): void {
  if (!Array.isArray(nodes)) return;
  for (const node of nodes) {
    if (!node || typeof node !== "object") continue;
    const record = node as {
      fontFamily?: unknown;
      fontWeight?: unknown;
      fontStyle?: unknown;
      objects?: unknown;
    };
    const family = typeof record.fontFamily === "string" ? record.fontFamily.trim() : "";
    if (family) {
      const weight = Number(record.fontWeight || 400) || 400;
      const style = record.fontStyle === "italic" ? "italic" : "normal";
      into.set(`${family}-${weight}-${style}`, { family, weight, style });
    }
    if (Array.isArray(record.objects)) collectSnapshotTextFonts(record.objects, into);
  }
}

export async function ensureSnapshotTextFontsLoaded(objects: unknown): Promise<void> {
  const faces = new Map<string, MobileTextFontFace>();
  collectSnapshotTextFonts(objects, faces);
  if (!faces.size) return;
  await Promise.all(
    [...faces.values()].map((face) => ensureMobileTextFont(face.family, face.weight, face.style).catch(() => undefined))
  );
}
