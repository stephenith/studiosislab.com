import type { Metadata } from "next";
import Link from "next/link";
import MarketingPageShell from "@/components/layout/MarketingPageShell";
import SectionBlock from "@/components/legal/SectionBlock";
import EsignOnlineIllustration from "@/components/marketing/illustrations/EsignOnlineIllustration";

export const metadata: Metadata = {
  title: "E-Sign for Small Business | StudiosisLab",
  description:
    "How one person at a small business uses a Google account to sign PDFs and share countersign links. There is no separate company login.",
  alternates: {
    canonical: "/esign-online/e-sign-for-small-business",
  },
};

const faqItems = [
  {
    question: "Can several employees share one e-sign login?",
    answer:
      "The workspace is tied to the Google account that uploads the PDF. StudiosisLab does not provide a separate company account or a shared inbox on this page.",
  },
  {
    question: "What should a founder keep in that account?",
    answer:
      "The PDFs that account uploaded: client agreements, vendor PDFs and internal forms you choose to sign here. Reopen one from the workspace list or delete it there when you no longer want it in that list.",
  },
  {
    question: "Can a client countersign without their own StudiosisLab account?",
    answer:
      "You share a countersign link. The client uses that link. Their completed signature can add an audit certificate with their IP address, both emails and a verification ID.",
  },
  {
    question: "What should we read before using this for contracts?",
    answer:
      "Read the Security page and the Help page, then choose which PDFs you want to sign from this account.",
  },
] as const;

const pageSchema = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "E-Sign for Small Business",
  description:
    "How one person at a small business uses a Google account to sign PDFs and share countersign links. There is no separate company login.",
  url: "https://studiosislab.com/esign-online/e-sign-for-small-business",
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

export default function EsignForSmallBusinessPage() {
  return (
    <MarketingPageShell footerTagline="StudiosisLab — Create & Manage Docs online for FREE.">
      <article className="mx-auto w-full max-w-4xl pt-2 text-zinc-900 sm:pt-4">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(pageSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

        <section className="text-center">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
            E-Sign for Small Business
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-600">
            A small business, on this page, means one person using their own Google account: a founder, an office manager or whoever sends the PDF. Colleagues do not automatically see the agreements in that StudiosisLab workspace.
          </p>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-600">
            Use it for a PDF you are willing to upload, such as a service note, a vendor form or an internal acknowledgement. The file must be 50 MB or less. No payment is required. This does not replace a company policy about which documents may be signed online.
          </p>
        </section>

        <section className="mt-10">
          <EsignOnlineIllustration />
        </section>

        <section className="mt-10 grid gap-6 md:grid-cols-2">
          <SectionBlock title="Benefits">
            <ul className="list-disc space-y-2 pl-5">
              <li>One account’s recent agreements stay in one list, so you can reopen a client PDF later.</li>
              <li>You sign the PDF yourself, then share a link if the client or vendor must countersign.</li>
              <li>You download the finished PDF and keep your own copy. The workspace is not your only record.</li>
              <li>You can delete an agreement from the list. Tell the other person separately if they should stop using an older file.</li>
            </ul>
          </SectionBlock>

          <SectionBlock title="A practical sequence">
            <ol start={4} className="list-decimal space-y-2 pl-5">
              <li>Decide which PDF you are willing to sign this way, then sign in and upload it.</li>
              <li>Place your signature. Share the countersign link only with the person who should sign.</li>
              <li>When they finish, read the audit certificate and save the PDF outside the browser as well.</li>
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
                href="/blog/how-online-esign-workflows-save-time-for-small-teams"
                className="font-medium text-zinc-900 underline"
              >
                How Online E-Sign Workflows Save Time for Small Teams
              </Link>
            </li>
            <li>
              <Link
                href="/blog/improving-document-turnaround-time-with-digital-signing"
                className="font-medium text-zinc-900 underline"
              >
                How Digital Signing Can Improve Document Turnaround Time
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
            Run your small-business e-sign workflow
          </h2>
          <p className="mt-2 text-sm text-zinc-600">
            Sign in with Google, then upload one PDF to the StudiosisLab workspace.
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
