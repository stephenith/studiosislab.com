export default function InvoiceHowItWorks() {
  return (
    <article className="max-w-xl text-zinc-700">
      <h2 className="font-heading text-lg font-semibold tracking-tight text-zinc-900">
        How this invoice tool works
      </h2>
      <p className="mt-2 text-sm leading-relaxed">
        Fill in your business and client details, line items, currency, and an optional tax rate. This page
        adds the amounts. Supported currencies are USD, INR, EUR, GBP, CAD, and AUD. Tax can be a single
        percentage, GST, or CGST plus SGST. This page does not tell you which tax applies. You can add a
        logo, a signature image, or a company seal as a PNG or JPEG. Those images are pictures on the PDF,
        not a cryptographic or legal signature.
      </p>
      <p className="mt-2 text-sm leading-relaxed">
        No account and no payment. The draft is saved in this browser on this device. Clearing this site&apos;s
        data removes it. Another browser or phone cannot open it. Download an A4 PDF before you leave if you
        need a file. Creating the invoice, saving the draft, and downloading the PDF run after this page
        loads in a browser that allows JavaScript.
      </p>
    </article>
  );
}
