"use client";

import { useEffect, useState } from "react";
import { newBlockId, type ReportBlock } from "@/lib/institutionProjects/types";

export type TextFormatId = "title" | "h1" | "h2" | "h3" | "body";

const FORMATS: {
  id: TextFormatId;
  name: string;
  detail: string;
  size: number;
  bold: boolean;
}[] = [
  { id: "title", name: "Document title", detail: "22pt bold", size: 22, bold: true },
  { id: "h1", name: "Heading 1", detail: "16pt bold", size: 16, bold: true },
  { id: "h2", name: "Heading 2", detail: "14pt bold", size: 14, bold: true },
  { id: "h3", name: "Heading 3", detail: "12pt bold", size: 12, bold: true },
  { id: "body", name: "Body text", detail: "11pt regular", size: 11, bold: false },
];

export function textBlockForFormat(id: TextFormatId): ReportBlock {
  const format = FORMATS.find((item) => item.id === id) || FORMATS[4];
  if (format.id === "body") {
    return { id: newBlockId(), kind: "paragraph", text: format.name, align: "left", fontSizePt: 11 };
  }
  const level = format.id === "h2" ? 2 : format.id === "h3" ? 3 : 1;
  return {
    id: newBlockId(),
    kind: "heading",
    text: format.name,
    level,
    align: "left",
    bold: true,
    fontSizePt: format.size,
  };
}

export function TextInsertMenu({ onChoose }: { onChoose: (id: TextFormatId) => void }) {
  return (
    <div role="menu" aria-label="Add text" className="absolute left-0 top-full z-40 mt-1 w-[min(18rem,calc(100vw-1.5rem))] rounded-xl border border-zinc-200 bg-white p-1 shadow-lg">
      {FORMATS.map((format) => (
        <button
          key={format.id}
          type="button"
          role="menuitem"
          className="flex w-full items-baseline justify-between gap-3 rounded-lg px-3 py-2 text-left text-zinc-900 hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600"
          onClick={() => onChoose(format.id)}
        >
          <span style={{ fontSize: `${format.size}px`, fontWeight: format.bold ? 700 : 400, lineHeight: 1.2 }}>{format.name}</span>
          <span className="shrink-0 text-xs text-zinc-500">{format.detail}</span>
        </button>
      ))}
    </div>
  );
}

type ImageResult = {
  id: string;
  previewUrl: string;
  fullUrl: string;
  photographer: string;
};

export function ImageInsertMenu({
  onFile,
  onCopied,
}: {
  onFile: (file: File) => void;
  onCopied: (src: string, credit: string) => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [results, setResults] = useState<ImageResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [copying, setCopying] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      setLoading(true);
      setNotice("");
      try {
        const response = await fetch(`/api/images/search${debounced ? `?q=${encodeURIComponent(debounced)}` : ""}`, { signal: controller.signal });
        const json = (await response.json().catch(() => ({}))) as { items?: ImageResult[]; error?: string };
        if (controller.signal.aborted) return;
        const items = Array.isArray(json.items) ? json.items : [];
        setResults(items);
        if (response.status === 429 || json.error === "rate_limit") {
          setNotice("Pixabay is limiting searches right now. Wait a minute, or upload an image.");
        } else if (!response.ok || json.error === "unavailable") {
          setNotice("Image search is unavailable right now. Upload an image instead.");
        } else if (debounced && items.length === 0) {
          setNotice("No images found.");
        }
      } catch (error) {
        if ((error as { name?: string })?.name === "AbortError") return;
        setResults([]);
        setNotice("Image search is unavailable right now. Upload an image instead.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void run();
    return () => controller.abort();
  }, [debounced]);

  async function choose(item: ImageResult) {
    if (copying) return;
    setCopying(true);
    setNotice("");
    try {
      const response = await fetch("/api/images/pixabay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: item.fullUrl }),
      });
      const json = (await response.json().catch(() => ({}))) as { dataUrl?: string; error?: string };
      if (!response.ok || !json.dataUrl?.startsWith("data:image/")) {
        if (response.status === 429 || json.error === "rate_limit") {
          setNotice("Pixabay is limiting downloads right now. Wait a minute, or upload an image.");
        } else if (json.error === "too-large") {
          setNotice("Images must be smaller than 10 MB.");
        } else {
          setNotice("That image could not be added.");
        }
        return;
      }
      const credit = item.photographer ? `Photo by ${item.photographer} on Pixabay` : "Photo from Pixabay";
      await onCopied(json.dataUrl, credit);
    } catch {
      setNotice("That image could not be added.");
    } finally {
      setCopying(false);
    }
  }

  return (
    <div role="dialog" aria-label="Add image" className="absolute left-0 top-full z-40 mt-1 w-[min(22rem,calc(100vw-1.5rem))] rounded-xl border border-zinc-200 bg-white p-3 shadow-lg">
      <label className="block text-xs font-medium text-zinc-700">
        Search images
        <input
          type="search"
          value={search}
          aria-label="Search images"
          placeholder="Search Pixabay"
          onChange={(event) => setSearch(event.target.value)}
          className="mt-1 w-full rounded-lg border border-zinc-300 px-2 py-1.5 text-sm"
        />
      </label>
      <p className="mt-2 text-xs text-zinc-500">
        Photos from{" "}
        <a href="https://pixabay.com/" target="_blank" rel="noreferrer" className="underline">
          Pixabay
        </a>
        . They are free under the Pixabay Content License, and the photographer credit is saved with the image.
      </p>
      <div className="mt-2 max-h-52 overflow-y-auto">
        {loading ? <p className="py-6 text-center text-sm text-zinc-500">Searching…</p> : null}
        {!loading && notice ? <p className="py-3 text-sm text-zinc-600">{notice}</p> : null}
        {!loading && results.length > 0 ? (
          <div className="grid grid-cols-4 gap-2">
            {results.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={copying}
                title={item.photographer ? `Photo by ${item.photographer} on Pixabay` : "Photo from Pixabay"}
                className="aspect-square overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 disabled:opacity-50"
                onClick={() => void choose(item)}
              >
                {/* Pixabay allows these preview URLs while the results are on screen. */}
                <img src={item.previewUrl} alt={item.photographer ? `Photo by ${item.photographer} on Pixabay` : "Pixabay photo"} className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        ) : null}
        {copying ? <p className="pt-2 text-sm text-zinc-600">Copying image…</p> : null}
      </div>
      <label className="mt-3 flex w-full cursor-pointer items-center justify-center rounded-xl border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50">
        Upload image
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onFile(file);
          }}
        />
      </label>
    </div>
  );
}
