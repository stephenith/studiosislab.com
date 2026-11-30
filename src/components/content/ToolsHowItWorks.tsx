export default function ToolsHowItWorks() {
  return (
    <article className="mx-auto w-full max-w-3xl px-1 py-6 text-left text-zinc-700 sm:px-2">
      <h2 className="font-heading text-lg font-semibold tracking-tight text-zinc-900 md:text-xl">
        How e-sign on this page works
      </h2>
      <p className="mt-3 text-sm leading-relaxed">
        This page is the e-sign workspace. Sign in with Google, then upload a PDF of up to 50 MB. Other file
        types are not accepted. Place signatures on the pages and download the finished PDF from the
        workspace. You can return to an agreement later while it remains in your account, and you can delete
        an agreement from this page. A completion email attaches the PDF when it is 20 MB or less, and
        includes a download link when it is larger. No payment is required for the e-sign features available
        today.
      </p>
      <p className="mt-3 text-sm leading-relaxed">
        The invoice generator does not use this Google sign-in. Open it from the invoice link on this page if
        you need a bill instead of a signed PDF. Uploading a file, placing a signature, and downloading the
        signed PDF happen in the browser after this page loads. The workspace is not a form you complete with
        JavaScript turned off.
      </p>
    </article>
  );
}
