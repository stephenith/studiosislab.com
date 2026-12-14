import { openPdfDocumentWorker, PDF_WORKER_SRC } from "./pdfWorkerSetup";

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

const READ_TIMEOUT_MS = 45000;

export type PdfImportStage =
  | "file-read"
  | "pdfjs-load"
  | "worker-setup"
  | "document-load"
  | "text-extraction"
  | "timeout"
  | "cleanup";

export type PdfImportDebug = {
  stage: PdfImportStage;
  code: string;
};

const PDF_DEBUG_NAME_CODES: Record<string, string> = {
  PasswordException: "password",
  InvalidPDFException: "invalid-pdf",
  UnknownErrorException: "unknown-pdf-error",
  FormatError: "format-error",
  AbortException: "aborted",
  NotReadableError: "file-not-readable",
  NotFoundError: "file-not-found",
  AbortError: "aborted",
  TypeError: "type-error",
  SecurityError: "security-error",
  DataCloneError: "data-clone",
  NetworkError: "network-error",
  SyntaxError: "syntax-error",
};

const PDF_DEBUG_MESSAGE_CODES: Record<string, string> = {
  "PDF read timed out": "timeout",
  "Worker was destroyed": "worker-destroyed",
  "Worker was destroyed.": "worker-destroyed",
  "Loading aborted": "loading-aborted",
  "Worker was destroyed during onPassword callback": "worker-destroyed",
  'No "GlobalWorkerOptions.workerSrc" specified.': "worker-src-missing",
};

/** Stable diagnostic code. Raw messages and stacks are not returned. */
export function pdfImportDebugCode(error: unknown): string {
  const name = String((error as { name?: unknown } | null)?.name || "");
  const message = String((error as { message?: unknown } | null)?.message || "");
  if (message.startsWith("Setting up fake worker failed")) return "fake-worker";
  const exact = PDF_DEBUG_MESSAGE_CODES[message];
  if (exact) return exact;
  return PDF_DEBUG_NAME_CODES[name] || "unclassified";
}

/** Read a digital PDF in the browser. The file is not uploaded. */
export async function extractPdfTextInBrowser(
  file: File,
  options?: {
    debug?: boolean;
    /** Test seam. Production calls the real worker connector. */
    workerConnector?: Parameters<typeof openPdfDocumentWorker>[1];
  },
): Promise<PdfExtractResult & { debug?: PdfImportDebug }> {
  if (file.size > MAX_PDF_BYTES) {
    const tooLarge = { outcome: "error" as const, text: "", reason: "too-large" as const };
    return options?.debug === true ? { ...tooLarge, debug: { stage: "file-read" as const, code: "too-large" } } : tooLarge;
  }
  const debug = options?.debug === true;
  // Start the read before any other await so a later input reset cannot drop the file.
  const bytesPromise = file.arrayBuffer();
  let stage: PdfImportStage = "file-read";
  let primary: unknown;
  let failedStage: PdfImportStage = "file-read";
  let timedOut = false;
  let result: PdfExtractResult | undefined;
  let worker: { destroy: () => void } | undefined;
  let ownedPort: Worker | null = null;
  let task: {
    destroy: () => Promise<void>;
    promise: Promise<{
      numPages: number;
      getPage: (n: number) => Promise<{
        streamTextContent: () => {
          getReader: () => {
            read: () => Promise<{ done: boolean; value?: { items?: Array<{ str?: string; hasEOL?: boolean; transform?: number[] }> } }>;
            releaseLock: () => void;
          };
        };
      }>;
    }>;
  } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const withDebug = (value: PdfExtractResult): PdfExtractResult & { debug?: PdfImportDebug } => {
    if (!debug || !primary) return value;
    return { ...value, debug: { stage: failedStage, code: pdfImportDebugCode(primary) } };
  };
  try {
    stage = "file-read";
    const data = new Uint8Array(await bytesPromise);
    stage = "pdfjs-load";
    // Same legacy entry the bundler resolves. The .mjs suffix lets Node load it in tests.
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const pdfjsLib = pdfjs as unknown as {
      version: string;
      GlobalWorkerOptions: { workerSrc: string; workerPort: Worker | null };
      PDFWorker: { create: (params?: { port?: Worker }) => { destroy: () => void; promise: Promise<unknown> } };
      getDocument: (src: { data: Uint8Array; worker: { destroy: () => void } }) => {
        destroy: () => Promise<void>;
        promise: Promise<{
          numPages: number;
          getPage: (n: number) => Promise<{
            streamTextContent: () => {
              getReader: () => {
                read: () => Promise<{ done: boolean; value?: { items?: Array<{ str?: string; hasEOL?: boolean; transform?: number[] }> } }>;
                releaseLock: () => void;
              };
            };
          }>;
        }>;
      };
    };
    pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;
    // Keep our worker handle. task.destroy() waits for a Terminate reply before
    // it can stop the thread, so a stuck worker would never reach terminate().
    stage = "worker-setup";
    const opened = await openPdfDocumentWorker(pdfjsLib, options?.workerConnector);
    worker = opened.worker;
    ownedPort = opened.ownedPort;
    task = pdfjsLib.getDocument({ data, worker });
    const reading = (async () => {
      stage = "document-load";
      const pdf = await task!.promise;
      stage = "text-extraction";
      const pages: string[] = [];
      const pageCount = Math.min(pdf.numPages, 8);
      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const reader = page.streamTextContent().getReader();
        const items: Array<{ str?: string; hasEOL?: boolean; transform?: number[] }> = [];
        try {
          for (;;) {
            const next = await reader.read();
            if (next.done) break;
            const chunk = next.value?.items;
            if (chunk?.length) items.push(...chunk);
          }
        } finally {
          try {
            reader.releaseLock();
          } catch {
            // Releasing the reader must not replace the extraction error.
          }
        }
        const lines: string[] = [];
        let current: string[] = [];
        let currentY: number | null = null;
        const flush = () => {
          const line = current.join(" ").replace(/\s+/g, " ").trim();
          if (line) lines.push(line);
          current = [];
        };
        for (const item of items) {
          const itemText = String(item.str || "");
          if (!itemText) continue;
          const y = Number(item.transform?.[5]);
          if (current.length && Number.isFinite(y) && currentY !== null && Math.abs(y - currentY) > 2) flush();
          if (Number.isFinite(y)) currentY = y;
          current.push(itemText);
          if (item.hasEOL) {
            flush();
            currentY = null;
          }
        }
        flush();
        if (lines.length) pages.push(lines.join("\n"));
      }
      return pages.join("\n").trim();
    })();
    void reading.catch(() => undefined);
    const text = await Promise.race([
      reading,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          reject(new Error("PDF read timed out"));
        }, READ_TIMEOUT_MS);
      }),
    ]);
    const outcome = classifyExtractedPdfText(text);
    result = { outcome, text: outcome === "text" ? text : "", reason: outcome };
  } catch (error) {
    primary = error;
    failedStage = timedOut ? "timeout" : stage;
  } finally {
    clearTimeout(timer);
    try {
      worker?.destroy();
    } catch (cleanupError) {
      if (!primary) {
        primary = cleanupError;
        failedStage = "cleanup";
        result = undefined;
      }
    }
    void task?.destroy().catch(() => undefined);
    try {
      ownedPort?.terminate();
    } catch {
      // Stopping the worker thread must not replace a finished read or the original failure.
    }
  }
  if (primary) {
    return withDebug({ outcome: "error", text: "", reason: pdfExtractFailure(primary) });
  }
  if (!result) return { outcome: "error", text: "", reason: "parse" };
  if (debug && result.outcome !== "text") {
    return { ...result, debug: { stage: "text-extraction", code: result.reason } };
  }
  return result;
}
