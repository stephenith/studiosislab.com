/**
 * pdfjs-dist 5.5.207 worker handshake.
 * The worker posts { action: "ready" }. The page posts { action: "test" }
 * with a transferred empty Uint8Array. The worker replies with
 * `data instanceof Uint8Array`. A falsy reply, an error, or the timeout
 * returns null and terminates the worker. Listeners are removed first.
 * Plain script so the browser test can import the same function.
 */
export function connectPdfWorker(workerSrc, timeoutMs, WorkerConstructor) {
  const WorkerImpl = WorkerConstructor ?? globalThis.Worker;
  if (typeof WorkerImpl !== "function") return Promise.resolve(null);

  return new Promise((resolve) => {
    let worker;
    try {
      worker = new WorkerImpl(workerSrc, { type: "module" });
    } catch {
      resolve(null);
      return;
    }

    let settled = false;
    let timer;
    const finish = (port) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      worker.removeEventListener("messageerror", onError);
      if (!port) {
        try {
          worker.terminate();
        } catch {
          // Stopping a failed thread must not replace the setup result.
        }
      }
      resolve(port);
    };
    const onError = () => finish(null);
    const sendTest = () => {
      const testObj = new Uint8Array();
      worker.postMessage(
        { sourceName: "main", targetName: "worker", action: "test", data: testObj },
        [testObj.buffer],
      );
    };
    const onMessage = (event) => {
      const message = event.data;
      if (!message || message.targetName !== "main") return;
      if (message.action === "ready") {
        try {
          sendTest();
        } catch {
          finish(null);
        }
        return;
      }
      if (message.action === "test") finish(message.data ? worker : null);
    };

    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.addEventListener("messageerror", onError);
    timer = setTimeout(() => finish(null), timeoutMs);
    try {
      sendTest();
    } catch {
      finish(null);
    }
  });
}
