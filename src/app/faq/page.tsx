import type { Metadata } from "next";
import LegalPageShell from "@/components/legal/LegalPageShell";
import SectionBlock from "@/components/legal/SectionBlock";

export const metadata: Metadata = {
  title: "FAQ | StudiosisLab",
  description:
    "Answers about free resume editing, PDF e-sign, invoices, the prompt library, games, downloads, and what sign-in is for.",
  alternates: {
    canonical: "/faq",
  },
};

const faqItems = [
  {
    question: "Is StudiosisLab free to use?",
    answer:
      "The resume editor, e-sign workspace, invoice tool, prompt library, and browser games are free. No payment is required for the features available today. This does not promise that every future feature will be free.",
  },
  {
    question: "Are uploaded files secure?",
    answer:
      "Resume and e-sign files are available after you sign in with Google. Pages are served over HTTPS. Invoices stay in this browser and are not stored in your account. This is not a claim that stored files are encrypted at rest.",
  },
  {
    question: "Can I download my resumes and documents?",
    answer:
      "A resume downloads as a PDF or a PNG, including from the phone editor. A signed agreement downloads as a PDF. An invoice downloads as an A4 PDF.",
  },
  {
    question: "How does e-signing work on StudiosisLab?",
    answer:
      "Sign in with Google, upload a PDF of up to 50 MB, and place a signature by drawing, uploading a PNG or JPEG, or signing on your phone. Download the finished PDF, or share a link so someone else can countersign. When that countersignature is completed, the PDF can include an audit certificate with the signer’s IP address, the sender and recipient emails, and a verification id. The certificate records that countersignature. It does not verify the signer’s identity or decide whether a recipient will accept the file. A completion email attaches the PDF when it is 20 MB or less, and includes a download link when it is larger.",
  },
  {
    question: "Do files stay stored permanently?",
    answer:
      "You can delete a resume from the resume hub and an agreement from the e-sign workspace. You can delete an invoice in the invoice tool or its history. StudiosisLab does not publish an automatic deletion period. Deleting in the product removes the item from that place. It is not a claim that every email or backup copy is erased.",
  },
  {
    question: "Is login required to use StudiosisLab?",
    answer:
      "You can edit and download a resume without an account. Sign in with Google to save it to your account and open it on another device. Google sign-in is required for the e-sign workspace. The invoice tool, the prompt library, and the games do not require an account. Guides, the blog, and Resume Template pages can be read without signing in.",
  },
  {
    question: "Can I use StudiosisLab on mobile devices?",
    answer:
      "On a phone, a Resume Template opens in the phone editor and can download as a PDF or a PNG. The fuller editor is available on a larger screen. E-sign, the invoice tool, the prompt library, and the games open in the browser.",
  },
  {
    question: "Are the resume layouts ATS-conscious?",
    answer:
      "The layouts are ATS-conscious: ordinary headings and a reading order a person can follow. The PDF download is an image of the page and does not contain selectable text. Read that PDF and follow the employer’s file instructions.",
  },
  {
    question: "Where is my invoice saved?",
    answer:
      "In this browser on this device. It is not saved to a StudiosisLab account. Another browser cannot open it. Clearing this site's data removes it. Download the A4 PDF, or export a backup from History, before you clear site data.",
  },
  {
    question: "What file do I need for e-sign?",
    answer: "A PDF of 50 MB or less. Other file types are not accepted. Google sign-in is required.",
  },
  {
    question: "Can I start a resume from a PDF I already have?",
    answer:
      "Yes, from Generate a new resume. The PDF text is read in this browser and is not uploaded. Matched sections are suggestions you should correct. Unmatched lines stay under Needs placement. Scanned pages, password-protected files, and PDFs over 20 MB are not imported.",
  },
  {
    question: "What can the invoice generator include?",
    answer:
      "Business and client details, an invoice number, issue and due dates, line items, and a tax rate from 0 to 100 percent of the subtotal. Tax can be labelled Tax, GST, or CGST and SGST. Currencies are USD, INR, EUR, GBP, CAD, and AUD. You can set an accent colour, add a logo, notes, and payment instructions, and place PNG or JPEG signature and seal images. The page does not decide which tax applies, does not file a return, and does not connect to a government e-invoicing system.",
  },
  {
    question: "Does the AI Prompt Library write answers?",
    answer:
      "No. It is a library of prompts you copy and paste into an assistant you choose. Nothing you type on the library page is saved here.",
  },
] as const;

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

export default function FaqPage() {
  return (
    <LegalPageShell
      title="Frequently Asked Questions"
      intro="Answers about the resume editor, e-sign workspace, invoice tool, prompt library, and games: what you need, what you get back, and where the file stays."
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />
      {faqItems.map((item) => (
        <SectionBlock key={item.question} title={item.question}>
          <p>{item.answer}</p>
        </SectionBlock>
      ))}
    </LegalPageShell>
  );
}
