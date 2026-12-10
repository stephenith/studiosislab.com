import type { Metadata } from "next";
import PromptChrome from "@/components/prompts/PromptChrome";
import PromptDirectory from "@/components/prompts/PromptDirectory";
import { listPromptCategories, listPrompts, promptPath } from "@/lib/prompts/catalog";

export const metadata: Metadata = {
  title: "AI Prompt Library | StudiosisLab",
  description:
    "Copy a ready-made prompt and paste it into an AI assistant. No account. Search by topic or browse five categories.",
  alternates: { canonical: "/prompts" },
  openGraph: {
    type: "website",
    siteName: "StudiosisLab",
    url: "https://studiosislab.com/prompts",
    title: "AI Prompt Library | StudiosisLab",
    description: "Copy a ready-made prompt and paste it into an AI assistant. No account.",
  },
};

export default function PromptsPage() {
  const categories = listPromptCategories().map((category) => ({
    id: category.id,
    title: category.title,
    description: category.description,
    tint: category.tint,
    href: `/prompts/${category.id}`,
  }));
  const prompts = listPrompts().map((prompt) => {
    const category = categories.find((item) => item.id === prompt.categoryId);
    return {
      id: prompt.id,
      title: prompt.title,
      purpose: prompt.purpose,
      categoryId: prompt.categoryId,
      categoryTitle: category?.title ?? prompt.categoryId,
      placeholders: [...prompt.placeholders],
      href: promptPath(prompt),
    };
  });

  return (
    <PromptChrome>
      <h1 className="font-heading text-3xl font-medium tracking-tight">AI Prompt Library</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-600">
        Copy a prompt, replace the bracketed details, and paste it into an AI assistant. No account is required, and nothing you type here is saved.
      </p>
      <PromptDirectory categories={categories} prompts={prompts} />
    </PromptChrome>
  );
}
