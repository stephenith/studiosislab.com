import type { Metadata } from "next";
import Link from "next/link";
import MarketingPageShell from "@/components/layout/MarketingPageShell";
import SectionBlock from "@/components/legal/SectionBlock";
import EsignOnlineIllustration from "@/components/marketing/illustrations/EsignOnlineIllustration";

export const metadata: Metadata = {
  title: "Electronic Signature vs Paper Signature | StudiosisLab",
  description:
    "Compare printing and scanning a signature with uploading a PDF, placing a signature, and sharing a countersign link. A completed countersignature can add an audit certificate.",
  alternates: {
    canonical: "/esign-online/electronic-signature-vs-paper-signature",
  },
};

const faqItems = [
  {
    question: "What is the main difference between electronic and paper signatures?",
    answer:
      "In this product, electronic signing means you upload a PDF and place a signature image and you can share a link for a countersignature. Paper means the page is printed, signed with a pen and usually scanned back.",
  },
  {
    question: "When does electronic signing usually save the most time?",
    answer:
      "People use the workspace when they want to place a signature on a PDF and share a countersign link instead of printing and scanning.",
  },
  {
    question: "Are paper signatures still used in some situations?",
    answer:
      "Yes. Some teams still use paper-based processes based on policy preferences, legacy workflows or signer expectations.",
  },
  {
    question: "Where can teams review document handling and security information?",
    answer:
      "Teams can review the Security page for current information about access controls and handling practices.",
  },
] as const;

const pageSchema = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Electronic Signature vs Paper Signature",
  description:
    "Compare printing and scanning a signature with uploading a PDF, placing a signature, and sharing a countersign link. A completed countersignature can add an audit certificate.",
  url: "https://studiosislab.com/esign-online/electronic-signature-vs-paper-signature",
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

export default function ElectronicSignatureVsPaperSignaturePage() {
  return (
    <MarketingPageShell footerTagline="StudiosisLab — Create & Manage Docs online for FREE.">
      <article className="mx-auto w-full max-w-4xl pt-2 text-zinc-900 sm:pt-4">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(pageSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

        <section className="text-center">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
            Electronic Signature vs Paper Signature
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-600">
            This page compares a PDF signed in the StudiosisLab workspace with a printed signature.
          </p>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-600">
            A completed countersignature can add an audit certificate that lists the signer’s IP address, both email addresses and a verification ID. A pen on paper does not produce that certificate.
          </p>
        </section>

        <section className="mt-10">
          <EsignOnlineIllustration />
        </section>

        <section className="mt-10">
          <SectionBlock title="Practical differences">
            <ul className="list-disc space-y-2 pl-5">
              <li>Paper: print the page, sign with a pen, scan or photograph it and send the image or scan.</li>
              <li>This workspace: sign in, upload a PDF of up to 50 MB and place a drawn, uploaded or phone signature.</li>
              <li>Paper has no countersign link and no StudiosisLab audit certificate.</li>
              <li>A completed countersignature here can add a certificate with the signer’s IP address. A pen on paper does not.</li>
            </ul>
          </SectionBlock>
        </section>

        <section className="mt-6 grid gap-6 md:grid-cols-2">
          <SectionBlock title="What you gain in the workspace">
            <p>
              You avoid the print and scan step. The other person can countersign from a link. When they finish, you can download a PDF that may include the audit certificate and a completion email can attach the file when it is 20 MB or less.
            </p>
            <p>
              You still need Google sign-in to upload. The other file types you might print, such as a photo of a form, are not accepted as the document.
            </p>
          </SectionBlock>

          <SectionBlock title="When a printed signature is the one to send">
            <p>
              A pen on paper is what some offices and clients ask for. If they ask for a wet-ink original, send that. Use the workspace when you and the other person want a PDF signature and a countersign link.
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
                href="/esign-online/free-electronic-signature"
                className="font-medium text-zinc-900 underline"
              >
                Free Electronic Signature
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
              <Link href="/security" className="font-medium text-zinc-900 underline">
                Security information
              </Link>
            </li>
          </ul>
        </section>

        <section className="mt-8 rounded-2xl border border-zinc-200/80 bg-white/90 p-6 text-center shadow-sm">
          <h2 className="font-heading text-2xl font-semibold tracking-tight">
            Start with a practical online doc signing workflow
          </h2>
          <p className="mt-2 text-sm text-zinc-600">
            Upload a PDF if a PDF signature is what you need. Keep paper when the other party asks for it.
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
