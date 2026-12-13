import type { Metadata } from "next";
import GenerateResumeClient from "@/components/resume/generate/GenerateResumeClient";

export const metadata: Metadata = {
  title: "Generate a resume | StudiosisLab",
  description: "Turn your own details into a resume and open it in the editor. No account is required.",
  robots: { index: false, follow: false },
};

export default async function GenerateResumePage({
  searchParams,
}: {
  searchParams: Promise<{ pdfDebug?: string | string[] }>;
}) {
  const params = await searchParams;
  const flag = params.pdfDebug;
  const pdfDebug = flag === "1" || (Array.isArray(flag) && flag.includes("1"));
  return <GenerateResumeClient pdfDebug={pdfDebug} />;
}
