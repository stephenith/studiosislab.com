"use client";

import { Copy, Move, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { blockSpansPages, clampBox, clampCrop, coverWaves, pointerToPageMm, type LaidImage, type LaidLine, type LaidPage, type ReportLayout } from "@/lib/institutionProjects/layout";
import type { ImageCrop } from "@/lib/institutionProjects/types";

export type ObjectDraft = { selectKey: string; dx: number; dy: number; widthMm: number; heightMm: number };

export type ObjectEdit =
  | { kind: "text"; blockId: string; pageIndex: number; xMm: number; yMm: number; widthMm: number }
  | { kind: "image"; blockId: string; pageIndex: number; xMm: number; yMm: number; widthMm: number; heightMm: number }
  | { kind: "crop"; blockId: string; crop: ImageCrop };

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
      w: Math.max(line.widthMm, line.frameWidthMm || 0, 16),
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

function contentBox(page: LaidPage, activeKey: string | null) {
  if (!activeKey) return null;
  const boxes = [
    ...page.lines.filter((line) => line.selectKey === activeKey).map((line) => ({
      x: line.x,
      y: line.y - line.fontSizePt * PT_TO_MM,
      w: Math.max(line.widthMm, line.frameWidthMm || 0),
      h: line.fontSizePt * PT_TO_MM * (line.lineSpacing || 1.35),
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
  return { left, top, width: Math.max(8, right - left), height: Math.max(4, bottom - top) };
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
  onCommitObject,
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
  onCommitObject?: (edit: ObjectEdit) => void;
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
            onCommitObject={onCommitObject}
            layout={layout}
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
  onCommitObject,
  layout,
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
  onCommitObject?: (edit: ObjectEdit) => void;
  layout: ReportLayout;
}) {
  const [scale, setScale] = useState(1);
  const [draft, setDraft] = useState<ObjectDraft | null>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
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
          ref={surfaceRef}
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
          {page.images.filter((image) => !image.positioned).map((image) => (
            <ReportImageView key={`${image.blockId}-${image.y}`} image={image} active={image.selectKey === activeKey} draft={draft} onSelect={() => onSelectImage(image, page.index)} />
          ))}
          {activeEditor}
          {page.lines.filter((line) => !line.positioned).map((line, index) => {
            const editingCover = Boolean(line.selectKey && line.selectKey === activeKey && line.coverField);
            const firstCoverLine = editingCover && page.lines.find((item) => item.selectKey === line.selectKey) === line;
            if (line.selectKey?.startsWith("block:") && line.selectKey === activeKey && hideBodyText) return null;
            if (editingCover && !firstCoverLine) return null;
            const shift = draft && line.selectKey === draft.selectKey ? draft : null;
            const left = line.x + (shift?.dx || 0);
            const top = line.y - line.fontSizePt * PT_TO_MM + (shift?.dy || 0);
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
                style={{ left: `${left}mm`, top: `${top}mm`, ...textStyle }}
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
          {page.overlays.map((item, index) => {
            if (item.kind === "line" && hideBodyText && item.line.selectKey === activeKey) return null;
            const shift = draft && item.kind === "line" && item.line.selectKey === draft.selectKey ? draft : null;
            return item.kind === "image" ? (
            <ReportImageView key={`overlay-image-${item.image.blockId}-${index}`} image={item.image} active={item.image.selectKey === activeKey} draft={draft} onSelect={() => onSelectImage(item.image, page.index)} />
          ) : (
            <button
              key={`overlay-line-${item.line.blockId}-${index}`}
              type="button"
              className="absolute whitespace-pre border-0 bg-transparent p-0 text-left cursor-text"
              style={{
                left: `${item.line.x + (shift?.dx || 0)}mm`,
                top: `${item.line.y - item.line.fontSizePt * PT_TO_MM + (shift?.dy || 0)}mm`,
                fontSize: `${item.line.fontSizePt}pt`,
                fontFamily: cssFont(item.line.fontFamily),
                fontWeight: fontWeight(item.line.fontStyle),
                fontStyle: fontStyle(item.line.fontStyle),
                textDecoration: item.line.underline ? "underline" : "none",
                letterSpacing: item.line.charSpaceMm ? `${item.line.charSpaceMm}mm` : undefined,
                color: item.line.color || "#141414",
                opacity: item.line.opacity ?? 1,
              }}
              onClick={(event) => {
                event.stopPropagation();
                onSelectLine(item.line, page.index);
              }}
            >
              {item.line.text || " "}
            </button>
          );
          })}
          {canEdit && activeKey && selectionBounds(page, activeKey) ? (
            <SelectionChrome
              bounds={(() => {
                const base = selectionBounds(page, activeKey)!;
                if (!draft || draft.selectKey !== activeKey) return base;
                return { left: base.left + draft.dx, top: base.top + draft.dy, width: draft.widthMm, height: draft.heightMm };
              })()}
              showBox={activeKey.startsWith("block:") || activeKey.startsWith("field:") || activeKey.startsWith("extra:")}
              duplicateTitle={activeKey.startsWith("logo:") ? "A cover has one logo" : "Duplicate"}
              duplicateDisabled={activeKey.startsWith("logo:")}
              onDuplicate={onDuplicateSelection}
              onDelete={onDeleteSelection}
              surfaceRef={surfaceRef}
              origin={contentBox(page, activeKey) || selectionBounds(page, activeKey)!}
              pageIndex={page.index}
              selectKey={activeKey}
              movable={activeKey.startsWith("image:") || (activeKey.startsWith("block:") && !blockSpansPages(layout, activeKey.slice("block:".length)))}
              holdReason={activeKey.startsWith("block:") && blockSpansPages(layout, activeKey.slice("block:".length)) ? "This text continues on another page. Shorten it before moving it." : activeKey.startsWith("field:") || activeKey.startsWith("extra:") || activeKey.startsWith("logo:") ? "Cover text stays in the cover layout." : ""}
              image={page.images.find((item) => item.selectKey === activeKey)}
              onCommitObject={onCommitObject}
              onDraft={setDraft}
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
  surfaceRef,
  origin,
  pageIndex,
  selectKey,
  movable,
  holdReason,
  image,
  onCommitObject,
  onDraft,
}: {
  bounds: { left: number; top: number; width: number; height: number };
  showBox: boolean;
  duplicateTitle: string;
  duplicateDisabled: boolean;
  onDuplicate: () => void;
  onDelete: () => void;
  surfaceRef: { current: HTMLDivElement | null };
  origin: { left: number; top: number; width: number; height: number };
  pageIndex: number;
  selectKey: string;
  movable: boolean;
  holdReason: string;
  image?: LaidImage;
  onCommitObject?: (edit: ObjectEdit) => void;
  onDraft?: (draft: ObjectDraft | null) => void;
}) {
  const box = bounds;
  const below = box.top < 14;
  const toolbarTop = below ? box.top + box.height + 2 : Math.max(1, box.top - 12);
  const center = Math.min(188, Math.max(22, box.left + box.width / 2));
  const blockId = selectKey.startsWith("block:") ? selectKey.slice("block:".length) : selectKey.startsWith("image:") ? selectKey.slice("image:".length) : "";
  const gesture = (mode: "move" | "east" | "west" | "corner" | "crop") => (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!onCommitObject || !movable || !blockId) return;
    event.preventDefault();
    event.stopPropagation();
    const surface = surfaceRef.current;
    if (!surface) return;
    const pointerStart = pointerToPageMm(event.clientX, event.clientY, surface.getBoundingClientRect());
    const start = { left: origin.left, top: origin.top, width: origin.width, height: origin.height, widthMm: image?.widthMm || origin.width, heightMm: image?.heightMm || origin.height };
    const crop = clampCrop(image?.crop || { x: 0, y: 0, width: 1, height: 1 });
    const pointerId = event.pointerId;
    let settled = false;
    event.currentTarget.setPointerCapture(pointerId);
    const frame = (clientX: number, clientY: number) => {
      const now = pointerToPageMm(clientX, clientY, surface.getBoundingClientRect());
      const dx = now.xMm - pointerStart.xMm;
      const dy = now.yMm - pointerStart.yMm;
      if (selectKey.startsWith("block:")) {
        const width = Math.max(20, mode === "east" ? start.width + dx : mode === "west" ? start.width - dx : start.width);
        const x = mode === "west" ? start.left + dx : mode === "move" ? start.left + dx : start.left;
        const y = mode === "move" ? start.top + dy : start.top;
        return clampBox({ x, y, width, height: Math.max(4, start.height) });
      }
      if (mode === "crop") return null;
      const ratio = start.heightMm / Math.max(1, start.widthMm);
      const width = mode === "corner" ? Math.max(8, start.width + dx) : start.width;
      const height = mode === "corner" ? width * ratio : start.height;
      return clampBox({
        x: mode === "move" ? start.left + dx : start.left,
        y: mode === "move" ? start.top + dy : start.top,
        width,
        height,
      });
    };
    const finish = (clientX: number, clientY: number) => {
      const now = pointerToPageMm(clientX, clientY, surface.getBoundingClientRect());
      const dx = now.xMm - pointerStart.xMm;
      const dy = now.yMm - pointerStart.yMm;
      onDraft?.(null);
      if (Math.hypot(dx, dy) < 0.4) return;
      if (selectKey.startsWith("block:")) {
        const next = frame(clientX, clientY);
        if (!next) return;
        onCommitObject({ kind: "text", blockId, pageIndex, xMm: next.x, yMm: next.y, widthMm: next.width });
        return;
      }
      if (mode === "crop") {
        onCommitObject({ kind: "crop", blockId, crop: clampCrop({ ...crop, width: crop.width + dx / Math.max(8, start.width), height: crop.height + dy / Math.max(8, start.height) }) });
        return;
      }
      const next = frame(clientX, clientY);
      if (!next) return;
      onCommitObject({ kind: "image", blockId, pageIndex, xMm: next.x, yMm: next.y, widthMm: next.width, heightMm: next.height });
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const next = frame(ev.clientX, ev.clientY);
      if (!next) return;
      onDraft?.({ selectKey, dx: next.x - start.left, dy: next.y - start.top, widthMm: next.width, heightMm: next.height });
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId || settled) return;
      settled = true;
      finish(ev.clientX, ev.clientY);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const handle = "absolute z-30 touch-none rounded-sm border border-[#3B82F6] bg-white";
  return (
    <>
      {showBox ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-20 rounded-sm ring-2 ring-[#3B82F6]"
          style={{ left: `${box.left}mm`, top: `${box.top}mm`, width: `${Math.min(box.width, 200)}mm`, height: `${box.height}mm` }}
        />
      ) : null}
      {holdReason ? (
        <p className="absolute z-30 max-w-[78mm] rounded-md bg-white px-2 py-1 text-[11px] leading-4 text-zinc-700 shadow" style={{ left: `${box.left}mm`, top: `${box.top + box.height + 14}mm` }}>
          {holdReason}
        </p>
      ) : null}
      {movable ? (
        <>
          <button type="button" draggable aria-label="Move" title="Move" className={`${handle} flex h-[10mm] w-[10mm] cursor-move items-center justify-center`} style={{ left: `${box.left + Math.max(0, box.width / 2 - 5)}mm`, top: `${box.top > 12 ? box.top - 6 : box.top}mm` }} onPointerDown={gesture("move")}>
            <Move size={12} aria-hidden="true" />
          </button>
          {selectKey.startsWith("block:") ? (
            <>
              <button type="button" draggable aria-label="Resize width from the left" className={`${handle} h-[10mm] w-[10mm] cursor-ew-resize`} style={{ left: `${box.left}mm`, top: `${box.top + Math.max(0, box.height / 2 - 5)}mm` }} onPointerDown={gesture("west")} />
              <button type="button" draggable aria-label="Resize width from the right" className={`${handle} h-[10mm] w-[10mm] cursor-ew-resize`} style={{ left: `${box.left + Math.max(0, box.width - 10)}mm`, top: `${box.top + Math.max(0, box.height / 2 - 5)}mm` }} onPointerDown={gesture("east")} />
            </>
          ) : null}
          {selectKey.startsWith("image:") ? (
            <>
              <button type="button" draggable aria-label="Resize image" className={`${handle} h-[10mm] w-[10mm] cursor-nwse-resize`} style={{ left: `${box.left + Math.max(0, box.width - 10)}mm`, top: `${box.top + Math.max(0, box.height - 10)}mm` }} onPointerDown={gesture("corner")} />
              <button type="button" draggable aria-label="Crop image" title="Crop" className={`${handle} h-[10mm] w-[10mm] cursor-crosshair`} style={{ left: `${box.left}mm`, top: `${box.top + Math.max(0, box.height - 10)}mm` }} onPointerDown={gesture("crop")} />
            </>
          ) : null}
        </>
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

function ReportImageView({ image, active, draft, onSelect }: { image: LaidImage; active: boolean; draft: ObjectDraft | null; onSelect: () => void }) {
  const moved = draft && image.selectKey && draft.selectKey === image.selectKey ? draft : null;
  const crop = image.crop && (image.crop.x > 0 || image.crop.y > 0 || image.crop.width < 1 || image.crop.height < 1) ? clampCrop(image.crop) : null;
  const left = image.x + (moved?.dx || 0);
  const top = image.y + (moved?.dy || 0);
  const width = moved?.widthMm || image.widthMm;
  const height = moved?.heightMm || image.heightMm;
  return (
    <button
      type="button"
      className={`absolute border border-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600 ${active ? "ring-2 ring-[#338D11]" : ""}`}
      style={{ left: `${left}mm`, top: `${top}mm`, width: `${width}mm`, height: `${height}mm`, opacity: image.opacity ?? 1 }}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
    >
      {image.src ? (
        <span className="block h-full w-full overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image.src}
            alt={image.alt}
            className="max-w-none object-fill"
            style={crop ? { width: `${100 / crop.width}%`, height: `${100 / crop.height}%`, marginLeft: `${(-crop.x / crop.width) * 100}%`, marginTop: `${(-crop.y / crop.height) * 100}%` } : { width: "100%", height: "100%" }}
          />
        </span>
      ) : (
        <span className="flex h-full items-center justify-center text-xs text-zinc-400">Image</span>
      )}
    </button>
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
