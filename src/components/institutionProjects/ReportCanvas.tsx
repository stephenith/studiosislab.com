"use client";

import { useEffect, useState, type ReactNode } from "react";
import { coverWaves, type LaidPage, type ReportLayout } from "@/lib/institutionProjects/layout";

const PT_TO_MM = 25.4 / 72;

function cssFont(font: string | undefined) {
  if (font === "times") return '"Times New Roman", Times, serif';
  if (font === "courier") return '"Courier New", Courier, monospace';
  return "Helvetica, Arial, sans-serif";
}

function CoverWaves() {
  const waves = coverWaves();
  return (
    <svg viewBox="0 0 210 297" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
      {waves.map((wave) => (
        <path
          key={wave.rgb.join("-")}
          d={`M ${wave.points.map((point) => point.join(" ")).join(" L ")} Z`}
          fill={`rgb(${wave.rgb.join(",")})`}
        />
      ))}
    </svg>
  );
}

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
  onSelectPage,
  activeEditor,
}: {
  layout: ReportLayout;
  activeBlockId: string | null;
  onSelectBlock: (blockId: string, pageIndex: number) => void;
  onSelectPage: (pageIndex: number) => void;
  activeEditor?: { pageIndex: number; node: ReactNode } | null;
}) {
  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-10 px-4 py-8">
      {layout.pages.map((page) => (
        <ScaledPage
          key={page.index}
          page={page}
          activeBlockId={activeBlockId}
          onSelectBlock={onSelectBlock}
          onSelectPage={onSelectPage}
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
  onSelectPage,
  activeEditor,
}: {
  page: LaidPage;
  activeBlockId: string | null;
  onSelectBlock: (blockId: string, pageIndex: number) => void;
  onSelectPage: (pageIndex: number) => void;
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
        className="relative mx-auto overflow-hidden bg-white shadow-md ring-1 ring-zinc-200"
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
          onClick={() => onSelectPage(page.index)}
        >
          {page.kind === "cover" ? <CoverWaves /> : null}
          {page.rules.map((rule) => (
            <span
              key={`${rule.y}-${rule.x}`}
              className="pointer-events-none absolute bg-[#338D11]"
              style={{ left: `${rule.x}mm`, top: `${rule.y}mm`, width: `${rule.widthMm}mm`, height: "0.35mm" }}
            />
          ))}
          {page.images.map((image) => (
            <button
              key={`${image.blockId}-${image.y}`}
              type="button"
              className={`absolute border border-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600 ${activeBlockId === image.blockId ? "ring-2 ring-[#338D11]" : ""}`}
              style={{ left: `${image.x}mm`, top: `${image.y}mm`, width: `${image.widthMm}mm`, height: `${image.heightMm}mm` }}
              onClick={(event) => {
                event.stopPropagation();
                onSelectBlock(image.blockId, page.index);
              }}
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
            const clickable = line.blockId !== "page-number";
            return (
              <button
                key={`${line.blockId}-${index}-${line.y}`}
                type="button"
                className={`absolute whitespace-pre border-0 bg-transparent p-0 text-left text-zinc-900 ${clickable ? "cursor-text" : "pointer-events-none"}`}
                style={{
                  left: `${line.x}mm`,
                  top: `${top}mm`,
                  fontSize: `${line.fontSizePt}pt`,
                  fontFamily: cssFont(line.fontFamily),
                  fontWeight: fontWeight(line.fontStyle),
                  fontStyle: fontStyle(line.fontStyle),
                  textDecoration: line.underline ? "underline" : "none",
                  letterSpacing: line.charSpaceMm ? `${line.charSpaceMm}mm` : undefined,
                  lineHeight: 1,
                }}
                onClick={
                  clickable
                    ? (event) => {
                        event.stopPropagation();
                        onSelectBlock(line.blockId, page.index);
                      }
                    : undefined
                }
              >
                {line.text || " "}
              </button>
            );
          })}
        </div>
      </article>
    </div>
  );
}
