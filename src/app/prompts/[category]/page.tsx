import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PromptChrome from "@/components/prompts/PromptChrome";
import { PromptMark } from "@/components/prompts/promptIcons";
import PromptViewEvent from "@/components/prompts/PromptViewEvent";
import { getPromptCategory, listPromptCategories, promptPath, promptsInCategory } from "@/lib/prompts/catalog";

type CategoryPageProps = {
  params: Promise<{ category: string }>;
};

export function generateStaticParams() {
  return listPromptCategories().map((category) => ({ category: category.id }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { category: categoryId } = await params;
  const category = getPromptCategory(categoryId);
  if (!category) {
    return { title: "Page not found | StudiosisLab", robots: { index: false, follow: false } };
  }
  return {
    title: `${category.title} prompts | StudiosisLab`,
    description: category.description,
    alternates: { canonical: `/prompts/${category.id}` },
    openGraph: {
      type: "website",
      siteName: "StudiosisLab",
      url: `https://studiosislab.com/prompts/${category.id}`,
      title: `${category.title} prompts | StudiosisLab`,
      description: category.description,
    },
  };
}

export default async function PromptCategoryPage({ params }: CategoryPageProps) {
  const { category: categoryId } = await params;
  const category = getPromptCategory(categoryId);
  if (!category) notFound();
  const prompts = promptsInCategory(category.id);
  const subcategories: string[] = [];
  for (const prompt of prompts) {
    if (!subcategories.includes(prompt.subcategory)) subcategories.push(prompt.subcategory);
  }

  return (
    <PromptChrome>
      <PromptViewEvent categoryId={category.id} />
      <p className="text-sm text-zinc-500">
        <Link href="/prompts" className="underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600">
          AI Prompt Library
        </Link>
      </p>
      <h1 className="mt-3 font-heading text-3xl font-medium tracking-tight">{category.title}</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-600">
        {category.id === "learning"
          ? "Explanations, study plans and practice questions, with claims left for you to check."
          : category.description}
      </p>
      <div className="mt-8 space-y-8">
        {subcategories.map((subcategory) => (
          <section key={subcategory} aria-labelledby={`sub-${subcategory.replace(/\s+/g, "-").toLowerCase()}`}>
            <h2 id={`sub-${subcategory.replace(/\s+/g, "-").toLowerCase()}`} className="text-sm font-semibold text-zinc-800">
              {subcategory}
            </h2>
            <ul className="mt-3 space-y-3">
              {prompts
                .filter((prompt) => prompt.subcategory === subcategory)
                .map((prompt) => (
                  <li key={prompt.id}>
                    <Link
                      href={promptPath(prompt)}
                      className={`flex min-h-24 items-start gap-3 rounded-2xl border border-black/5 p-4 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 ${category.tint}`}
                    >
                      <PromptMark id={prompt.id} categoryId={category.id} />
                      <span className="min-w-0">
                        <span className="block text-base font-medium">{prompt.title}</span>
                        <span className="mt-1 block text-sm leading-snug text-zinc-600">{prompt.purpose}</span>
                      </span>
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </PromptChrome>
  );
}
