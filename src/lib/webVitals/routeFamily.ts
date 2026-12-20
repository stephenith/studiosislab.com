/**
 * Fixed route families for Web Vitals events.
 * The raw path is used only to choose a family. It is never sent to GA4.
 */

export const ROUTE_FAMILIES = [
  "home",
  "resume_template",
  "resume_hub",
  "resume_editor",
  "esign",
  "invoice",
  "prompts",
  "projects",
  "games",
  "marketing",
  "other",
] as const;

export type RouteFamily = (typeof ROUTE_FAMILIES)[number];

const RESUME_HUB_PATHS = new Set([
  "/resume",
  "/resume/start",
  "/resume/generate",
  "/resume/recents",
]);

const MARKETING_PREFIXES = [
  "/about",
  "/faq",
  "/help",
  "/blog",
  "/privacy-policy",
  "/terms-and-conditions",
  "/contact",
  "/security",
  "/resume-builder",
  "/login",
  "/dashboard",
  "/settings",
];

function normalizePath(pathname: string): string {
  if (!pathname) return "/";
  const trimmed = pathname.split("?")[0]?.split("#")[0] ?? "/";
  if (trimmed.length > 1 && trimmed.endsWith("/")) return trimmed.slice(0, -1);
  return trimmed || "/";
}

function startsWithPath(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function routeFamilyFromPath(pathname: string): RouteFamily {
  const path = normalizePath(pathname);

  if (path === "/") return "home";
  if (RESUME_HUB_PATHS.has(path)) return "resume_hub";
  if (path.startsWith("/resume/") && path.split("/").length === 3) {
    return "resume_template";
  }
  if (startsWithPath(path, "/editor")) return "resume_editor";
  if (
    startsWithPath(path, "/tools/invoice") ||
    path === "/tools/invoice"
  ) {
    return "invoice";
  }
  if (
    startsWithPath(path, "/tools/esign") ||
    startsWithPath(path, "/esign-online") ||
    path === "/tools"
  ) {
    return "esign";
  }
  if (startsWithPath(path, "/prompts")) return "prompts";
  if (startsWithPath(path, "/projects")) return "projects";
  if (startsWithPath(path, "/games")) return "games";
  if (MARKETING_PREFIXES.some((prefix) => startsWithPath(path, prefix))) {
    return "marketing";
  }
  return "other";
}

export function routeFamilyFromNavigationUrl(
  navigationUrl: string | undefined,
  fallbackPath: string
): RouteFamily {
  if (!navigationUrl) return routeFamilyFromPath(fallbackPath);
  try {
    const parsed = new URL(navigationUrl, "https://studiosislab.com");
    return routeFamilyFromPath(parsed.pathname);
  } catch {
    return "other";
  }
}
