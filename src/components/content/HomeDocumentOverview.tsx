export default function HomeDocumentOverview() {
  return (
    <article className="mx-auto w-full max-w-3xl text-zinc-700">
      <h2 className="font-heading text-xl font-semibold tracking-tight text-zinc-900 md:text-2xl">
        How StudiosisLab documents work
      </h2>
      <p className="mt-3 text-sm leading-relaxed md:text-base">
        This site is a browser workspace for three jobs: a resume you can save to a Google account, an e-sign
        flow for PDF files, and an invoice form that stays on this device. None of the tools listed here
        require payment. Resume editing and e-sign need a Google sign-in so the file can come back later. An
        invoice does not use that account; it is stored in this browser, so download a PDF if you need the
        file on another phone or computer. Uploads, the canvas editor, and PDF download run after this page
        loads in a browser that allows JavaScript. They are not a paper form you fill out with JavaScript
        turned off.
      </p>
    </article>
  );
}
