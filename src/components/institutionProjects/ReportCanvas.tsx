"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { LaidPage, ReportLayout } from "@/lib/institutionProjects/layout";

const PT_TO_MM = 25.4 / 72;

function fontWeight(style: string) {
  return style === "bold" || style === "bolditalic" ? 700 : 400;
}

function fontStyle(style: string) {
  return style === "italic" || style === "bolditalic" ? "italic" : "normal";
}

export default function ReportCanvas({
  layout,
  activeBlockId,
  onSelectBlock,
  activeEditor,
}: {
  layout: ReportLayout;
  activeBlockId: string | null;
  onSelectBlock: (blockId: string, pageIndex: number) => void;
  activeEditor?: { pageIndex: number; node: ReactNode } | null;
}) {
  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col gap-8 px-3 py-6">
      {layout.pages.map((page) => (
        <ScaledPage
          key={page.index}
          page={page}
          activeBlockId={activeBlockId}
          onSelectBlock={onSelectBlock}
          activeEditor={activeEditor?.pageIndex === page.index ? activeEditor.node : null}
        />
      ))}
    </div>
  );
}

function ScaledPage({
  page,
  activeBlockId,
  onSelectBlock,
  activeEditor,
}: {
  page: LaidPage;
  activeBlockId: string | null;
  onSelectBlock: (blockId: string, pageIndex: number) => void;
  activeEditor?: ReactNode;
}) {
  const [scale, setScale] = useState(1);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const node = document.getElementById(`report-page-slot-${page.index}`);
    if (!node) return;
    const update = () => {
      const next = node.clientWidth;
      setWidth(next);
      const pagePx = (210 / 25.4) * 96;
      setScale(next > 0 ? Math.min(1, next / pagePx) : 1);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [page.index]);

  const pagePx = (210 / 25.4) * 96;
  const pageHeight = ((297 / 25.4) * 96) * scale;

  return (
    <div id={`report-page-slot-${page.index}`} className="w-full">
      <article
        id={`report-page-${page.index}`}
        aria-label={page.kind === "cover" ? "Cover page" : `Page ${page.index + 1}`}
        className="relative mx-auto overflow-hidden bg-white shadow-sm ring-1 ring-zinc-300"
        style={{ width: width ? Math.min(width, pagePx) : "100%", height: pageHeight || undefined }}
      >
        <div
          className="absolute left-0 top-0 bg-white"
          style={{
            width: "210mm",
            height: "297mm",
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          {page.images.map((image) => (
            <button
              key={`${image.blockId}-${image.y}`}
              type="button"
              className={`absolute border border-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600 ${activeBlockId === image.blockId ? "ring-2 ring-[#338D11]" : ""}`}
              style={{ left: `${image.x}mm`, top: `${image.y}mm`, width: `${image.widthMm}mm`, height: `${image.heightMm}mm` }}
              onClick={() => onSelectBlock(image.blockId, page.index)}
            >
              {image.src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image.src} alt={image.alt} className="h-full w-full object-contain" />
              ) : (
                <span className="flex h-full items-center justify-center text-xs text-zinc-400">Image</span>
              )}
            </button>
          ))}
          {activeEditor}
          {page.lines.map((line, index) => {
            if (line.blockId === activeBlockId) return null;
            const top = line.y - line.fontSizePt * PT_TO_MM;
            const clickable = line.blockId !== "cover" && line.blockId !== "page-number";
            return (
              <span
                key={`${line.blockId}-${index}-${line.y}`}
                className={`absolute whitespace-pre text-zinc-900 ${clickable ? "cursor-text" : ""}`}
                style={{
                  left: `${line.x}mm`,
                  top: `${top}mm`,
                  fontSize: `${line.fontSizePt}pt`,
                  fontFamily: "Helvetica, Arial, sans-serif",
                  fontWeight: fontWeight(line.fontStyle),
                  fontStyle: fontStyle(line.fontStyle),
                  textDecoration: line.underline ? "underline" : "none",
                  lineHeight: 1,
                }}
                onClick={clickable ? () => onSelectBlock(line.blockId, page.index) : undefined}
              >
                {line.text || " "}
              </span>
            );
          })}
        </div>
      </article>
    </div>
  );
}
