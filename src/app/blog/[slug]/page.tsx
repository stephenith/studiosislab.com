import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BlogArticleLayout from "@/components/blog/BlogArticleLayout";
import BlogCTA from "@/components/blog/BlogCTA";
import RelatedArticles from "@/components/blog/RelatedArticles";
import MarketingPageShell from "@/components/layout/MarketingPageShell";
import { getAllArticles, getArticleBySlug, getRelatedArticles } from "@/lib/blog";
import { getTemplateSeoById } from "@/lib/templateSeo";

type BlogArticlePageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  return getAllArticles().map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: BlogArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticleBySlug(slug);

  if (!article) {
    return {
      title: "Article Not Found | StudiosisLab Blog",
      robots: { index: false, follow: false },
    };
  }

  return {
    title: `${article.title} | StudiosisLab Blog`,
    description: article.description,
    alternates: {
      canonical: `/blog/${article.slug}`,
    },
  };
}

export default async function BlogArticlePage({ params }: BlogArticlePageProps) {
  const { slug } = await params;
  const article = getArticleBySlug(slug);

  if (!article) notFound();

  const related = getRelatedArticles(article, 3).map((item) => {
    if (article.slug === "how-to-create-an-invoice-as-a-freelancer") {
      const summary =
        item.slug === "is-esigning-legally-valid-in-the-us"
          ? "A simple guide to US e-sign legality for common business workflows with practical limits and next steps."
          : item.slug === "how-to-choose-the-right-resume-template"
            ? "A practical framework to pick the right resume template for fresher, mid-level and specialized roles."
            : null;
      return summary ? { ...item, excerpt: summary } : item;
    }
    if (
      article.slug === "why-small-businesses-are-switching-to-e-sign-workflows" &&
      item.slug === "send-documents-for-signature-online-step-by-step"
    ) {
      return {
        ...item,
        excerpt:
          "Learn how to send documents for signature online without printing, scanning or chasing manual approvals.",
      };
    }
    if (
      (article.slug === "is-esigning-legally-valid-in-the-us" ||
        article.slug === "send-documents-for-signature-online-step-by-step") &&
      item.slug === "improving-document-turnaround-time-with-digital-signing"
    ) {
      return {
        ...item,
        excerpt:
          "Check common causes of document signing delays, prepare the PDF before sending it and follow up with the right signer.",
      };
    }
    if (
      article.slug === "electronic-signature-vs-paper-signature-for-us-teams" &&
      item.slug === "how-online-esign-workflows-save-time-for-small-teams"
    ) {
      return {
        ...item,
        excerpt:
          "A signed-in user can upload a PDF, follow the agreement and download the finished file. StudiosisLab has not measured a time saving.",
      };
    }
    if (
      article.slug === "electronic-signature-vs-paper-signature-for-us-teams" &&
      item.slug === "how-to-add-a-signature-to-a-pdf-online"
    ) {
      return {
        ...item,
        excerpt:
          "A beginner friendly checklist for adding a signature to a PDF online without printing or scanning.",
      };
    }
    if (
      article.slug === "how-to-build-a-resume-that-passes-ats-in-2026" &&
      item.slug === "best-resume-sections-for-career-switchers"
    ) {
      return {
        ...item,
        excerpt:
          "A section-by-section approach to make career pivots credible and recruiter friendly.",
      };
    }
    return item;
  });
  const relatedResumeTemplates = (article.relatedResumeTemplateIds ?? [])
    .slice(0, 4)
    .map((templateId) => getTemplateSeoById(templateId))
    .filter((template): template is NonNullable<typeof template> => !!template);
  const articleUrl = `https://studiosislab.com/blog/${article.slug}`;
  const dateModified = article.updatedAt ?? article.publishedAt;

  const blogPostingSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: article.title,
    description: article.description,
    datePublished: article.publishedAt,
    dateModified,
    author: {
      "@type": "Organization",
      name: "StudiosisLab",
    },
    publisher: {
      "@type": "Organization",
      name: "StudiosisLab",
    },
    url: articleUrl,
  };

  return (
    <MarketingPageShell>
      <BlogArticleLayout article={article}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(blogPostingSchema) }}
        />

        {article.sections.map((section) => (
          <section
            key={section.heading}
            className="rounded-2xl border border-zinc-200/80 bg-white/90 p-5 shadow-sm sm:p-6"
          >
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-zinc-900">
              {section.heading}
            </h2>
            <div className="mt-3 space-y-3 text-sm leading-relaxed text-zinc-700 sm:text-base">
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              {section.bullets?.length ? (
                <ul className="list-disc space-y-1 pl-5">
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              ) : null}
              {section.links?.length ? (
                <p className="flex flex-wrap gap-2">
                  {section.links.map((link) => (
                    <Link key={link.href} href={link.href} className="font-medium text-zinc-900 underline">
                      {link.label}
                    </Link>
                  ))}
                </p>
              ) : null}
            </div>
          </section>
        ))}

        {relatedResumeTemplates.length ? (
          <section className="rounded-2xl border border-zinc-200/80 bg-white/90 p-5 shadow-sm sm:p-6">
            <h2 className="font-heading text-xl font-semibold tracking-tight text-zinc-900">
              Related Resume Templates
            </h2>
            <ul className="mt-4 space-y-2 text-sm leading-relaxed text-zinc-700 sm:text-base">
              {relatedResumeTemplates.map((template) => (
                <li key={template.templateId}>
                  <Link href={`/resume/${template.slug}`} className="font-medium text-zinc-900 underline">
                    {template.h1}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <BlogCTA cta={article.cta} />
        <RelatedArticles articles={related} />
      </BlogArticleLayout>
    </MarketingPageShell>
  );
}
