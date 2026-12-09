type SpeechAvailability = "available" | "unavailable" | "downloadable" | "downloading" | string;

type SpeechRecognitionCtor = {
  available?: (options?: { langs?: string[]; processLocally?: boolean }) => Promise<SpeechAvailability>;
  new (): {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    processLocally: boolean;
    onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript?: string }> & { isFinal?: boolean }> }) => void) | null;
    onerror: ((event: { error?: string }) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
    abort: () => void;
  };
};

function recognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const host = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return host.SpeechRecognition || host.webkitSpeechRecognition || null;
}

/** True only when the browser reports on-device recognition for the language. */
export function dictationIsReady(value: unknown): boolean {
  return value === "available";
}

export async function localDictationAvailable(lang = "en-US"): Promise<boolean> {
  const Ctor = recognitionCtor();
  if (!Ctor || typeof Ctor.available !== "function") return false;
  try {
    const result = await Ctor.available({ langs: [lang], processLocally: true });
    return dictationIsReady(result);
  } catch {
    return false;
  }
}

export function startLocalDictation(
  lang: string,
  handlers: {
    onFinal: (transcript: string) => void;
    onEnd: () => void;
    onError: () => void;
  }
): { stop: () => void } | null {
  const Ctor = recognitionCtor();
  if (!Ctor) return null;
  const recognition = new Ctor();
  recognition.lang = lang;
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.processLocally = true;
  recognition.onresult = (event) => {
    let text = "";
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      if (!result?.isFinal) continue;
      text += String(result[0]?.transcript || "");
    }
    const cleaned = text.replace(/\s+/g, " ").trim();
    if (cleaned) handlers.onFinal(cleaned);
  };
  recognition.onerror = () => handlers.onError();
  recognition.onend = () => handlers.onEnd();
  try {
    recognition.start();
  } catch {
    handlers.onError();
    return null;
  }
  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        recognition.abort();
      }
    },
  };
}
