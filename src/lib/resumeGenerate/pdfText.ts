export type PdfExtractOutcome = "text" | "empty" | "error";

export type PdfExtractResult = {
  outcome: PdfExtractOutcome;
  text: string;
  reason: "text" | "empty" | "password" | "too-large" | "parse";
};

const MAX_PDF_BYTES = 20 * 1024 * 1024;
const MIN_TEXT_CHARS = 20;

export function classifyExtractedPdfText(text: string): "text" | "empty" {
  const cleaned = String(text || "").replace(/\s+/g, " ").trim();
  return cleaned.length >= MIN_TEXT_CHARS ? "text" : "empty";
}

export function pdfExtractFailure(error: unknown): "password" | "parse" {
  const name = String((error as { name?: unknown } | null)?.name || "");
  if (name === "PasswordException") return "password";
  return "parse";
}

export function pdfFallbackMessage(reason: PdfExtractResult["reason"]): string {
  if (reason === "password") {
    return "This PDF is password-protected. Type or paste the details instead. The file stays on this device.";
  }
  if (reason === "empty") {
    return "This PDF has no selectable text. Scanned pages are not imported. Type or paste the details instead.";
  }
  if (reason === "too-large") {
    return "This PDF is too large to read in the browser. Type or paste the details instead.";
  }
  return "This PDF could not be read. Type or paste the details instead. The file stays on this device.";
}

/** Read a digital PDF in the browser. The file is not uploaded. */
export async function extractPdfTextInBrowser(file: File): Promise<PdfExtractResult> {
  if (file.size > MAX_PDF_BYTES) {
    return { outcome: "error", text: "", reason: "too-large" };
  }
  try {
    // pdfjs-dist's legacy build has no bundled types. The E-sign tools hub imports it the same way.
    // @ts-expect-error legacy entry has no type declarations
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf");
    const pdfjsLib = pdfjs as unknown as {
      GlobalWorkerOptions: { workerSrc: string };
      getDocument: (src: { data: Uint8Array }) => {
        promise: Promise<{
          numPages: number;
          getPage: (n: number) => Promise<{
            getTextContent: () => Promise<{ items: Array<{ str?: string; hasEOL?: boolean; transform?: number[] }> }>;
          }>;
        }>;
      };
    };
    pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";
    const data = new Uint8Array(await file.arrayBuffer());
    const pdf = await pdfjsLib.getDocument({ data }).promise;
    const pages: string[] = [];
    const pageCount = Math.min(pdf.numPages, 8);
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let current: string[] = [];
      let currentY: number | null = null;
      const flush = () => {
        const line = current.join(" ").replace(/\s+/g, " ").trim();
        if (line) lines.push(line);
        current = [];
      };
      for (const item of content.items) {
        const text = String(item.str || "");
        if (!text) continue;
        const y = Number(item.transform?.[5]);
        if (current.length && Number.isFinite(y) && currentY !== null && Math.abs(y - currentY) > 2) flush();
        if (Number.isFinite(y)) currentY = y;
        current.push(text);
        if (item.hasEOL) {
          flush();
          currentY = null;
        }
      }
      flush();
      if (lines.length) pages.push(lines.join("\n"));
    }
    const text = pages.join("\n").trim();
    const outcome = classifyExtractedPdfText(text);
    return { outcome, text: outcome === "text" ? text : "", reason: outcome };
  } catch (error) {
    const reason = pdfExtractFailure(error);
    return { outcome: "error", text: "", reason };
  }
}
