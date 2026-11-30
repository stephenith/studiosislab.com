import type { Metadata } from "next";
import ToolsHowItWorks from "@/components/content/ToolsHowItWorks";
import ToolsHubClient from "./ToolsHubClient";

export const metadata: Metadata = {
  title: "Online Document Tools | StudiosisLab",
  description:
    "Sign in with Google to upload a PDF of up to 50 MB, place signatures, and download the finished file.",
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
  return (
    <ToolsHubClient>
      <ToolsHowItWorks />
    </ToolsHubClient>
  );
}
