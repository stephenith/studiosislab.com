import type { Metadata } from "next";
import InvoiceHowItWorks from "@/components/content/InvoiceHowItWorks";
import InvoiceEditor from "./InvoiceEditor";

export const metadata: Metadata = {
  title: "Free Invoice Generator | StudiosisLab",
  description: "Create an invoice in this browser and download an A4 PDF. No account and no payment. The invoice is saved in this browser only.",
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
  return (
    <InvoiceEditor>
      <InvoiceHowItWorks />
    </InvoiceEditor>
  );
}
