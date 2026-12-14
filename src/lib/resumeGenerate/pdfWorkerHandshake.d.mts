export function connectPdfWorker(
  workerSrc: string,
  timeoutMs: number,
  WorkerConstructor?: typeof Worker,
): Promise<Worker | null>;
