import type { Metadata } from "next";
import Link from "next/link";
import MarketingPageShell from "@/components/layout/MarketingPageShell";
import SectionBlock from "@/components/legal/SectionBlock";
import EsignOnlineIllustration from "@/components/marketing/illustrations/EsignOnlineIllustration";

export const metadata: Metadata = {
  title: "Sign PDF Online | StudiosisLab",
  description:
    "Sign your own PDF in the browser: draw, upload a PNG or JPEG, or sign on your phone, then download the file.",
  alternates: {
    canonical: "/esign-online/sign-pdf-online",
  },
};

const faqItems = [
  {
    question: "Can I sign a PDF from my browser without installing software?",
    answer:
      "Yes. After you sign in, you upload the PDF and place the signature in the browser. There is no separate desktop app.",
  },
  {
    question: "Do I need to create an account before signing a PDF?",
    answer:
      "Yes. Google sign-in is required before you can upload a PDF and return to it later.",
  },
  {
    question: "Can I return to a draft PDF after closing the page?",
    answer:
      "Yes. Agreements uploaded with that Google account can be reopened from the e-sign workspace.",
  },
  {
    question: "Where can I review document handling practices?",
    answer:
      "You can review StudiosisLab security details on the Security page for current handling and access practices.",
  },
] as const;

const pageSchema = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Sign PDF Online",
  description:
    "Sign your own PDF in the browser: draw, upload a PNG or JPEG, or sign on your phone, then download the file.",
  url: "https://studiosislab.com/esign-online/sign-pdf-online",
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

export default function SignPdfOnlinePage() {
  return (
    <MarketingPageShell footerTagline="StudiosisLab — Create & Manage Docs online for FREE.">
      <article className="mx-auto w-full max-w-4xl pt-2 text-zinc-900 sm:pt-4">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(pageSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

        <section className="text-center">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
            Sign PDF Online
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-600">
            This page is about signing a PDF yourself. Draw the signature, upload a PNG or JPEG of one you already use or sign on your phone and bring that image back to the PDF. Place it, lock it and download. Sharing the file for someone else’s countersignature is a separate step.
          </p>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-600">
            Google sign-in is required before the upload. The document is a PDF of 50 MB or less. Draw a signature and upload a PNG or JPEG or sign on your phone, then place that image on the page.
          </p>
        </section>

        <section className="mt-10">
          <EsignOnlineIllustration />
        </section>

        <section className="mt-10 grid gap-6 md:grid-cols-2">
          <SectionBlock title="Benefits">
            <ul className="list-disc space-y-2 pl-5">
              <li>Draw the signature with a pointer or a finger.</li>
              <li>Upload a PNG or JPEG if you already have a signature image.</li>
              <li>Sign on your phone, then place that image on the PDF.</li>
              <li>Download the PDF from the same account that uploaded it.</li>
            </ul>
          </SectionBlock>

          <SectionBlock title="How it works">
            <ol className="list-decimal space-y-2 pl-5">
              <li>Sign in and upload the PDF.</li>
              <li>Choose draw, upload or sign on your phone, then place the signature and lock it.</li>
              <li>Download the PDF. Use the countersign page only if another person must sign.</li>
            </ol>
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
              <Link
                href="/esign-online"
                className="font-medium text-zinc-900 underline"
              >
                E-Sign Documents Online hub
              </Link>
            </li>
            <li>
              <Link
                href="/esign-online/send-documents-for-signature"
                className="font-medium text-zinc-900 underline"
              >
                Send Documents for Signature Online
              </Link>
            </li>
            <li>
              <Link
                href="/esign-online/free-electronic-signature"
                className="font-medium text-zinc-900 underline"
              >
                Free Electronic Signature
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
          <h2 className="font-heading text-2xl font-semibold tracking-tight">Start signing your PDF</h2>
          <p className="mt-2 text-sm text-zinc-600">
            Sign in, upload the PDF, place your signature and download it.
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
