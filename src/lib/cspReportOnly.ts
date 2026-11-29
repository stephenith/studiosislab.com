/**
 * Preview-only Content-Security-Policy-Report-Only.
 *
 * Attached only when Vercel builds a Preview deployment
 * (`VERCEL=1` and `VERCEL_ENV=preview`). Production builds omit this header.
 * Do not Promote a Preview deployment to Production; Production must rebuild
 * with `VERCEL_ENV=production`.
 *
 * No enforcing Content-Security-Policy. No reporting collector.
 * `'unsafe-inline'` / `'unsafe-eval'` are omitted on purpose so expected
 * inline/eval use is visible as Report-Only violations instead of silenced.
 *
 * Unresolved (not guessed into this policy):
 * - Tags inside GTM-PZWQCCDC (Ads, Floodlight, Custom JavaScript, extra hosts)
 * - Exact `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` if it is not `*.firebaseapp.com` / `*.web.app`
 * - AdSense `pagead2.googlesyndication.com` (not present on live HTML)
 */

export const CSP_REPORT_ONLY_HEADER = "Content-Security-Policy-Report-Only";

/**
 * Verified allowlist from origin/main inventory. Hosts that only exist inside
 * the GTM container or a custom auth domain are not listed.
 */
export const CSP_REPORT_ONLY_VALUE = [
  "default-src 'self'",
  [
    "script-src",
    "'self'",
    "https://www.googletagmanager.com",
    "https://apis.google.com",
  ].join(" "),
  "style-src 'self'",
  [
    "img-src",
    "'self'",
    "blob:",
    "data:",
    "https://www.googletagmanager.com",
    "https://*.google-analytics.com",
    "https://*.google.com",
    "https://firebasestorage.googleapis.com",
    "https://*.firebasestorage.app",
    "https://lh3.googleusercontent.com",
  ].join(" "),
  "font-src 'self' https://fonts.gstatic.com",
  [
    "connect-src",
    "'self'",
    "https://www.googletagmanager.com",
    "https://www.google.com",
    "https://*.google-analytics.com",
    "https://*.google.com",
    "https://identitytoolkit.googleapis.com",
    "https://securetoken.googleapis.com",
    "https://firestore.googleapis.com",
    "https://firebase.googleapis.com",
    "https://firebaseinstallations.googleapis.com",
    "https://firebasestorage.googleapis.com",
    "https://*.googleapis.com",
    "https://*.firebasestorage.app",
  ].join(" "),
  [
    "frame-src",
    "https://www.googletagmanager.com",
    "https://accounts.google.com",
    "https://*.firebaseapp.com",
    "https://*.web.app",
  ].join(" "),
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export type CspReportOnlyEnv = {
  VERCEL?: string;
  VERCEL_ENV?: string;
};

/** True only for a Vercel Preview build. Local and Production builds stay off. */
export function shouldAttachCspReportOnly(env: CspReportOnlyEnv = process.env): boolean {
  return env.VERCEL === "1" && env.VERCEL_ENV === "preview";
}

export const CSP_REPORT_ONLY_EXPECTED_VIOLATIONS = [
  {
    directive: "script-src",
    source: "src/components/analytics/GoogleTagManager.tsx (inline gtm-bootstrap, not nonce-aware)",
  },
  {
    directive: "script-src",
    source: "src/components/analytics/GoogleAnalytics.tsx (inline gtag config via next/script)",
  },
  {
    directive: "script-src",
    source: "Next.js App Router inline hydration / runtime scripts (no nonce; pages stay static)",
  },
  {
    directive: "style-src",
    source: "React/Next inline style attributes; Fabric.js canvas editor inline styles",
  },
  {
    directive: "script-src / connect-src / img-src / frame-src",
    source: "Unknown tags inside GTM-PZWQCCDC (requires GTM or Tag Assistant)",
  },
  {
    directive: "frame-src / connect-src",
    source: "Firebase authDomain if it is not *.firebaseapp.com or *.web.app",
  },
] as const;
