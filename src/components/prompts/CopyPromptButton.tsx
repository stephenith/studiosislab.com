"use client";

import { useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";

type CopyStatus = "idle" | "copied" | "fallback" | "failed";

export default function CopyPromptButton({ promptId, text }: { promptId: string; text: string }) {
  const promptRef = useRef<HTMLPreElement>(null);
  const [status, setStatus] = useState<CopyStatus>("idle");

  const selectPrompt = () => {
    const node = promptRef.current;
    const selection = window.getSelection();
    if (!node || !selection) return;
    const range = document.createRange();
    range.selectNodeContents(node);
    selection.removeAllRanges();
    selection.addRange(range);
  };

  const copy = async () => {
    try {
      if (!window.isSecureContext || !navigator.clipboard?.writeText) {
        selectPrompt();
        setStatus("fallback");
        trackEvent("prompt_copy", { prompt_id: promptId, outcome: "fallback" });
        return;
      }
      await navigator.clipboard.writeText(text);
      setStatus("copied");
      trackEvent("prompt_copy", { prompt_id: promptId, outcome: "copied" });
    } catch {
      try {
        selectPrompt();
        setStatus("fallback");
        trackEvent("prompt_copy", { prompt_id: promptId, outcome: "fallback" });
      } catch {
        setStatus("failed");
        trackEvent("prompt_copy", { prompt_id: promptId, outcome: "failed" });
      }
    }
  };

  return (
    <div>
      <pre
        ref={promptRef}
        id="prompt-text"
        aria-labelledby="prompt-text-heading"
        className="mt-3 max-w-full select-text whitespace-pre-wrap rounded-2xl border border-zinc-200 bg-zinc-50 p-4 font-sans text-sm leading-relaxed text-zinc-900"
      >
        {text}
      </pre>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="inline-flex min-h-11 items-center rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
          onClick={() => void copy()}
        >
          {status === "copied" ? "Copied" : "Copy prompt"}
        </button>
        <p className="text-sm text-zinc-600" aria-live="polite">
          {status === "copied" ? "Copied" : ""}
          {status === "fallback"
            ? "Clipboard copy is unavailable in this browser. The prompt is selected. Use your browser’s Copy command."
            : ""}
          {status === "failed"
            ? "The prompt could not be copied automatically. Select the prompt above and use your browser’s Copy command."
            : ""}
        </p>
      </div>
    </div>
  );
}
