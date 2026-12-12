import type { Metadata } from "next";
import InvoiceEditor from "./InvoiceEditor";

export const metadata: Metadata = {
  title: "Free Invoice Generator | StudiosisLab",
  description: "Free invoice generator for USD, INR, EUR, GBP, CAD, and AUD. Add line items, a tax label you choose, branding, notes, payment instructions, and signature or seal images. Saved in this browser only.",
  alternates: { canonical: "/tools/invoice" },
  openGraph: {
    type: "website",
    siteName: "StudiosisLab",
    url: "https://studiosislab.com/tools/invoice",
    images: [
      {
        url: "/branding/og-default.png",
        width: 1200,
        height: 630,
        alt: "StudiosisLab",
      },
    ],
  },
};

export default function InvoicePage() {
  return <InvoiceEditor />;
}
