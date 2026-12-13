import type { Metadata } from "next";
import { Suspense } from "react";
import GenerateResumeClient from "@/components/resume/generate/GenerateResumeClient";

export const metadata: Metadata = {
  title: "Generate a resume | StudiosisLab",
  description: "Turn your own details into a resume and open it in the editor. No account is required.",
  robots: { index: false, follow: false },
};

export default function GenerateResumePage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-white px-5 py-16 text-sm text-zinc-600">Loading your resume details…</main>}>
      <GenerateResumeClient />
    </Suspense>
  );
}
