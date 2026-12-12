import type { Metadata } from "next";
import Link from "next/link";
import MarketingPageShell from "@/components/layout/MarketingPageShell";
import SectionBlock from "@/components/legal/SectionBlock";

export const metadata: Metadata = {
  title: "Help Center | StudiosisLab",
  description:
    "Help for the free resume editor, PDF e-sign, invoice generator, prompt library, and browser games.",
  alternates: {
    canonical: "/help",
  },
};

export default function HelpCenterPage() {
  return (
    <MarketingPageShell>
      <article className="mx-auto w-full max-w-3xl pt-2 text-zinc-900 sm:pt-4">
        <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">Help Center</h1>
        <p className="mt-4 text-base leading-relaxed text-zinc-600">
          Find what each free tool does, when Google sign-in is required, and where a file is saved.
        </p>

        <div className="mt-8 space-y-6">
          <SectionBlock title="Account & Login">
            <p>
              Sign in with Google to reopen a saved resume or e-sign agreement. Use the same account you
              used when you created it. The invoice tool does not use this account.
            </p>
            <p>
              <Link href="/login" className="font-medium text-zinc-900 underline">
                Go to Login
              </Link>
            </p>
          </SectionBlock>

          <SectionBlock title="Resume Builder">
            <p>
              Open one of 80+ ATS-conscious Resume Templates, or generate a resume from details you type
              or import from a PDF. Scanned pages, password-protected files, and PDFs over 20 MB are not
              imported. Edit and download a PDF or PNG without an account, including on a phone.
              Sign in with Google to save the resume to that account. The downloaded PDF is an image of the
              page and does not contain selectable text.
            </p>
            <p>
              <Link href="/resume-builder" className="font-medium text-zinc-900 underline">
                Resume Builder Overview
              </Link>{" "}
              ·{" "}
              <Link href="/resume" className="font-medium text-zinc-900 underline">
                Open Resume Tool
              </Link>
            </p>
          </SectionBlock>

          <SectionBlock title="E-Sign Documents">
            <p>
              Sign in with Google and upload a PDF of up to 50 MB. Draw a signature, upload a PNG or JPEG,
              or sign on your phone, then download the PDF or share a link for countersignature. A completed
              countersignature can add an audit certificate with the signer’s IP address, the email
              addresses, and a verification id. The certificate records that countersignature. It does not
              verify the signer’s identity or decide whether a recipient will accept the file.
            </p>
            <p>
              <Link href="/esign-online" className="font-medium text-zinc-900 underline">
                E-Sign Overview
              </Link>{" "}
              ·{" "}
              <Link href="/tools" className="font-medium text-zinc-900 underline">
                Open E-Sign Tool
              </Link>
            </p>
          </SectionBlock>

          <SectionBlock title="Privacy & Security">
            <p>
              A saved resume stays in your StudiosisLab account. An e-sign agreement stays in the StudiosisLab
              workspace. You open both by signing in with Google. Invoices stay in this browser. Pages
              use HTTPS. The privacy and security pages describe what deletion does, and they do not claim
              that stored files are encrypted at rest.
            </p>
            <p>
              <Link href="/privacy-policy" className="font-medium text-zinc-900 underline">
                Privacy Policy
              </Link>{" "}
              ·{" "}
              <Link href="/security" className="font-medium text-zinc-900 underline">
                Security
              </Link>
            </p>
          </SectionBlock>

          <SectionBlock title="Downloads & Exports">
            <p>
              Resume: PDF or PNG, including on a phone. E-sign: PDF. Invoice: A4 PDF, with USD, INR, EUR,
              GBP, CAD, or AUD, and a tax label you choose: Tax, GST, or CGST and SGST. The invoice page
              does not decide which tax applies, does not file a return, and does not connect to a
              government e-invoicing system. The invoice is saved in this browser only. Open the invoice
              tool without signing in.
            </p>
          </SectionBlock>

          <SectionBlock title="Prompt library and games">
            <p>
              The prompt library has prompts you copy into an assistant you choose. It does not write the
              answer. Games has four browser games and does not ask for an account.
            </p>
            <p>
              <Link href="/prompts" className="font-medium text-zinc-900 underline">
                AI Prompt Library
              </Link>
              {" · "}
              <Link href="/games" className="font-medium text-zinc-900 underline">
                Games
              </Link>
            </p>
          </SectionBlock>

          <SectionBlock title="Guides & Tutorials">
            <p>
              Read practical guides on resume writing, document workflows, and e-sign best practices in
              the StudiosisLab blog.
            </p>
            <p>
              <Link href="/tools/invoice" className="font-medium text-zinc-900 underline">
                Open the invoice tool
              </Link>
              {" · "}
              <Link href="/blog" className="font-medium text-zinc-900 underline">
                Visit the StudiosisLab Blog
              </Link>
            </p>
          </SectionBlock>

          <SectionBlock title="Contact Support">
            <p>
              If you need help with account access, files, or workflow issues, contact our support
              team.
            </p>
            <p>
              <Link href="/contact" className="font-medium text-zinc-900 underline">
                Contact StudiosisLab
              </Link>
            </p>
          </SectionBlock>
        </div>
      </article>
    </MarketingPageShell>
  );
}
