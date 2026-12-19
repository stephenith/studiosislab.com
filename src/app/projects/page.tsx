import type { Metadata } from "next";
import ProjectsDashboard from "@/components/institutionProjects/ProjectsDashboard";

export const metadata: Metadata = {
  title: "Institution Projects — StudiosisLab",
  description: "Create and share academic project reports.",
  alternates: {
    canonical: "/projects",
  },
};

export default function ProjectsPage() {
  return <ProjectsDashboard />;
}
