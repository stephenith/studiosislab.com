import type { Metadata } from "next";
import Link from "next/link";
import MarketingPageShell from "@/components/layout/MarketingPageShell";
import SectionBlock from "@/components/legal/SectionBlock";
import EsignOnlineIllustration from "@/components/marketing/illustrations/EsignOnlineIllustration";

export const metadata: Metadata = {
  title: "Send Documents for Signature Online | StudiosisLab",
  description:
    "Share a link so someone else can countersign a PDF you uploaded. A completed countersignature can add an audit certificate with the signer’s IP address.",
  alternates: {
    canonical: "/esign-online/send-documents-for-signature",
  },
};

const faqItems = [
  {
    question: "How does the other person receive the PDF?",
    answer:
      "You upload the PDF while signed in, then share a countersign link. The other person uses that link. This page does not describe a separate company address book.",
  },
  {
    question: "What is written on the audit certificate?",
    answer:
      "When the countersignature is completed, the PDF can include a page titled StudiosisLab Audit Certificate. It can list the document ID, invite ID, sender email, recipient email, completion time, the signer’s IP address and a verification ID. A blank value is omitted.",
  },
  {
    question: "What does the signer IP field record?",
    answer:
      "The IP address of the person who completed the countersignature, together with the emails and a verification ID.",
  },
  {
    question: "What arrives by email?",
    answer:
      "A completion email attaches the PDF when it is 20 MB or less and includes a download link when it is larger. You can also download the file from the workspace.",
  },
] as const;

const pageSchema = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Send Documents for Signature Online",
  description:
    "Share a link so someone else can countersign a PDF you uploaded. A completed countersignature can add an audit certificate with the signer’s IP address.",
  url: "https://studiosislab.com/esign-online/send-documents-for-signature",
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

export default function SendDocumentsForSignaturePage() {
  return (
    <MarketingPageShell footerTagline="StudiosisLab — Create & Manage Docs online for FREE.">
      <article className="mx-auto w-full max-w-4xl pt-2 text-zinc-900 sm:pt-4">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(pageSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

        <section className="text-center">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
            Send Documents for Signature Online
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-600">
            This page is for the sender. You already have a PDF in the workspace and someone else needs to countersign it. You share a link. You do not print the file for them.
          </p>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-600">
            Sign in first and upload a PDF of 50 MB or less. When the other person finishes, the completed PDF can include an audit certificate with the signer’s IP address, both email addresses and a verification ID.
          </p>
        </section>

        <section className="mt-10">
          <EsignOnlineIllustration />
        </section>

        <section className="mt-10 grid gap-6 md:grid-cols-2">
          <SectionBlock title="Benefits">
            <ul className="list-disc space-y-2 pl-5">
              <li>The other person signs through the link, not by receiving an editable copy in this account.</li>
              <li>The certificate is added when the countersignature is completed, not when you only place your own signature.</li>
              <li>You can download the finished PDF from the workspace that uploaded it.</li>
              <li>You can delete the agreement there. That does not erase every email copy.</li>
            </ul>
          </SectionBlock>

          <SectionBlock title="How the countersign works">
            <ol start={4} className="list-decimal space-y-2 pl-5">
              <li>Upload the PDF and place your own signature if you are signing too.</li>
              <li>Create the countersign link and send it to the other person.</li>
              <li>When they complete it, open the PDF and read the audit certificate before you rely on it.</li>
            </ol>
          </SectionBlock>
        </section>

        <section className="mt-6">
          <SectionBlock title="What the certificate lists">
            <p>
              The page is titled StudiosisLab Audit Certificate. When the values exist, it shows the document ID, invite ID, sender email, recipient email, completion time, signer IP and verification ID. The certificate records that completed countersignature. The sender’s own IP is not the line drawn on that page.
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
              <Link href="/esign-online/sign-pdf-online" className="font-medium text-zinc-900 underline">
                Sign PDF Online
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
              <Link href="/security" className="font-medium text-zinc-900 underline">
                Security information
              </Link>
            </li>
          </ul>
        </section>

        <section className="mt-8 rounded-2xl border border-zinc-200/80 bg-white/90 p-6 text-center shadow-sm">
          <h2 className="font-heading text-2xl font-semibold tracking-tight">
            Sending a documents for counter signature
          </h2>
          <p className="mt-2 text-sm text-zinc-600">
            Sign in, upload the PDF and share the countersign link. Read the certificate after the other person finishes.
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
