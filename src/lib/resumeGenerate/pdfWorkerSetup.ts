import { connectPdfWorker } from "./pdfWorkerHandshake.mjs";

export { connectPdfWorker };

/**
 * Worker startup for pdfjs-dist 5.5.207 only.
 *
 * PDFWorker.#initialize always does `new Worker(workerSrc, { type: "module" })`.
 * If that worker errors, or its Uint8Array test fails, PDF.js dynamically imports
 * `workerSrc` and caches the promise on the class (`_setupFakeWorkerGlobal`).
 * A rejected import stays failed for the rest of the page, which is the Safari
 * "Setting up fake worker failed" path. This helper therefore owns startup:
 * the real worker is used only after the same ready/test sequence succeeds,
 * and the in-page fallback is installed before PDFWorker.create() runs.
 *
 * The fallback assigns `globalThis.pdfjsWorker.WorkerMessageHandler`. That
 * property is not a public API. In 5.5.207, PDFWorker.#mainThreadWorkerMessageHandler
 * reads it, and the fake-worker loader returns it instead of import(workerSrc).
 * Confirmed in node_modules/pdfjs-dist/legacy/build/pdf.mjs.
 */

export const PDFJS_MAIN_THREAD_HOOK_VERSION = "5.5.207";

/** Public worker. Same file the page already serves for the module worker. */
export const PDF_WORKER_SRC = "/pdf.worker.min.js";

/**
 * Bound for worker evaluation and the ready/test handshake.
 * A healthy same-origin worker posts `ready` once the script has evaluated.
 * Eight seconds covers a slow compile of this worker and still fails over
 * before the reported desktop Safari stall. It is separate from the 45s
 * document read. The ~15s report is not treated as that document timer.
 */
export const WORKER_START_TIMEOUT_MS = 8000;

export type PdfWorkerHandle = {
  destroy: () => void;
  promise: Promise<unknown>;
};

export type PdfJsWorkerApi = {
  version: string;
  PDFWorker: {
    create: (params?: { port?: Worker }) => PdfWorkerHandle;
  };
};

function terminateQuietly(port: Worker | null | undefined) {
  if (!port) return;
  try {
    port.terminate();
  } catch {
    // Stopping a failed thread must not replace the original setup error.
  }
}

function destroyQuietly(worker: PdfWorkerHandle | undefined) {
  try {
    worker?.destroy();
  } catch {
    // PDFWorker cleanup must not replace the original setup error.
  }
}

/** Bundled handler for pdfjs-dist 5.5.207. Does not fetch `/pdf.worker.min.js`. */
export async function installBundledPdfWorker(): Promise<void> {
  const workerModule = (await import("pdfjs-dist/legacy/build/pdf.worker.mjs")) as {
    WorkerMessageHandler?: object;
  };
  if (!workerModule.WorkerMessageHandler) {
    throw new Error("PDF.js main-thread worker handler is missing.");
  }
  (globalThis as { pdfjsWorker?: { WorkerMessageHandler: object } }).pdfjsWorker = {
    WorkerMessageHandler: workerModule.WorkerMessageHandler,
  };
}

async function startHandle(pdfjs: PdfJsWorkerApi, port: Worker | null): Promise<{ worker: PdfWorkerHandle; ownedPort: Worker | null }> {
  let worker: PdfWorkerHandle | undefined;
  try {
    worker = pdfjs.PDFWorker.create(port ? { port } : {});
    await worker.promise;
    return { worker, ownedPort: port };
  } catch (error) {
    destroyQuietly(worker);
    terminateQuietly(port);
    throw error;
  }
}

/**
 * Real worker first. One in-page retry when startup returns no port or the
 * worker promise rejects before a document is requested. Document parsing is
 * not retried here.
 */
export async function openPdfDocumentWorker(
  pdfjs: PdfJsWorkerApi,
  connect: typeof connectPdfWorker = connectPdfWorker,
): Promise<{ worker: PdfWorkerHandle; ownedPort: Worker | null }> {
  const port = await connect(PDF_WORKER_SRC, WORKER_START_TIMEOUT_MS);
  if (port) {
    try {
      return await startHandle(pdfjs, port);
    } catch (error) {
      if (pdfjs.version !== PDFJS_MAIN_THREAD_HOOK_VERSION) throw error;
      try {
        await installBundledPdfWorker();
        return await startHandle(pdfjs, null);
      } catch {
        throw error;
      }
    }
  }
  if (pdfjs.version === PDFJS_MAIN_THREAD_HOOK_VERSION) await installBundledPdfWorker();
  return startHandle(pdfjs, null);
}
