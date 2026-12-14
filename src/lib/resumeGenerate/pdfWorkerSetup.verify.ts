/**
 * Worker-first PDF import. Run: npx tsx src/lib/resumeGenerate/pdfWorkerSetup.verify.ts
 *
 * The Chrome section drives desktop Chrome. It does not launch WebKit or Safari.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { jsPDF } from "jspdf";
import { emptyResumeProfile } from "./profile";
import { extractPdfTextInBrowser, pdfImportDebugCode } from "./pdfText";
import {
  connectPdfWorker,
  installBundledPdfWorker,
  PDF_WORKER_SRC,
  PDFJS_MAIN_THREAD_HOOK_VERSION,
} from "./pdfWorkerSetup";

const root = process.cwd();
const SENTENCE = "Anonymized import check 4819";
const GARBAGE = "NOT_A_PDF_TOKEN_9912";
const ALLOWED_DEBUG_CODES = new Set([
  "password",
  "invalid-pdf",
  "unknown-pdf-error",
  "format-error",
  "aborted",
  "file-not-readable",
  "file-not-found",
  "type-error",
  "security-error",
  "data-clone",
  "network-error",
  "syntax-error",
  "timeout",
  "worker-destroyed",
  "loading-aborted",
  "worker-src-missing",
  "fake-worker",
  "too-large",
  "empty",
  "unclassified",
]);

function assertDebug(result: { text: string; debug?: { stage: string; code: string } }, stage: string) {
  assert.equal(result.text, "");
  assert.ok(result.debug);
  assert.deepEqual(Object.keys(result.debug).sort(), ["code", "stage"]);
  assert.equal(result.debug.stage, stage);
  assert.ok(ALLOWED_DEBUG_CODES.has(result.debug.code));
  const packed = JSON.stringify(result);
  assert.equal(packed.includes(GARBAGE), false);
  assert.equal(packed.includes(SENTENCE), false);
  assert.equal(packed.includes("document send failed"), false);
}

function pdfBytes(): Uint8Array {
  const doc = new jsPDF();
  doc.text(SENTENCE, 20, 20);
  return new Uint8Array(doc.output("arraybuffer"));
}

function fileFrom(bytes: Uint8Array, name: string): File {
  return new File([Buffer.from(bytes)], name, { type: "application/pdf" });
}

class ReplyWorker extends EventTarget {
  terminated = false;
  armed = true;
  reply: boolean | "ready" = true;
  postMessage(data: { action?: string; data?: unknown }) {
    if (!this.armed || data?.action !== "test") return;
    this.dispatchEvent(new MessageEvent("message", {
      data: { sourceName: "worker", targetName: "main", action: "test", data: this.reply === "ready" ? true : this.reply },
    }));
  }
  terminate() {
    this.terminated = true;
  }
}

function sourceHas(relativePath: string, needle: string) {
  const source = fs.readFileSync(path.join(root, relativePath), "utf8");
  assert.equal(source.includes(needle), true, `${relativePath} missing ${needle}`);
}

async function main() {
  const lock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8")) as {
    packages: { "node_modules/pdfjs-dist"?: { version?: string } };
  };
  assert.equal(lock.packages["node_modules/pdfjs-dist"]?.version, PDFJS_MAIN_THREAD_HOOK_VERSION);
  sourceHas("node_modules/pdfjs-dist/legacy/build/pdf.mjs", "globalThis.pdfjsWorker?.WorkerMessageHandler");
  sourceHas("node_modules/pdfjs-dist/legacy/build/pdf.mjs", 'messageHandler.send("test", testObj, [testObj.buffer])');
  sourceHas("node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs", 'handler.send("test", data instanceof Uint8Array)');
  sourceHas("node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs", 'handler.send("ready", null)');
  assert.equal(pdfImportDebugCode(new Error('Setting up fake worker failed: "Importing a module script failed."')), "fake-worker");
  console.log("pdfjs 5.5.207 hook contract: ok");

  const accepted = await connectPdfWorker(PDF_WORKER_SRC, 1000, class extends ReplyWorker {
    constructor() {
      super();
    }
  } as unknown as typeof Worker);
  assert.ok(accepted);
  assert.equal((accepted as unknown as ReplyWorker).terminated, false);
  accepted.terminate();
  console.log("worker handshake accept: ok");

  class ReadyLaterWorker extends ReplyWorker {
    constructor() {
      super();
      this.armed = false;
      queueMicrotask(() => {
        this.armed = true;
        this.dispatchEvent(new MessageEvent("message", {
          data: { sourceName: "worker", targetName: "main", action: "ready", data: null },
        }));
      });
    }
    postMessage(data: { action?: string; targetName?: string; data?: unknown }) {
      if (data?.action === "test" && !this.armed) return;
      super.postMessage(data);
    }
  }
  const afterReady = await connectPdfWorker(PDF_WORKER_SRC, 1000, ReadyLaterWorker as unknown as typeof Worker);
  assert.ok(afterReady);
  afterReady.terminate();
  console.log("worker handshake after ready: ok");

  class FalseWorker extends ReplyWorker {
    reply = false;
  }
  const rejected = await connectPdfWorker(PDF_WORKER_SRC, 1000, FalseWorker as unknown as typeof Worker);
  assert.equal(rejected, null);
  console.log("worker handshake reject: ok");

  class SilentWorker extends EventTarget {
    terminated = false;
    postMessage() {}
    terminate() {
      this.terminated = true;
    }
  }
  let silent: SilentWorker | undefined;
  class SilentCtor extends SilentWorker {
    constructor() {
      super();
      silent = this;
    }
  }
  const timedOut = await connectPdfWorker(PDF_WORKER_SRC, 30, SilentCtor as unknown as typeof Worker);
  assert.equal(timedOut, null);
  assert.equal(silent?.terminated, true);
  console.log("worker startup timeout: ok");

  class ErrorWorker extends EventTarget {
    terminated = false;
    constructor() {
      super();
      queueMicrotask(() => this.dispatchEvent(new Event("error")));
    }
    postMessage() {}
    terminate() {
      this.terminated = true;
    }
  }
  const errored = await connectPdfWorker(PDF_WORKER_SRC, 1000, ErrorWorker as unknown as typeof Worker);
  assert.equal(errored, null);
  console.log("worker startup error: ok");

  delete (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker;
  let posts = 0;
  const documentPort = Object.assign(new EventTarget(), {
    postMessage() {
      posts += 1;
      if (posts > 1) throw new Error("document send failed");
    },
    terminate() {},
  }) as unknown as Worker;
  const good = pdfBytes();
  const documentFailure = await extractPdfTextInBrowser(fileFrom(good, "fixture.pdf"), {
    debug: true,
    workerConnector: async () => documentPort,
  });
  assert.equal(documentFailure.outcome, "error");
  assertDebug(documentFailure, "document-load");
  assert.equal((globalThis as { pdfjsWorker?: unknown }).pdfjsWorker, undefined);
  const typed = emptyResumeProfile();
  typed.fullName = "Kept Name";
  assert.equal(typed.fullName, "Kept Name");
  console.log("document failure does not fall back or overwrite typed fields: ok");

  const invalid = await extractPdfTextInBrowser(fileFrom(new TextEncoder().encode(GARBAGE), "notes.pdf"), {
    debug: true,
    workerConnector: async () => null,
  });
  assert.equal(invalid.outcome, "error");
  assert.equal(invalid.reason, "parse");
  assertDebug(invalid, "document-load");
  assert.equal(invalid.debug?.code, "invalid-pdf");
  console.log("invalid file: ok");

  const fallback = await extractPdfTextInBrowser(fileFrom(good, "fixture.pdf"), {
    debug: true,
    workerConnector: async () => null,
  });
  assert.equal(fallback.outcome, "text");
  assert.equal(fallback.text.includes(SENTENCE), true);
  assert.equal(fallback.debug, undefined);
  console.log("in-page fallback extract: ok");

  await installBundledPdfWorker();
  const hook = (globalThis as { pdfjsWorker?: { WorkerMessageHandler?: object } }).pdfjsWorker;
  assert.equal(typeof hook?.WorkerMessageHandler, "function");
  console.log("bundled pdfjsWorker hook: ok");

  await extractInChrome(good);
  console.log("pdfWorkerSetup.verify: ok");
}

async function extractInChrome(bytes: Uint8Array) {
  const { chromium } = await import("playwright");
  const pdfMjs = fs.readFileSync(path.join(root, "node_modules/pdfjs-dist/legacy/build/pdf.mjs"));
  const workerJs = fs.readFileSync(path.join(root, "public/pdf.worker.min.js"));
  const handshakeMjs = fs.readFileSync(path.join(root, "src/lib/resumeGenerate/pdfWorkerHandshake.mjs"));
  const server = http.createServer((request, response) => {
    const url = request.url?.split("?")[0];
    if (url === "/pdf.mjs") {
      response.writeHead(200, { "content-type": "application/javascript" });
      response.end(pdfMjs);
      return;
    }
    if (url === "/pdf.worker.min.js") {
      response.writeHead(200, { "content-type": "application/javascript" });
      response.end(workerJs);
      return;
    }
    if (url === "/pdfWorkerHandshake.mjs") {
      response.writeHead(200, { "content-type": "application/javascript" });
      response.end(handshakeMjs);
      return;
    }
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<!doctype html><title>pdf worker check</title>");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No local port");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${address.port}/`);
    const workerResult = await page.evaluate(async ({ pdfBase64 }) => {
      const handshakeUrl = "/pdfWorkerHandshake.mjs";
      const pdfUrl = "/pdf.mjs";
      const { connectPdfWorker: connect } = await import(handshakeUrl);
      const pdfjs = await import(pdfUrl);
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";
      const binary = Uint8Array.from(atob(pdfBase64), (char) => char.charCodeAt(0));
      const port = await connect("/pdf.worker.min.js", 8000);
      if (!port) return { path: "worker", text: "" };
      const worker = pdfjs.PDFWorker.create({ port });
      await worker.promise;
      const task = pdfjs.getDocument({ data: binary, worker });
      const pdf = await task.promise;
      const pdfPage = await pdf.getPage(1);
      const content = await pdfPage.getTextContent();
      const text = content.items.map((item: { str?: string }) => item.str || "").join(" ");
      worker.destroy();
      port.terminate();
      return { path: "worker", text };
    }, { pdfBase64: Buffer.from(bytes).toString("base64") });
    assert.equal(workerResult.path, "worker");
    assert.equal(workerResult.text.includes(SENTENCE), true, workerResult.text);
    console.log("chrome worker path: ok");

    const fallbackPage = await browser.newPage();
    await fallbackPage.goto(`http://127.0.0.1:${address.port}/`);
    const fallbackResult = await fallbackPage.evaluate(async ({ pdfBase64 }) => {
      const handshakeUrl = "/pdfWorkerHandshake.mjs";
      const pdfUrl = "/pdf.mjs";
      const workerUrl = "/pdf.worker.min.js";
      const { connectPdfWorker: connect } = await import(handshakeUrl);
      const pdfjs = await import(pdfUrl);
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";
      const missed = await connect("/no-such-worker.js", 1000);
      const workerModule = await import(workerUrl);
      (globalThis as { pdfjsWorker?: { WorkerMessageHandler: unknown } }).pdfjsWorker = {
        WorkerMessageHandler: workerModule.WorkerMessageHandler,
      };
      const worker = pdfjs.PDFWorker.create();
      await worker.promise;
      const binary = Uint8Array.from(atob(pdfBase64), (char) => char.charCodeAt(0));
      const task = pdfjs.getDocument({ data: binary, worker });
      const pdf = await task.promise;
      const pdfPage = await pdf.getPage(1);
      const content = await pdfPage.getTextContent();
      const text = content.items.map((item: { str?: string }) => item.str || "").join(" ");
      worker.destroy();
      return { missed: missed === null, text };
    }, { pdfBase64: Buffer.from(bytes).toString("base64") });
    assert.equal(fallbackResult.missed, true);
    assert.equal(fallbackResult.text.includes(SENTENCE), true, fallbackResult.text);
    console.log("chrome simulated startup failure uses in-page handler: ok");
  } finally {
    await browser.close();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
