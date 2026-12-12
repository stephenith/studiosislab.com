import type { Metadata } from "next";
import LegalPageShell from "@/components/legal/LegalPageShell";
import SectionBlock from "@/components/legal/SectionBlock";

export const metadata: Metadata = {
  title: "Security | StudiosisLab",
  description:
    "How StudiosisLab handles resumes, e-sign PDFs, and invoices, including HTTPS and what deletion does.",
  alternates: {
    canonical: "/security",
  },
};

export default function SecurityPage() {
  return (
    <LegalPageShell
      title="Security"
      intro="This page describes the security facts that are visible in the product today. It does not claim that stored files are encrypted at rest."
      footerTagline="StudiosisLab — Create & Manage Docs online for FREE."
    >
      <SectionBlock title="Encrypted Connections">
        <p>
          StudiosisLab uses HTTPS to help protect data in transit between your device and our services.
          Secure transport is a baseline requirement for all core user interactions.
        </p>
      </SectionBlock>

      <SectionBlock title="Authentication and Access Control">
        <p>
          You can edit and download a resume without an account. Sign in with Google to save that
          resume to the account and open it on another device. The e-sign workspace requires Google
          sign-in. The agreement stays in that StudiosisLab workspace. The invoice tool, the prompt library and
          the games do not use an account.
        </p>
      </SectionBlock>

      <SectionBlock title="Document Handling Practices">
        <p>
          A resume saved while you are signed in can be reopened from that account. A resume edited
          without an account can stay on that device. An e-sign PDF is stored so you can continue the
          agreement and download the finished file. An invoice is saved in the browser where you created
          it. A PDF imported while generating a resume is read in that browser and is not uploaded.
        </p>
      </SectionBlock>

      <SectionBlock title="Storage and Retention Philosophy">
        <p>
          You can delete a resume from the resume hub and an agreement from the e-sign workspace. You can
          delete an invoice in the invoice tool or its history. Those actions remove the item from that
          place. StudiosisLab does not publish an automatic deletion period. This page does not claim that
          every email copy or backup is erased or that stored files are encrypted at rest.
        </p>
      </SectionBlock>

      <SectionBlock title="Security Reporting">
        <p>
          If you discover a potential security issue, report it responsibly to{" "}
          <a className="font-medium text-zinc-900 underline" href="mailto:business@studiosis.in">
            business@studiosis.in
          </a>
          . Please include reproduction details and impact context. We review all credible reports with
          priority.
        </p>
      </SectionBlock>
    </LegalPageShell>
  );
}
