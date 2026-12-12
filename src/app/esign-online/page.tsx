import type { Metadata } from "next";
import Link from "next/link";
import MarketingPageShell from "@/components/layout/MarketingPageShell";
import SectionBlock from "@/components/legal/SectionBlock";
import EsignOnlineIllustration from "@/components/marketing/illustrations/EsignOnlineIllustration";

export const metadata: Metadata = {
  title: "E-Sign Documents Online | StudiosisLab",
  description:
    "Sign a PDF in the browser, or share a link so someone else can countersign. Google sign-in is required. A completed countersignature can add an audit certificate.",
  alternates: {
    canonical: "/esign-online",
  },
};

const esignFaqItems = [
  {
    question: "Do I need an account to use e-sign features?",
    answer: "Yes. Google sign-in is required to upload a PDF and return to an agreement.",
  },
  {
    question: "Can I track agreement status?",
    answer:
      "Yes. The workspace list shows the agreements uploaded with that Google account, so you can reopen one.",
  },
  {
    question: "Are documents handled securely?",
    answer:
      "The workspace requires Google sign-in and pages are served over HTTPS.",
  },
  {
    question: "Can I continue an agreement later?",
    answer: "Yes. Recent agreements allow you to reopen and continue active workflows.",
  },
] as const;

const esignFaqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: esignFaqItems.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

export default function EsignOnlineLandingPage() {
  return (
    <MarketingPageShell footerTagline="StudiosisLab — Create & Manage Docs online for FREE.">
      <article className="mx-auto w-full max-w-4xl pt-2 text-zinc-900 sm:pt-4">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(esignFaqSchema) }}
        />
        <section className="text-center">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
            E-Sign Documents Online
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-600">
            This is the map of the e-sign workspace. You sign in, upload one PDF, place your own signature and download it. If someone else must sign, you share a countersign link. The pages below explain those steps separately.
          </p>
          <div className="mt-6">
            <Link
              href="/tools"
              className="inline-flex items-center justify-center rounded-full bg-zinc-900 px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
            >
              Upload Document
            </Link>
          </div>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-600">
            Upload a PDF of 50 MB or less. No payment is required for the e-sign features available today. A completed counter signature comes with an audit certificate with the signer’s IP address, both emails and a verification ID.
          </p>
        </section>

        <section className="mt-10">
          <EsignOnlineIllustration />
        </section>

        <section className="mt-10 grid gap-6 md:grid-cols-3">
          <SectionBlock title="Sign PDF online">
            <p>
              Draw a signature, upload a PNG or JPEG or sign on your phone. Place it on the PDF and download your copy.
            </p>
            <p>
              <Link href="/esign-online/sign-pdf-online" className="font-medium text-zinc-900 underline">
                Visit Sign PDF Online
              </Link>
            </p>
          </SectionBlock>

          <SectionBlock title="Free electronic signature">
            <p>
              The workspace is free to use today. Google sign-in is required to upload the PDF.
            </p>
            <p>
              <Link
                href="/esign-online/free-electronic-signature"
                className="font-medium text-zinc-900 underline"
              >
                Visit Free Electronic Signature
              </Link>
            </p>
          </SectionBlock>

          <SectionBlock title="E-sign for small business">
            <p>
              The StudiosisLab workspace for that Google sign-in holds that person’s agreements. There is no separate company login.
            </p>
            <p>
              <Link
                href="/esign-online/e-sign-for-small-business"
                className="font-medium text-zinc-900 underline"
              >
                Visit E-Sign for Small Business
              </Link>
            </p>
          </SectionBlock>
        </section>

        <section className="mt-6 grid gap-6 md:grid-cols-2">
          <SectionBlock title="Send documents for signature">
            <p>
              After your PDF is in the workspace, share a link so the other person can countersign. When they finish, the PDF can include an audit certificate.
            </p>
            <p>
              <Link
                href="/esign-online/send-documents-for-signature"
                className="font-medium text-zinc-900 underline"
              >
                Visit Send Documents for Signature Online
              </Link>
            </p>
          </SectionBlock>

          <SectionBlock title="Electronic signature vs paper signature">
            <p>
              Compare a printed signature with placing one on a PDF, then sharing a countersign link.
            </p>
            <p>
              <Link
                href="/esign-online/electronic-signature-vs-paper-signature"
                className="font-medium text-zinc-900 underline"
              >
                Visit Electronic Signature vs Paper Signature
              </Link>
            </p>
          </SectionBlock>
        </section>

        <section className="mt-10 grid gap-6 md:grid-cols-2">
          <SectionBlock title="Benefits">
            <ul className="list-disc space-y-2 pl-5">
              <li>Sign your own PDF and download it.</li>
              <li>Share one link when another person needs to countersign.</li>
              <li>Reopen an agreement from the StudiosisLab workspace after you sign in with the same Google account.</li>
              <li>Delete an agreement from the workspace when you are done with it there.</li>
            </ul>
          </SectionBlock>

          <SectionBlock title="How It Works">
            <ol className="list-decimal space-y-2 pl-5">
              <li>Sign in with Google and upload a PDF of 50 MB or less.</li>
              <li>Place your signature, then download the PDF or share a countersign link.</li>
              <li>If the other person completes the countersignature, the PDF can gain an audit certificate page.</li>
            </ol>
          </SectionBlock>
        </section>

        <section className="mt-6 grid gap-6 md:grid-cols-2">
          <SectionBlock title="Security and Trust">
            <p>
              Pages are served over HTTPS and the agreement stays in the StudiosisLab workspace for the Google account that uploaded it. A completed countersignature can add an audit certificate with the signer’s IP address, both emails and a verification id.
            </p>
            <p>
              <Link href="/security" className="font-medium text-zinc-900 underline">
                Read Security information
              </Link>
            </p>
          </SectionBlock>

          <SectionBlock title="FAQ">
            {esignFaqItems.map((item) => (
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
                href="/blog/how-online-e-sign-workflows-save-time-for-small-teams"
                className="font-medium text-zinc-900 underline"
              >
                How Online E-Sign Workflows Save Time for Small Teams
              </Link>
            </li>
            <li>
              <Link
                href="/blog/how-to-build-a-resume-that-passes-ats-in-2026"
                className="font-medium text-zinc-900 underline"
              >
                How to Structure a Resume for Applicant-Tracking Systems
              </Link>
            </li>
          </ul>
        </section>

        <section className="mt-8 rounded-2xl border border-zinc-200/80 bg-white/90 p-6 text-center shadow-sm">
          <h2 className="font-heading text-2xl font-semibold tracking-tight">Get your agreement signed now</h2>
          <p className="mt-2 text-sm text-zinc-600">
            Sign in, upload a PDF and either sign it yourself or share it for a countersignature.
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
