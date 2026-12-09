import type { TemplateSeoEntry } from "@/data/templateSeoContent";
import {
  getRuntimeSeoPageBySlug,
  getRuntimeSeoPageByTemplateId,
  getRuntimeSeoPages,
} from "@/lib/resumeCatalogRuntime";

export type TemplateSeoPage = TemplateSeoEntry & {
  templateTitle: string;
  thumbnailPath: string;
  templateCategoryId: string;
  templateCategory: string;
  templateTags: string[];
  templateStatus?: string;
};

/** Static App Router segments under /resume. A role slug must not reuse one. */
const RESERVED_RESUME_ROUTE_SLUGS = new Set(["start", "generate", "recents"]);

function isReservedResumeRouteSlug(slug: string): boolean {
  return RESERVED_RESUME_ROUTE_SLUGS.has(String(slug || "").trim().toLowerCase());
}

export function getAllPublishedTemplateSeoPages(): TemplateSeoPage[] {
  return getRuntimeSeoPages().filter((page) => !isReservedResumeRouteSlug(page.slug));
}

export function getTemplateSeoBySlug(slug: string): TemplateSeoPage | null {
  if (isReservedResumeRouteSlug(slug)) return null;
  return getRuntimeSeoPageBySlug(slug);
}

export function getTemplateSeoById(templateId: string): TemplateSeoPage | null {
  return getRuntimeSeoPageByTemplateId(templateId);
}
