import type { Metadata } from "next";
import Link from "next/link";
import MarketingPageShell from "@/components/layout/MarketingPageShell";
import SectionBlock from "@/components/legal/SectionBlock";
import EsignOnlineIllustration from "@/components/marketing/illustrations/EsignOnlineIllustration";

export const metadata: Metadata = {
  title: "Free Electronic Signature | StudiosisLab",
  description:
    "Upload a PDF, place a signature, download it, or share a link so someone else can countersign. A completed countersignature can add an audit certificate.",
  alternates: {
    canonical: "/esign-online/free-electronic-signature",
  },
};

const faqItems = [
  {
    question: "Is the electronic signature workflow available at no cost?",
    answer:
      "No payment is required for the e-sign features available today. This does not promise that every future feature will be free.",
  },
  {
    question: "Do I still need to sign in?",
    answer:
      "Yes. Google sign-in is required to upload a PDF and return to it. The invoice tool and the prompt library are the parts of the site that do not need an account.",
  },
  {
    question: "What is included when I do not pay?",
    answer:
      "Upload a PDF of up to 50 MB, place a signature, download the PDF, and share a countersign link. A completion email attaches the PDF when it is 20 MB or less and includes a download link when it is larger.",
  },
] as const;

const pageSchema = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Free Electronic Signature",
  description:
    "Upload a PDF, place a signature, download it, or share a link so someone else can countersign. A completed countersignature can add an audit certificate.",
  url: "https://studiosislab.com/esign-online/free-electronic-signature",
  isPartOf: {
    "@type": "WebSite",
    name: "StudiosisLab",
    url: "https://studiosislab.com",
  },
};

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqItems.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

export default function FreeElectronicSignaturePage() {
  return (
    <MarketingPageShell>
      <article className="mx-auto w-full max-w-4xl pt-2 text-zinc-900 sm:pt-4">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(pageSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

        <section className="text-center">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
            Free Electronic Signature
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-600">
            Upload a PDF, place a signature, download it, or share a link so someone else can countersign. When that countersignature is completed, the PDF can include an audit certificate with the signer’s IP address, both email addresses, and a verification id.
          </p>
        </section>

        <section className="mt-10">
          <EsignOnlineIllustration />
        </section>

        <section className="mt-10 grid gap-6 md:grid-cols-2">
          <SectionBlock title="Benefits">
            <ul className="list-disc space-y-2 pl-5">
              <li>No payment for the upload, the signature, the download, or the countersign link.</li>
              <li>The same limits apply whether or not you pay: PDF only, 50 MB, and your Google account.</li>
              <li>A signature image and an audit certificate are different things. The image is what you place. The certificate is added when a countersignature is completed.</li>
              <li>Advertising may appear so these tools can stay free.</li>
            </ul>
          </SectionBlock>

          <SectionBlock title="What you still do">
            <ol className="list-decimal space-y-2 pl-5">
              <li>Sign in with Google. There is no paid plan to skip that step.</li>
              <li>Upload the PDF and place the signature, or share the countersign link.</li>
              <li>Download the PDF from the workspace. Check the file before you rely on it.</li>
            </ol>
          </SectionBlock>
        </section>

        <section className="mt-6">
          <SectionBlock title="What the free signature includes">
            <p>
              You upload a PDF, place a signature, download the file, and share a countersign link without paying. When a countersignature is completed, the PDF can include an audit certificate with the signer’s IP address, both email addresses, and a verification id. Pages are served over HTTPS. The agreement stays in the StudiosisLab e-sign workspace. Sign in with Google to reopen it.
            </p>
            <p>
              The Security page describes how sign-in and the workspace work.
            </p>
            <p>
              <Link href="/security" className="font-medium text-zinc-900 underline">
                Security page
              </Link>
            </p>
          </SectionBlock>
        </section>

        <section className="mt-6">
          <SectionBlock title="FAQ">
            {faqItems.map((item) => (
              <div key={item.question} className="space-y-1">
                <h3 className="font-medium text-zinc-900">{item.question}</h3>
                <p>{item.answer}</p>
              </div>
            ))}
          </SectionBlock>
        </section>

        <section className="mt-6 rounded-2xl border border-zinc-200/80 bg-white/90 p-5 shadow-sm sm:p-6">
          <h2 className="font-heading text-xl font-semibold tracking-tight text-zinc-900">Related reading</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-zinc-700 sm:text-base">
            <li>
              <Link href="/esign-online" className="font-medium text-zinc-900 underline">
                E-Sign Documents Online hub
              </Link>
            </li>
            <li>
              <Link
                href="/esign-online/electronic-signature-vs-paper-signature"
                className="font-medium text-zinc-900 underline"
              >
                Electronic Signature vs Paper Signature
              </Link>
            </li>
            <li>
              <Link
                href="/esign-online/e-sign-for-small-business"
                className="font-medium text-zinc-900 underline"
              >
                E-Sign for Small Business
              </Link>
            </li>
            <li>
              <Link
                href="/blog/how-online-esign-workflows-save-time-for-small-teams"
                className="font-medium text-zinc-900 underline"
              >
                How Online E-Sign Workflows Save Time for Small Teams
              </Link>
            </li>
            <li>
              <Link href="/security" className="font-medium text-zinc-900 underline">
                Security information
              </Link>
            </li>
          </ul>
        </section>

        <section className="mt-8 rounded-2xl border border-zinc-200/80 bg-white/90 p-6 text-center shadow-sm">
          <h2 className="font-heading text-2xl font-semibold tracking-tight">
            Start your free electronic signature workflow
          </h2>
          <p className="mt-2 text-sm text-zinc-600">
            Sign in, upload a PDF, and place a signature. You do not pay for that step.
          </p>
          <div className="mt-5">
            <Link
              href="/tools"
              className="inline-flex items-center justify-center rounded-full bg-zinc-900 px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
            >
              Upload Document
            </Link>
          </div>
        </section>
      </article>
    </MarketingPageShell>
  );
}
