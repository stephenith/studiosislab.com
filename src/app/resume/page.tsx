import type { Metadata } from "next";
import ResumeHubClient from "./ResumeHubClient";

export const metadata: Metadata = {
  title: "Resume Templates & Builder | StudiosisLab",
  description:
    "Browse 80+ ATS-conscious Resume Templates, start a blank resume, or generate one from details you type or import from a PDF.",
  alternates: {
    canonical: "/resume",
  },
};

export default function ResumePage() {
  return <ResumeHubClient />;
}
