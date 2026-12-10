"use client";

import {
  BookOpen,
  Briefcase,
  CalendarDays,
  FilePen,
  FileSearch,
  FileText,
  GraduationCap,
  Image,
  LayoutTemplate,
  ListTree,
  Mail,
  MessageSquare,
  Minimize2,
  MonitorPlay,
  NotebookPen,
  Palette,
  PenLine,
  Pencil,
  Reply,
  Scale,
  TextSearch,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { PromptCategoryId } from "@/lib/prompts/types";

export const CATEGORY_ICONS: Record<PromptCategoryId, { icon: LucideIcon; accent: string }> = {
  jobs: { icon: Briefcase, accent: "text-violet-700" },
  images: { icon: Palette, accent: "text-sky-700" },
  documents: { icon: FileText, accent: "text-amber-700" },
  writing: { icon: MessageSquare, accent: "text-emerald-700" },
  learning: { icon: BookOpen, accent: "text-rose-700" },
};

/** Task icons keyed by stable prompt id, not list order. */
export const PROMPT_ICONS: Record<string, LucideIcon> = {
  "jobs-resume-clarity": FileSearch,
  "jobs-resume-tailor": FilePen,
  "jobs-cover-letter": Mail,
  "jobs-networking": Users,
  "images-illustration": Image,
  "images-edit": Pencil,
  "images-social": LayoutTemplate,
  "images-thumbnail": MonitorPlay,
  "documents-summarize": TextSearch,
  "documents-notes": NotebookPen,
  "documents-edit": FilePen,
  "documents-outline": ListTree,
  "writing-email": Mail,
  "writing-rewrite": PenLine,
  "writing-shorten": Minimize2,
  "writing-reply": Reply,
  "learning-explain": BookOpen,
  "learning-plan": CalendarDays,
  "learning-practice": GraduationCap,
  "learning-compare": Scale,
};

export function CategoryMark({ id }: { id: string }) {
  const spec = CATEGORY_ICONS[id as PromptCategoryId];
  if (!spec) return null;
  const Icon = spec.icon;
  return <Icon aria-hidden="true" className={`h-7 w-7 shrink-0 ${spec.accent}`} strokeWidth={1.75} />;
}

export function PromptMark({ id, categoryId }: { id: string; categoryId: string }) {
  const Icon = PROMPT_ICONS[id];
  if (!Icon) return null;
  const accent = CATEGORY_ICONS[categoryId as PromptCategoryId]?.accent ?? "text-zinc-700";
  return <Icon aria-hidden="true" className={`mt-0.5 h-5 w-5 shrink-0 ${accent}`} strokeWidth={1.75} />;
}
