import type { Metadata } from "next";
import ProjectEditor from "@/components/institutionProjects/ProjectEditor";

export const metadata: Metadata = {
  title: "Project — Institution Projects",
  description: "Edit an academic project report.",
  robots: { index: false, follow: false },
};

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return <ProjectEditor projectId={projectId} />;
}
