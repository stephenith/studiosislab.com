import type { Metadata } from "next";
import ProjectEditor from "@/components/institutionProjects/ProjectEditor";
import { createReportFromTemplate, templateById } from "@/lib/institutionProjects/templates";

export const metadata: Metadata = {
  title: "New project — Institution Projects",
  description: "Start an academic project report.",
  robots: { index: false, follow: false },
};

export default async function NewProjectPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string | string[] }>;
}) {
  const params = await searchParams;
  const requested = Array.isArray(params.template) ? params.template[0] : params.template;
  const template = templateById(requested);
  const report = createReportFromTemplate(template.id);
  return <ProjectEditor initialReport={report} templateId={template.id} templateVersion={template.version} />;
}
