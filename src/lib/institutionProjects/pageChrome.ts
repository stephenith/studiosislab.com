import type { InstitutionReport, PageBorderStyle, PageChrome, PageChromeSettings, PageMarginsMm } from "./types";

export const DEFAULT_BORDER_INSET_MM: PageMarginsMm = { top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 };

export const DEFAULT_PAGE_CHROME: PageChrome = {
  border: "none",
  borderThicknessMm: 0.6,
  borderColor: "#141414",
  borderOpacity: 1,
  borderInsetMm: { ...DEFAULT_BORDER_INSET_MM },
  guides: false,
  guideOpacity: 0.35,
};

export const BORDER_THICKNESS_MM = [0.3, 0.6, 1, 1.5] as const;

export const PAGE_BORDER_STYLES: Array<{ value: PageBorderStyle; label: string }> = [
  { value: "none", label: "None" },
  { value: "single", label: "Single line" },
  { value: "double", label: "Double line" },
  { value: "dotted", label: "Dotted line" },
];

/** Outer edge of the border, in millimetres from the physical page edge. */
export const PAGE_BORDER_INSET_MM = 2.5;
export const BORDER_INSET_MM = [2.5, 5, 8, 12, 16, 20] as const;
export const GUIDE_PITCH_MM = 8;
export const GUIDE_STROKE_MM = 0.15;
export const GUIDE_COLOR = "#3F3F46";
export const BORDER_DASH_MM = [0.9, 1.2] as const;

const BORDER_VALUES = new Set<PageBorderStyle>(["none", "single", "double", "dotted"]);

export type PageFrame = {
  x: number;
  y: number;
  width: number;
  height: number;
  dotted: boolean;
};

export type GuideLine = {
  x1: number;
  x2: number;
  y: number;
};

function clamp01(value: unknown, fallback: number): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(1, Math.max(0, Math.round(number * 100) / 100));
}

function nearestInset(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return PAGE_BORDER_INSET_MM;
  let best: number = PAGE_BORDER_INSET_MM;
  let distance = Infinity;
  for (const option of BORDER_INSET_MM) {
    const gap = Math.abs(option - number);
    if (gap < distance) {
      distance = gap;
      best = option;
    }
  }
  return best;
}

function readInset(value: unknown): PageMarginsMm {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    top: nearestInset(raw.top),
    right: nearestInset(raw.right),
    bottom: nearestInset(raw.bottom),
    left: nearestInset(raw.left),
  };
}

function nearestThickness(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return 0.6;
  let best: number = 0.6;
  let distance = Infinity;
  for (const option of BORDER_THICKNESS_MM) {
    const gap = Math.abs(option - number);
    if (gap < distance) {
      distance = gap;
      best = option;
    }
  }
  return distance <= 0.05 ? best : 0.6;
}

function isChromeKey(key: string): boolean {
  if (key.length < 1 || key.length > 180) return false;
  if (key === "cover" || key === "flow") return true;
  return /^(?:block|after|section):[A-Za-z0-9_-]+$/.test(key) || /^continue:[A-Za-z0-9_-]+:[1-9]\d{0,3}$/.test(key);
}

export function sanitizePageChrome(value: unknown): PageChrome | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const border = BORDER_VALUES.has(raw.border as PageBorderStyle) ? (raw.border as PageBorderStyle) : "none";
  const color = typeof raw.borderColor === "string" && /^#[0-9a-fA-F]{6}$/.test(raw.borderColor) ? raw.borderColor : DEFAULT_PAGE_CHROME.borderColor;
  return {
    border,
    borderThicknessMm: nearestThickness(raw.borderThicknessMm),
    borderColor: color,
    borderOpacity: clamp01(raw.borderOpacity, DEFAULT_PAGE_CHROME.borderOpacity),
    borderInsetMm: readInset(raw.borderInsetMm),
    guides: raw.guides === true,
    guideOpacity: clamp01(raw.guideOpacity, DEFAULT_PAGE_CHROME.guideOpacity),
  };
}

export function sanitizePageChromeSettings(value: unknown): PageChromeSettings | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  if (!("style" in raw) && !("applyToAll" in raw) && !("overrides" in raw)) return undefined;
  const style = sanitizePageChrome(raw.style) ?? { ...DEFAULT_PAGE_CHROME };
  const overrides: Record<string, PageChrome> = {};
  if (raw.overrides && typeof raw.overrides === "object") {
    for (const [key, item] of Object.entries(raw.overrides as Record<string, unknown>)) {
      if (!isChromeKey(key)) continue;
      const chrome = sanitizePageChrome(item);
      if (chrome) overrides[key] = chrome;
    }
  }
  return {
    applyToAll: raw.applyToAll === true,
    style,
    ...(Object.keys(overrides).length ? { overrides } : {}),
  };
}

export function resolvePageChrome(settings: PageChromeSettings | undefined, key: string): PageChrome {
  if (!settings) return DEFAULT_PAGE_CHROME;
  if (settings.applyToAll) return settings.style;
  return settings.overrides?.[key] ?? DEFAULT_PAGE_CHROME;
}

export function withChromePatch(current: PageChrome, patch: Partial<PageChrome>): PageChrome {
  const { borderInsetMm: insetPatch, ...rest } = patch;
  const currentInset = { ...(current.borderInsetMm ?? DEFAULT_BORDER_INSET_MM) };
  const next: PageChrome = { ...current, ...rest, borderInsetMm: currentInset };
  if (insetPatch) {
    next.borderInsetMm = {
      top: nearestInset(insetPatch.top ?? currentInset.top),
      right: nearestInset(insetPatch.right ?? currentInset.right),
      bottom: nearestInset(insetPatch.bottom ?? currentInset.bottom),
      left: nearestInset(insetPatch.left ?? currentInset.left),
    };
  }
  if (patch.borderColor != null && !/^#[0-9a-fA-F]{6}$/.test(patch.borderColor)) next.borderColor = current.borderColor;
  if (patch.border && patch.border !== "none" && current.border === "none" && patch.borderThicknessMm == null) next.borderThicknessMm = 0.6;
  if (patch.borderThicknessMm != null) next.borderThicknessMm = nearestThickness(patch.borderThicknessMm);
  if (patch.borderOpacity != null) next.borderOpacity = clamp01(patch.borderOpacity, current.borderOpacity);
  if (patch.guideOpacity != null) next.guideOpacity = clamp01(patch.guideOpacity, current.guideOpacity);
  return next;
}

export function pageChromeForEdit(current: PageChromeSettings | undefined, key: string, patch: Partial<PageChrome>): PageChromeSettings {
  const applyToAll = current?.applyToAll === true;
  const base = applyToAll ? (current?.style ?? { ...DEFAULT_PAGE_CHROME }) : resolvePageChrome(current, key);
  const next = withChromePatch(base, patch);
  if (applyToAll) return { applyToAll: true, style: next };
  return {
    applyToAll: false,
    style: current?.style ? { ...current.style } : { ...DEFAULT_PAGE_CHROME },
    overrides: { ...(current?.overrides ?? {}), [key]: next },
  };
}

export function pageChromeForToggle(
  current: PageChromeSettings | undefined,
  pages: Array<{ chromeKey: string }>,
  selectedKey: string,
  checked: boolean,
): PageChromeSettings {
  if (checked) return { applyToAll: true, style: { ...resolvePageChrome(current, selectedKey) } };
  const overrides: Record<string, PageChrome> = {};
  for (const page of pages) overrides[page.chromeKey] = { ...resolvePageChrome(current, page.chromeKey) };
  return {
    applyToAll: false,
    style: current?.style ? { ...current.style } : { ...DEFAULT_PAGE_CHROME },
    overrides,
  };
}

export function guideLines(pageWidth: number, pageHeight: number, margins: PageMarginsMm): GuideLine[] {
  const bottom = pageHeight - margins.bottom;
  const lines: GuideLine[] = [];
  for (let step = 1; ; step += 1) {
    const y = margins.top + step * GUIDE_PITCH_MM;
    if (y >= bottom - 0.01) break;
    lines.push({ x1: margins.left, x2: pageWidth - margins.right, y });
  }
  return lines;
}

export function borderFrames(pageWidth: number, pageHeight: number, chrome: PageChrome): PageFrame[] {
  if (chrome.border === "none" || chrome.borderThicknessMm <= 0 || pageWidth <= 0 || pageHeight <= 0) return [];
  const inset = chrome.borderInsetMm ?? DEFAULT_BORDER_INSET_MM;
  const half = chrome.borderThicknessMm / 2;
  const frame = (extra: number, dotted: boolean): PageFrame | null => {
    const left = inset.left + half + extra;
    const top = inset.top + half + extra;
    const right = inset.right + half + extra;
    const bottom = inset.bottom + half + extra;
    const width = pageWidth - left - right;
    const height = pageHeight - top - bottom;
    if (width <= 0 || height <= 0) return null;
    return { x: left, y: top, width, height, dotted };
  };
  const outer = frame(0, chrome.border === "dotted");
  if (!outer) return [];
  const frames = [outer];
  if (chrome.border === "double") {
    const inner = frame(chrome.borderThicknessMm * 2, false);
    if (inner) frames.push(inner);
  }
  return frames;
}

export function pageChromePayload(report: InstitutionReport): PageChromeSettings | undefined {
  return sanitizePageChromeSettings(report.pageChrome);
}
