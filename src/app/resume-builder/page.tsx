import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import MarketingPageShell from "@/components/layout/MarketingPageShell";
import SectionBlock from "@/components/legal/SectionBlock";
export const metadata: Metadata = {
  title: "Free Online Resume Builder | StudiosisLab",
  description:
    "Free resume editor with 80+ ATS-conscious templates. Type your details or import PDF text, edit without an account, and download a PDF or PNG.",
  alternates: {
    canonical: "/resume-builder",
  },
  openGraph: {
    type: "website",
    siteName: "StudiosisLab",
    url: "https://studiosislab.com/resume-builder",
    images: [
      {
        url: "/branding/og-default.png",
        width: 1200,
        height: 630,
        alt: "StudiosisLab",
      },
    ],
  },
};

const resumeFaqItems = [
  {
    question: "Is StudiosisLab free to use?",
    answer:
      "Yes. The resume editor and the other public tools on this site are completely FREE.",
  },
  {
    question: "Can I edit resumes after creating them?",
    answer:
      "Yes. You can edit without an account. Sign in with Google to save the resume to that account, reopen it later and delete it from the resume hub.",
  },
  {
    question: "Can I use the builder on mobile?",
    answer:
      "Yes. On a phone, choosing a Resume Template opens the phone editor. PDF and PNG downloads are available there.",
  },
  {
    question: "Are the layouts ATS-conscious?",
    answer:
      "The layouts are ATS-conscious: ordinary headings and a reading order a person can follow. Download the PDF or PNG and read the page before you send it.",
  },
] as const;

const resumeFaqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: resumeFaqItems.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

export default function ResumeBuilderLandingPage() {
  return (
    <MarketingPageShell footerTagline="StudiosisLab — Create & Manage Docs online for FREE.">
      <article className="mx-auto w-full max-w-4xl pt-2 text-zinc-900 sm:pt-4">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(resumeFaqSchema) }}
        />
        <section className="text-center">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
            Online Resume Editor
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-600">
            Choose one of 80+ ATS-conscious Resume Templates, start a blank page or generate a resume from details you type. You can import text from a PDF in this browser. Scanned pages are not imported. Edit and download a PDF or a PNG without an account. Sign in with Google if you want the resume saved to your account. Tools on this site are completely for free.
          </p>
          <div className="mt-6">
            <Link
              href="/resume/start"
              className="inline-flex items-center justify-center rounded-full bg-zinc-900 px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
            >
              Start Building Resume
            </Link>
          </div>
        </section>

        <section className="mt-10">
          <div className="relative mx-auto w-full max-w-3xl overflow-hidden rounded-[2rem] border border-zinc-200/80 bg-white/70 shadow-sm">
            <div className="relative aspect-[16/9] w-full">
              <Image
                src="/illustrations/resume-workflow.webp"
                alt="Resume builder illustration"
                fill
                draggable={false}
                loading="eager"
                sizes="(min-width: 808px) 768px, calc(100vw - 2.5rem)"
                className="absolute inset-0 h-full w-full object-contain object-center p-6 sm:p-8"
                style={{ transform: "translateZ(0)" }}
              />
            </div>
          </div>
        </section>

        <section className="mt-10 grid gap-6 md:grid-cols-2">
          <SectionBlock title="What you can do">
            <ul className="list-disc space-y-2 pl-5">
              <li>Start from a Resume Template, a blank page or Generate a new resume.</li>
              <li>Type your details or import text from your old resume PDF from your device.</li>
              <li>Edit on a phone or a larger screen without an account.</li>
              <li>Download a PDF or a PNG.</li>
              <li>Sign in with Google to save the resume to that account, then delete it from the hub if you want.</li>
            </ul>
          </SectionBlock>

          <SectionBlock title="How it works">
            <ol className="list-decimal space-y-2 pl-5">
              <li>Open Resume and choose a template, a blank page or Generate a new resume.</li>
              <li>Replace the sample text or review the sections suggested from an imported PDF.</li>
              <li>Download as PDF or PNG. Sign in only if you want the file saved to your account.</li>
            </ol>
          </SectionBlock>
        </section>

        <section className="mt-6 grid gap-6 md:grid-cols-2">
          <SectionBlock title="Who it is for">
            <p>
              Students writing a first resume, people applying to a first role, professionals updating a work history, freelancers describing client work and anyone changing fields. The editor is the tool. The content still has to be yours.
            </p>
          </SectionBlock>

          <SectionBlock title="Trust and Security">
            <p>
              A saved resume stays with your Google account. The connection uses HTTPS. StudiosisLab does
              not claim that stored files are encrypted at rest.
            </p>
            <p>
              <Link href="/security" className="font-medium text-zinc-900 underline">
                Read our Security approach
              </Link>
            </p>
          </SectionBlock>
        </section>

        <section className="mt-6">
          <SectionBlock title="Resume Editor FAQ">
            {resumeFaqItems.map((item) => (
              <div key={item.question} className="space-y-1">
                <h3 className="font-medium text-zinc-900">{item.question}</h3>
                <p>{item.answer}</p>
              </div>
            ))}
          </SectionBlock>
        </section>

        <section className="mt-6 rounded-2xl border border-zinc-200/80 bg-white/90 p-5 shadow-sm sm:p-6">
          <h2 className="font-heading text-xl font-semibold tracking-tight text-zinc-900">
            Related reading
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-zinc-700 sm:text-base">
            <li>
              <Link
                href="/blog/how-to-build-a-resume-that-passes-ats-in-2026"
                className="font-medium text-zinc-900 underline"
              >
                How to Structure a Resume for Applicant-Tracking Systems
              </Link>
            </li>
            <li>
              <Link
                href="/blog/resume-summary-examples-for-students-and-freshers"
                className="font-medium text-zinc-900 underline"
              >
                Resume Summary Examples for Students and Freshers
              </Link>
            </li>
          </ul>
        </section>

        <section className="mt-8 rounded-2xl border border-zinc-200/80 bg-white/90 p-6 text-center shadow-sm">
          <h2 className="font-heading text-2xl font-semibold tracking-tight">Ready to build your resume?</h2>
          <p className="mt-2 text-sm text-zinc-600">
            Open a template, Edit and Download as PDF or PNG. Sign in with Google only if you want it saved to your account.
          </p>
          <div className="mt-5">
            <Link
              href="/resume/start"
              className="inline-flex items-center justify-center rounded-full bg-zinc-900 px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
            >
              Start Building Resume
            </Link>
          </div>
        </section>
      </article>
    </MarketingPageShell>
  );
}
