import type { Metadata } from "next";
import ToolsHubClient from "./ToolsHubClient";

export const metadata: Metadata = {
  title: "Online Document Tools | StudiosisLab",
  description:
    "Sign in with Google to upload a PDF of up to 50 MB, place a signature, and download it, or share a link so someone else can countersign. A completed countersignature can add an audit certificate with the signer’s IP address, both emails, and a verification id.",
  alternates: {
    canonical: "/tools",
  },
  openGraph: {
    type: "website",
    siteName: "StudiosisLab",
    url: "https://studiosislab.com/tools",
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

export default function ToolsPage() {
  return <ToolsHubClient />;
}
