"use client";

import { Copy, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type DragEvent, type ReactNode } from "react";
import { coverWaves, type LaidImage, type LaidLine, type LaidPage, type ReportLayout } from "@/lib/institutionProjects/layout";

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

function selectionBounds(page: LaidPage, activeKey: string | null) {
  if (!activeKey) return null;
  const boxes = [
    ...page.lines.filter((line) => line.selectKey === activeKey).map((line) => ({
      x: line.x,
      y: line.y - line.fontSizePt * PT_TO_MM,
      w: Math.max(line.widthMm, 16),
      h: line.fontSizePt * PT_TO_MM * 1.35,
    })),
    ...page.images.filter((image) => image.selectKey === activeKey).map((image) => ({
      x: image.x,
      y: image.y,
      w: image.widthMm,
      h: image.heightMm,
    })),
  ];
  if (!boxes.length) return null;
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.w));
  const bottom = Math.max(...boxes.map((box) => box.y + box.h));
  return { left: Math.max(4, left - 1), top: Math.max(2, top - 1), width: right - left + 2, height: bottom - top + 2 };
}

const pageButton =
  "inline-flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-800 shadow-sm hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 disabled:cursor-not-allowed disabled:opacity-40";

export default function ReportCanvas({
  layout,
  activeKey,
  selectedPage,
  canEdit,
  onSelectLine,
  onSelectImage,
  onSelectPage,
  onAddPage,
  onDeletePage,
  onDuplicatePage,
  onDuplicateSelection,
  onDeleteSelection,
  onCoverValue,
  renderEditor,
  dropPage,
  onDragOverPage,
  onDragLeavePage,
  onDropPage,
}: {
  layout: ReportLayout;
  activeKey: string | null;
  selectedPage: number;
  canEdit: boolean;
  onSelectLine: (line: LaidLine, pageIndex: number) => void;
  onSelectImage: (image: LaidImage, pageIndex: number) => void;
  onSelectPage: (pageIndex: number) => void;
  onAddPage: () => void;
  onDeletePage: () => void;
  onDuplicatePage: () => void;
  onDuplicateSelection: () => void;
  onDeleteSelection: () => void;
  onCoverValue: (selectKey: string, value: string) => void;
  renderEditor?: (pageIndex: number) => ReactNode;
  dropPage?: number | null;
  onDragOverPage?: (pageIndex: number, event: DragEvent<HTMLElement>) => void;
  onDragLeavePage?: (pageIndex: number, event: DragEvent<HTMLElement>) => void;
  onDropPage?: (pageIndex: number, event: DragEvent<HTMLElement>) => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-4 px-4 py-8">
      {layout.pages.map((page) => {
        const editor = renderEditor?.(page.index) ?? null;
        return (
          <ScaledPage
            key={page.index}
            page={page}
            selected={page.index === selectedPage}
            canEdit={canEdit}
            activeKey={activeKey}
            hideBodyText={Boolean(editor)}
            onSelectLine={onSelectLine}
            onSelectImage={onSelectImage}
            onSelectPage={onSelectPage}
            onAddPage={onAddPage}
            onDeletePage={onDeletePage}
            onDuplicatePage={onDuplicatePage}
            onDuplicateSelection={onDuplicateSelection}
            onDeleteSelection={onDeleteSelection}
            onCoverValue={onCoverValue}
            activeEditor={editor}
            dropTarget={dropPage === page.index}
            onDragOverPage={onDragOverPage}
            onDragLeavePage={onDragLeavePage}
            onDropPage={onDropPage}
          />
        );
      })}
    </div>
  );
}

function ScaledPage({
  page,
  selected,
  canEdit,
  activeKey,
  hideBodyText,
  onSelectLine,
  onSelectImage,
  onSelectPage,
  onAddPage,
  onDeletePage,
  onDuplicatePage,
  onDuplicateSelection,
  onDeleteSelection,
  onCoverValue,
  activeEditor,
  dropTarget,
  onDragOverPage,
  onDragLeavePage,
  onDropPage,
}: {
  page: LaidPage;
  selected: boolean;
  canEdit: boolean;
  activeKey: string | null;
  hideBodyText: boolean;
  onSelectLine: (line: LaidLine, pageIndex: number) => void;
  onSelectImage: (image: LaidImage, pageIndex: number) => void;
  onSelectPage: (pageIndex: number) => void;
  onAddPage: () => void;
  onDeletePage: () => void;
  onDuplicatePage: () => void;
  onDuplicateSelection: () => void;
  onDeleteSelection: () => void;
  onCoverValue: (selectKey: string, value: string) => void;
  activeEditor?: ReactNode;
  dropTarget?: boolean;
  onDragOverPage?: (pageIndex: number, event: DragEvent<HTMLElement>) => void;
  onDragLeavePage?: (pageIndex: number, event: DragEvent<HTMLElement>) => void;
  onDropPage?: (pageIndex: number, event: DragEvent<HTMLElement>) => void;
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
        data-page-index={page.index}
        aria-label={page.kind === "cover" ? "Cover page" : `Page ${page.index + 1}`}
        aria-current={selected ? "page" : undefined}
        className={`relative mx-auto overflow-hidden bg-white shadow-md ${selected || dropTarget ? "ring-2 ring-[#3B82F6]" : "ring-1 ring-zinc-200"}`}
        style={{ width: width ? Math.min(width, pagePx) : "100%", height: pageHeight || undefined }}
        onDragOver={(event) => onDragOverPage?.(page.index, event)}
        onDragLeave={(event) => onDragLeavePage?.(page.index, event)}
        onDrop={(event) => onDropPage?.(page.index, event)}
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
          {dropTarget ? <div className="pointer-events-none absolute inset-3 z-40 rounded-sm border-2 border-dashed border-[#3B82F6]" /> : null}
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
              className={`absolute border border-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600 ${image.selectKey === activeKey ? "ring-2 ring-[#338D11]" : ""}`}
              style={{ left: `${image.x}mm`, top: `${image.y}mm`, width: `${image.widthMm}mm`, height: `${image.heightMm}mm`, opacity: image.opacity ?? 1 }}
              onClick={(event) => {
                event.stopPropagation();
                onSelectImage(image, page.index);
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
            const editingCover = Boolean(line.selectKey && line.selectKey === activeKey && line.coverField);
            const firstCoverLine = editingCover && page.lines.find((item) => item.selectKey === line.selectKey) === line;
            if (line.selectKey?.startsWith("block:") && line.selectKey === activeKey && hideBodyText) return null;
            if (editingCover && !firstCoverLine) return null;
            const top = line.y - line.fontSizePt * PT_TO_MM;
            const clickable = line.blockId !== "page-number";
            const textStyle = {
              fontSize: `${line.fontSizePt}pt`,
              fontFamily: cssFont(line.fontFamily),
              fontWeight: fontWeight(line.fontStyle),
              fontStyle: fontStyle(line.fontStyle),
              textDecoration: line.underline ? "underline" : "none",
              letterSpacing: line.charSpaceMm ? `${line.charSpaceMm}mm` : undefined,
              color: line.color || "#141414",
              opacity: line.opacity ?? 1,
              lineHeight: 1,
            };
            if (firstCoverLine && canEdit && line.selectKey) {
              const fieldLines = page.lines.filter((item) => item.selectKey === line.selectKey);
              const fieldHeight = fieldLines.reduce((sum, item) => sum + item.fontSizePt * PT_TO_MM * (item.lineSpacing || 1.35), 0);
              return (
                <div
                  key={line.selectKey}
                  className="absolute z-10 flex items-start justify-center"
                  style={{ left: "12mm", top: `${top}mm`, width: "186mm", ...textStyle }}
                  onClick={(event) => event.stopPropagation()}
                >
                  {line.coverLabel ? <span className="whitespace-pre">{line.coverLabel}</span> : null}
                  <textarea
                    aria-label={line.coverLabel?.replace(/:\s*$/, "") || line.coverPlaceholder || "Cover text"}
                    data-fragment={line.selectKey}
                    value={line.coverValue || ""}
                    placeholder={line.coverPlaceholder || ""}
                    rows={Math.max(1, fieldLines.length)}
                    onChange={(event) => onCoverValue(line.selectKey || "", event.target.value)}
                    onClick={(event) => event.stopPropagation()}
                    className="min-w-[4rem] flex-1 resize-none overflow-hidden bg-transparent text-center outline-none"
                    style={{ ...textStyle, height: `${Math.max(fieldHeight, line.fontSizePt * PT_TO_MM)}mm` }}
                  />
                </div>
              );
            }
            return (
              <button
                key={`${line.blockId}-${index}-${line.y}`}
                type="button"
                className={`absolute whitespace-pre border-0 bg-transparent p-0 text-left ${clickable ? "cursor-text" : "pointer-events-none"}`}
                style={{ left: `${line.x}mm`, top: `${top}mm`, ...textStyle }}
                onClick={
                  clickable
                    ? (event) => {
                        event.stopPropagation();
                        onSelectLine(line, page.index);
                      }
                    : undefined
                }
              >
                {line.text || " "}
              </button>
            );
          })}
          {canEdit && activeKey && selectionBounds(page, activeKey) ? (
            <SelectionChrome
              bounds={selectionBounds(page, activeKey)!}
              showBox={activeKey.startsWith("block:") || activeKey.startsWith("field:") || activeKey.startsWith("extra:")}
              duplicateTitle={activeKey.startsWith("logo:") ? "A cover has one logo" : "Duplicate"}
              duplicateDisabled={activeKey.startsWith("logo:")}
              onDuplicate={onDuplicateSelection}
              onDelete={onDeleteSelection}
            />
          ) : null}
        </div>
      </article>
      <div className="flex h-14 items-center justify-center gap-3">
        {selected ? (
          <PageControls
            canEdit={canEdit}
            onAddPage={onAddPage}
            onDeletePage={onDeletePage}
            onDuplicatePage={onDuplicatePage}
          />
        ) : null}
      </div>
    </div>
  );
}

function SelectionChrome({
  bounds,
  showBox,
  duplicateTitle,
  duplicateDisabled,
  onDuplicate,
  onDelete,
}: {
  bounds: { left: number; top: number; width: number; height: number };
  showBox: boolean;
  duplicateTitle: string;
  duplicateDisabled: boolean;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const below = bounds.top < 14;
  const toolbarTop = below ? bounds.top + bounds.height + 2 : Math.max(1, bounds.top - 12);
  const center = Math.min(188, Math.max(22, bounds.left + bounds.width / 2));
  return (
    <>
      {showBox ? (
        <div
          className="pointer-events-none absolute z-20 rounded-sm ring-2 ring-[#3B82F6]"
          style={{ left: `${bounds.left}mm`, top: `${bounds.top}mm`, width: `${Math.min(bounds.width, 200)}mm`, height: `${bounds.height}mm` }}
        />
      ) : null}
      <div
        className="absolute z-30 flex gap-1 rounded-xl bg-white p-1 shadow-lg"
        style={{ left: `${center}mm`, top: `${toolbarTop}mm`, transform: "translateX(-50%)" }}
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className={pageButton} aria-label="Duplicate text" title={duplicateTitle} disabled={duplicateDisabled} onMouseDown={(event) => event.preventDefault()} onClick={onDuplicate}>
          <Copy className="h-4 w-4" aria-hidden="true" />
        </button>
        <button type="button" className={pageButton} aria-label="Delete text" title="Delete" onMouseDown={(event) => event.preventDefault()} onClick={onDelete}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </>
  );
}

function PageControls({
  canEdit,
  onAddPage,
  onDeletePage,
  onDuplicatePage,
}: {
  canEdit: boolean;
  onAddPage: () => void;
  onDeletePage: () => void;
  onDuplicatePage: () => void;
}) {
  const title = canEdit ? undefined : "Viewers cannot edit pages";
  return (
    <>
      <button type="button" className={pageButton} title={title || "Add page"} aria-label="Add page" disabled={!canEdit} onClick={onAddPage}>
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
      <button type="button" className={pageButton} title={title || "Delete page"} aria-label="Delete page" disabled={!canEdit} onClick={onDeletePage}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>
      <button type="button" className={pageButton} title={title || "Duplicate page"} aria-label="Duplicate page" disabled={!canEdit} onClick={onDuplicatePage}>
        <Copy className="h-4 w-4" aria-hidden="true" />
      </button>
    </>
  );
}
