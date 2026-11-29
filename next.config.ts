import type { NextConfig } from "next";
import {
  CSP_REPORT_ONLY_HEADER,
  CSP_REPORT_ONLY_VALUE,
  shouldAttachCspReportOnly,
} from "./src/lib/cspReportOnly";

/** Browser features the product does not use. Clipboard copy and Google sign-in popup are not listed. */
const PERMISSIONS_POLICY = [
  "accelerometer=()",
  "bluetooth=()",
  "camera=()",
  "display-capture=()",
  "geolocation=()",
  "gyroscope=()",
  "hid=()",
  "magnetometer=()",
  "microphone=()",
  "midi=()",
  "payment=()",
  "serial=()",
  "usb=()",
  "xr-spatial-tracking=()",
  "browsing-topics=()",
].join(", ");

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
];

const headersForThisBuild = shouldAttachCspReportOnly(process.env.VERCEL, process.env.VERCEL_ENV)
  ? [...SECURITY_HEADERS, { key: CSP_REPORT_ONLY_HEADER, value: CSP_REPORT_ONLY_VALUE }]
  : SECURITY_HEADERS;

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: headersForThisBuild,
      },
    ];
  },
};

export default nextConfig;
