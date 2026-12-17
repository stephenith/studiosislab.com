"use client";

import { ChevronDown, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  STANDARD_FONT_VARIANTS,
  catalogFamilies,
  catalogFamily,
  isStandardFont,
  loadFontCatalog,
  paintIsBold,
  paintIsItalic,
  projectFontLabel,
  variantFor,
  type CatalogVariant,
} from "@/lib/institutionProjects/projectFonts";
import type { TextPaint } from "@/lib/institutionProjects/types";

const ROW_HEIGHT = 40;
const BUILT_IN = [
  { id: "helvetica", label: "Helvetica" },
  { id: "times", label: "Times" },
  { id: "courier", label: "Courier" },
];

type ProjectFontControlsProps = {
  paint: TextPaint;
  heading: boolean;
  disabled: boolean;
  onMouseDown: () => void;
  onFamily: (family: string) => void;
  onVariant: (variantId: string) => void;
};

export function ProjectFontControls({ paint, heading, disabled, onMouseDown, onFamily, onVariant }: ProjectFontControlsProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  const [catalogReady, setCatalogReady] = useState(catalogFamilies().length > 0);

  useEffect(() => {
    let cancel = false;
    loadFontCatalog()
      .then(() => {
        if (!cancel) setCatalogReady(true);
      })
      .catch(() => {
        if (!cancel) setCatalogReady(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  const choices = useMemo(() => {
    const catalog = catalogFamilies().map((family) => ({ id: family.family, label: family.family }));
    return [...BUILT_IN, ...catalog];
  }, [catalogReady]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return choices;
    return choices.filter((choice) => choice.label.toLowerCase().includes(needle));
  }, [choices, query]);

  const rowVirtualizer = useVirtualizer({
    count: shown.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
  });

  const selectedId = isStandardFont(paint.fontFamily) || !paint.fontFamily ? paint.fontFamily || "helvetica" : catalogFamily(paint.fontFamily)?.family || paint.fontFamily;
  const family = catalogFamily(paint.fontFamily);
  const variants: CatalogVariant[] = family ? family.variants : STANDARD_FONT_VARIANTS;
  let variantId = "normal";
  if (family) {
    try {
      variantId = variantFor(family, paint, heading).id;
    } catch {
      variantId = variants[0]?.id || "";
    }
  } else {
    const bold = paintIsBold(paint, heading);
    const italic = paintIsItalic(paint);
    variantId = bold && italic ? "bolditalic" : bold ? "bold" : italic ? "italic" : "normal";
  }

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const next = Math.max(0, shown.findIndex((choice) => choice.id === selectedId));
    setHighlighted(next);
    searchRef.current?.focus();
  }, [open, shown, selectedId]);

  const choose = (id: string) => {
    setOpen(false);
    setQuery("");
    onFamily(id);
  };

  return (
    <div className="space-y-3">
      <div ref={rootRef} className="relative">
        <p className="text-xs font-medium text-zinc-700">Font</p>
        <button
          type="button"
          disabled={disabled}
          aria-label="Font family"
          aria-haspopup="listbox"
          aria-expanded={open}
          onMouseDown={onMouseDown}
          onClick={() => setOpen((current) => !current)}
          className="mt-1 flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-left text-sm hover:bg-zinc-50 disabled:opacity-50"
        >
          <span className="truncate">{projectFontLabel(paint.fontFamily)}</span>
          <ChevronDown size={14} className={`shrink-0 text-zinc-400 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open ? (
          <div className="absolute left-0 right-0 top-full z-30 mt-1 rounded-xl border border-zinc-200 bg-white shadow-lg">
            <div className="p-2">
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  ref={searchRef}
                  aria-label="Search fonts"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      event.preventDefault();
                      setOpen(false);
                      setQuery("");
                    }
                    if (event.key === "ArrowDown") {
                      event.preventDefault();
                      const next = Math.min(shown.length - 1, highlighted + 1);
                      setHighlighted(next);
                      rowVirtualizer.scrollToIndex(next, { align: "auto" });
                    }
                    if (event.key === "ArrowUp") {
                      event.preventDefault();
                      const next = Math.max(0, highlighted - 1);
                      setHighlighted(next);
                      rowVirtualizer.scrollToIndex(next, { align: "auto" });
                    }
                    if (event.key === "Enter" && shown[highlighted]) {
                      event.preventDefault();
                      choose(shown[highlighted].id);
                    }
                  }}
                  placeholder="Search fonts..."
                  className="w-full rounded-md border border-zinc-200 py-2 pl-8 pr-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                />
              </div>
            </div>
            {shown.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-zinc-500">No fonts found</p>
            ) : (
              <div ref={listRef} id="project-font-list" role="listbox" aria-label="Font family" className="h-64 overflow-y-auto">
                <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: "relative" }}>
                  {rowVirtualizer.getVirtualItems().map((row) => {
                    const choice = shown[row.index];
                    const selected = choice.id === selectedId;
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onMouseDown={(event) => {
                          onMouseDown();
                          event.preventDefault();
                          choose(choice.id);
                        }}
                        onMouseEnter={() => setHighlighted(row.index)}
                        className={`absolute left-0 right-0 truncate px-3 text-left text-sm ${selected ? "bg-blue-50 text-blue-700" : row.index === highlighted ? "bg-zinc-100" : "hover:bg-zinc-50"}`}
                        style={{ height: `${row.size}px`, transform: `translateY(${row.start}px)` }}
                      >
                        <span className="block truncate leading-10">{choice.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
      <div>
        <label className="block text-xs font-medium text-zinc-700" htmlFor="project-font-style">
          Font Style
        </label>
        <div className="relative mt-1">
          <select
            id="project-font-style"
            aria-label="Font style"
            disabled={disabled || variants.length === 0}
            value={variantId}
            onMouseDown={onMouseDown}
            onChange={(event) => onVariant(event.target.value)}
            className="w-full appearance-none rounded-lg border border-zinc-300 bg-white px-3 py-2 pr-8 text-sm disabled:opacity-50"
          >
            {variants.map((variant) => (
              <option key={variant.id} value={variant.id}>
                {variant.label}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400" />
        </div>
      </div>
    </div>
  );
}
