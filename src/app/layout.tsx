import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Inter, Poppins } from "next/font/google";
import GoogleAnalytics from "@/components/analytics/GoogleAnalytics";
import { AuthPreconnect } from "@/components/AuthPreconnect";
import { GoogleAnalyticsPageView } from "@/components/analytics/GoogleAnalyticsPageView";
import { GoogleTagManagerHead, GoogleTagManagerNoScript } from "@/components/analytics/GoogleTagManager";
import { WebVitalsReporter } from "@/components/analytics/WebVitalsReporter";
import { Providers } from "./providers";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-poppins",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const viewport: Viewport = {
  themeColor: "#ffffff",
  viewportFit: "cover",
};

const ORGANIZATION_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "StudiosisLab",
  url: "https://studiosislab.com",
  logo: "https://studiosislab.com/branding/icon-512.png",
} as const;

/** AdSense account publisher script. Rendered once from the shared document head. */
const ADSENSE_PUBLISHER_SCRIPT_SRC =
  "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9582254169939467";

function getAdsensePublisherScriptSrc(): string | null {
  if (process.env.NODE_ENV !== "production") return null;
  return ADSENSE_PUBLISHER_SCRIPT_SRC;
}

export const metadata: Metadata = {
  title: "StudiosisLab",
  description:
    "StudiosisLab — Create and manage your documents. Build a resume, sign a PDF, or make an invoice.",
  metadataBase: new URL("https://studiosislab.com"),
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/branding/favicon.ico" },
      {
        url: "/branding/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        url: "/branding/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
    apple: "/branding/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    siteName: "StudiosisLab",
    images: [
      {
        url: "/branding/og-default.png",
        width: 1200,
        height: 630,
        alt: "StudiosisLab",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/branding/twitter-image.png"],
  },
  verification: {
    google: "Z8_dQuj8VOTEdsit3LZe4fuWrh9j4YB7Xw5ijA1QLKA",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const adsenseScriptSrc = getAdsensePublisherScriptSrc();

  return (
    <html lang="en" className={`h-full ${poppins.variable} ${inter.variable}`}>
      <head>
        <GoogleTagManagerHead />
        {adsenseScriptSrc ? (
          <script async src={adsenseScriptSrc} crossOrigin="anonymous" />
        ) : null}
      </head>
      <body className="h-full font-body">
        <AuthPreconnect />
        <GoogleTagManagerNoScript />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANIZATION_JSON_LD) }}
        />
        <Providers>{children}</Providers>
        <GoogleAnalytics />
        <WebVitalsReporter />
        <Suspense fallback={null}>
          <GoogleAnalyticsPageView />
        </Suspense>
      </body>
    </html>
  );
}
