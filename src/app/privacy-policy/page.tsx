import type { Metadata } from "next";
import LegalPageShell from "@/components/legal/LegalPageShell";
import SectionBlock from "@/components/legal/SectionBlock";

export const metadata: Metadata = {
  title: "Privacy Policy | StudiosisLab",
  description:
    "Read the StudiosisLab Privacy Policy covering data collection, authentication, document handling, cookies, analytics, optional advertising, and user rights.",
  alternates: {
    canonical: "/privacy-policy",
  },
};

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      title="Privacy Policy"
      intro="This Privacy Policy explains how StudiosisLab collects, uses and protects information when you use our resume, PDF and e-sign features."
      footerTagline="StudiosisLab — Create & Manage Docs online for FREE."
    >
      <SectionBlock title="Information We Collect">
        <p>
          We collect information needed to operate StudiosisLab, including account identifiers,
          profile details associated with sign-in and files or document metadata required for product
          functionality.
        </p>
      </SectionBlock>

      <SectionBlock title="Authentication and Account Data">
        <p>
          StudiosisLab currently supports Google-based authentication. When you sign in, we receive
          profile information such as name, email and account identifier needed to personalize access
          and securely associate your data with your account.
        </p>
      </SectionBlock>

      <SectionBlock title="Uploaded Documents and Generated Files">
        <p>
          Files you upload (such as resumes, PDFs and e-sign documents) are processed to deliver
          requested features. Document data may be stored so you can continue work, review history or
          access finalized outputs within the product. A PDF imported while generating a resume is read
          in this browser and is not uploaded. Invoices you create with the invoice tool are
          saved in this browser. They are not an account or server record and they may be lost if
          this site&apos;s data is cleared.
        </p>
      </SectionBlock>

      <SectionBlock title="Cookies and Analytics">
        <p>
          We may use cookies and similar technologies to maintain sessions, improve reliability and
          understand usage patterns. We may also use analytics tools to evaluate product performance
          and improve user experience. We send Core Web Vitals measurements for Largest Contentful
          Paint, Cumulative Layout Shift, and Interaction to Next Paint to Google Analytics. Each
          event includes the metric value and rating, a coarse route family, a viewport width
          bucket, connection type when the browser provides it, and a fixed attribution category.
          These events do not include page URLs, query strings, document contents, or personal
          identifiers.
        </p>
      </SectionBlock>

      <SectionBlock title="Advertising and related technologies">
        <p>
          StudiosisLab may be supported in part by advertising so we can keep core tools free or low
          cost. If we show ads, they may be served through advertising partners or platforms (for
          example, Google AdSense or similar services). Those partners may use cookies, pixels or
          similar technologies to measure delivery and help prevent abuse. We do not sell your personal
          information to advertisers.
        </p>
        <p>
          You can manage many browser-level cookie preferences in your browser settings. For
          analytics, we aim to use privacy conscious configurations where available. If our ad or
          analytics setup changes in a material way, we will update this policy to reflect it.
        </p>
      </SectionBlock>

      <SectionBlock title="Infrastructure and Third-Party Services">
        <p>
          StudiosisLab relies on modern infrastructure providers, including Firebase services for
          authentication, storage and application data handling. We only use third-party integrations
          that support core platform operations and service quality.
        </p>
      </SectionBlock>

      <SectionBlock title="Security Practices">
        <p>
          Pages are served over HTTPS. A saved resume or e-sign agreement is available to the signed-in
          Google account. No system is free of risk. This policy does not claim that stored files are
          encrypted at rest.
        </p>
      </SectionBlock>

      <SectionBlock title="Your Rights and Data Requests">
        <p>
          You may request account-related privacy support, including data review or deletion requests,
          by contacting{" "}
          <a className="font-medium text-zinc-900 underline" href="mailto:business@studiosis.in">
            business@studiosis.in
          </a>
          . We will review requests in line with applicable legal and operational obligations.
        </p>
      </SectionBlock>
    </LegalPageShell>
  );
}
