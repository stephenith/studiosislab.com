/**
 * Homepage-only logo paths (`public/`). Use LIGHT on white/dot background;
 * swap to DARK when a homepage theme toggle is added.
 */
export const HOME_LOGOS_LIGHT = {
  header: "/Studiosis.Lab%20Black%20logo.png",
  heroLab: "/LAB-black-logo.webp",
} as const;

/** Reserved for dark homepage background — wire when theme is implemented. */
export const HOME_LOGOS_DARK = {
  header: "/Studiosis.Lab%20White%20logo.png",
  heroLab: "/Lab%20White%20logo.png",
} as const;

/** Official Studiosis.lab wordmark for authorized mobile editor headers only. */
export const EDITOR_WORDMARK_WHITE = "/branding/editor/studiosislab-editor-white.webp";
export const EDITOR_WORDMARK_BLACK = "/branding/editor/studiosislab-editor-black.webp";

/** Official black Lab mark for branded loading indicators on light backgrounds. */
export const LOADER_LAB_MARK = "/LAB-black-logo.webp";
