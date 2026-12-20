/**
 * Map a DOM node to a fixed attribution category.
 * Selectors, text, URLs, and IDs are never returned.
 */

export const ATTRIBUTION_CATEGORIES = [
  "text",
  "image",
  "ad_container",
  "button",
  "link",
  "input",
  "card",
  "other",
] as const;

export type AttributionCategory = (typeof ATTRIBUTION_CATEGORIES)[number];

const TEXT_TAGS = new Set([
  "P",
  "SPAN",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "LI",
  "LABEL",
  "STRONG",
  "EM",
  "SMALL",
  "BLOCKQUOTE",
  "FIGCAPTION",
  "TD",
  "TH",
  "DT",
  "DD",
]);

function asElement(node: Node | null | undefined): Element | null {
  if (!node) return null;
  if (node instanceof Element) return node;
  return node.parentElement;
}

function isAdContainer(el: Element): boolean {
  if (el.classList.contains("adsbygoogle")) return true;
  if (el.tagName === "INS" && el.classList.contains("adsbygoogle")) return true;
  const id = el.id.toLowerCase();
  if (id.includes("google_ads") || id.startsWith("aswift_")) return true;
  if (el.tagName === "IFRAME") {
    const src = (el.getAttribute("src") || "").toLowerCase();
    if (
      src.includes("googlesyndication.com") ||
      src.includes("doubleclick.net") ||
      src.includes("googleads.")
    ) {
      return true;
    }
  }
  return Boolean(el.closest("ins.adsbygoogle, [id^='aswift_'], [id*='google_ads']"));
}

function isHomeAppCard(el: Element): boolean {
  const link = el.closest("a");
  if (!link) return false;
  return Boolean(link.closest("[aria-labelledby='home-apps-heading']"));
}

export function attributionCategoryFromNode(
  node: Node | null | undefined
): AttributionCategory {
  const el = asElement(node);
  if (!el) return "other";
  if (isAdContainer(el)) return "ad_container";
  if (isHomeAppCard(el)) return "card";

  const tag = el.tagName;
  if (tag === "IMG" || tag === "IMAGE" || tag === "PICTURE" || tag === "SVG" || tag === "VIDEO") {
    return "image";
  }
  if (tag === "BUTTON" || el.getAttribute("role") === "button") return "button";
  if (tag === "A") return "link";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return "input";
  if (TEXT_TAGS.has(tag)) return "text";
  if (el.closest("a")) return "link";
  if (el.closest("button, [role='button']")) return "button";
  return "other";
}

/** Always return an allowlisted category so the library never falls back to a CSS selector. */
export function generateAttributionCategory(node: Node | null): AttributionCategory {
  return attributionCategoryFromNode(node);
}

export function allowlistedAttributionCategory(
  value: string | undefined
): AttributionCategory {
  if (value && (ATTRIBUTION_CATEGORIES as readonly string[]).includes(value)) {
    return value as AttributionCategory;
  }
  return "other";
}
