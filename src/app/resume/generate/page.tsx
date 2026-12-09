import type { Metadata } from "next";
import GenerateResumeClient from "@/components/resume/generate/GenerateResumeClient";

export const metadata: Metadata = {
  title: "Generate a resume | StudiosisLab",
  description: "Turn your own details into a resume and open it in the editor. No account is required.",
  robots: { index: false, follow: false },
};

export default function GenerateResumePage() {
  return <GenerateResumeClient />;
}
