/**
 * Validates `next` after login: same-origin relative paths only (no open redirects).
 */

export function isSafeInternalNextPath(path: string): boolean {
  const t = path.trim();
  if (!t.startsWith("/")) return false;
  if (t.startsWith("//")) return false;
  if (t.includes("://")) return false;
  if (t.includes("\\")) return false;
  const q = t.indexOf("?");
  const pathOnly = q === -1 ? t : t.slice(0, q);
  if (pathOnly.includes("//")) return false;
  if (pathOnly.includes("@")) return false;
  return true;
}

/** Ads click parameters copied onto `/login` itself. Other query keys stay inside `next` only. */
const LOGIN_AD_QUERY_KEYS = ["gclid", "gad_source", "gad_campaignid"] as const;

/** Client-only: current path for `next`, plus present ads parameters as real query keys. */
export function getLoginRedirectUrl(): string {
  if (typeof window === "undefined") return "/login";
  const path = `${window.location.pathname}${window.location.search}`;
  if (!isSafeInternalNextPath(path)) return "/login";

  const params = new URLSearchParams();
  params.set("next", path);
  const incoming = new URLSearchParams(window.location.search);
  for (const key of LOGIN_AD_QUERY_KEYS) {
    if (!incoming.has(key)) continue;
    const value = incoming.get(key);
    if (value === null) continue;
    params.append(key, value);
  }
  return `/login?${params.toString()}`;
}
