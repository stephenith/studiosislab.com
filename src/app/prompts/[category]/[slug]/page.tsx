import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CopyPromptButton from "@/components/prompts/CopyPromptButton";
import PromptChrome from "@/components/prompts/PromptChrome";
import PromptViewEvent from "@/components/prompts/PromptViewEvent";
import { getPrompt, getPromptCategory, listPrompts, outputGuidance, promptPath } from "@/lib/prompts/catalog";

type PromptPageProps = {
  params: Promise<{ category: string; slug: string }>;
};

export function generateStaticParams() {
  return listPrompts().map((prompt) => ({ category: prompt.categoryId, slug: prompt.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: PromptPageProps): Promise<Metadata> {
  const { category, slug } = await params;
  const prompt = getPrompt(category, slug);
  if (!prompt) {
    return { title: "Page not found | StudiosisLab", robots: { index: false, follow: false } };
  }
  const path = promptPath(prompt);
  return {
    title: `${prompt.title} | AI Prompt Library`,
    description: prompt.purpose,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: "StudiosisLab",
      url: `https://studiosislab.com${path}`,
      title: `${prompt.title} | AI Prompt Library`,
      description: prompt.purpose,
    },
  };
}

export default async function PromptDetailPage({ params }: PromptPageProps) {
  const { category, slug } = await params;
  const prompt = getPrompt(category, slug);
  const categoryRecord = getPromptCategory(category);
  if (!prompt || !categoryRecord) notFound();

  return (
    <PromptChrome>
      <PromptViewEvent categoryId={prompt.categoryId} promptId={prompt.id} />
      <p className="text-sm text-zinc-500">
        <Link href="/prompts" className="underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600">
          AI Prompt Library
        </Link>
        <span aria-hidden="true"> / </span>
        <Link
          href={`/prompts/${categoryRecord.id}`}
          className="underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
        >
          {categoryRecord.title}
        </Link>
      </p>
      <h1 className="mt-3 font-heading text-3xl font-medium tracking-tight">{prompt.title}</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-600">
        {prompt.categoryId === "writing" && prompt.slug === "professional-email"
          ? "Draft an email from the recipient, the point and the ask you provide."
          : prompt.purpose}
      </p>
      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-800">
        {new Set([
          "jobs/resume-clarity",
          "jobs/tailor-resume-to-job",
          "jobs/cover-letter-from-facts",
          "images/original-illustration",
          "images/edit-one-change",
          "images/social-graphic",
          "documents/summarize-source",
          "documents/notes-into-sections",
          "documents/outline-from-source",
          "writing/professional-email",
          "writing/rewrite-for-tone",
          "writing/shorten-a-message",
          "writing/reply-to-a-message",
          "learning/explain-a-concept",
          "learning/study-plan",
          "learning/practice-questions",
        ]).has(`${prompt.categoryId}/${prompt.slug}`)
          ? "Replace the bracketed details with your information, then copy and paste the prompt into ChatGPT or AI assistant."
          : "Replace the bracketed details with your information, then copy and paste the prompt into ChatGPT or another AI assistant."}
      </p>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600">{outputGuidance(prompt)}</p>

      <section className="mt-8" aria-labelledby="prompt-text-heading">
        <h2 id="prompt-text-heading" className="text-sm font-semibold">
          Prompt
        </h2>
        <CopyPromptButton promptId={prompt.id} text={prompt.prompt} />
      </section>

      <section className="mt-8" aria-labelledby="placeholder-heading">
        <h2 id="placeholder-heading" className="text-sm font-semibold">
          Placeholders
        </h2>
        <ul className="mt-3 space-y-2">
          {prompt.placeholders.map((placeholder) => (
            <li key={placeholder}>
              <code className="rounded bg-zinc-100 px-2 py-1 text-sm">{placeholder}</code>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8 max-w-2xl space-y-3 text-sm leading-relaxed text-zinc-700">
        <p>{prompt.verification}</p>
        <p>{prompt.privacy}</p>
      </section>
    </PromptChrome>
  );
}
