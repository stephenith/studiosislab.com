"use client";

import { Copy, Crop, Move, Plus, Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { blockSpansPages, clampBox, clampCrop, coverWaves, pointerToPageMm, type LaidImage, type LaidLine, type LaidPage, type ReportLayout } from "@/lib/institutionProjects/layout";
import type { ImageCrop } from "@/lib/institutionProjects/types";

export type ObjectDraft = { selectKey: string; dx: number; dy: number; widthMm: number; heightMm: number; crop?: ImageCrop };

type GestureMode = "move" | "east" | "west" | "corner" | "crop-west" | "crop-east" | "crop-north" | "crop-south";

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
  const [cropping, setCropping] = useState(false);
  const [chrome, setChrome] = useState<{ screen: { left: number; top: number; width: number; height: number }; view: { left: number; top: number; right: number; bottom: number } } | null>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<(event: PointerEvent, mode: GestureMode, threshold: boolean, explicit?: { selectKey: string; blockId: string; kind: "text" | "image"; origin: { left: number; top: number; width: number; height: number }; image?: LaidImage }) => void>(() => {});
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

  useEffect(() => {
    setCropping(false);
  }, [activeKey]);

  useEffect(() => {
    const area = surfaceRef.current?.querySelector<HTMLTextAreaElement>("textarea[aria-label='Edit selected text']");
    if (!area || !activeKey?.startsWith("block:")) return;
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      gestureRef.current(event, "move", true);
    };
    area.addEventListener("pointerdown", down);
    return () => area.removeEventListener("pointerdown", down);
  }, [activeKey, page.index, draft]);

  gestureRef.current = (event, mode, threshold, explicit) => {
    if (!onCommitObject || !canEdit) return;
    const key = explicit?.selectKey || activeKey;
    if (!key) return;
    const blockId = explicit?.blockId || (key.startsWith("block:") ? key.slice("block:".length) : key.startsWith("image:") ? key.slice("image:".length) : "");
    const kind = explicit?.kind || (key.startsWith("image:") ? "image" : "text");
    if (!blockId || (kind === "text" && !key.startsWith("block:"))) return;
    if (kind === "text" && blockSpansPages(layout, blockId)) return;
    const surface = surfaceRef.current;
    const origin = explicit?.origin || contentBox(page, key);
    if (!surface || !origin) return;
    const image = explicit?.image || page.images.find((item) => item.selectKey === key);
    event.stopPropagation();
    if (!threshold) event.preventDefault();
    const pointerId = event.pointerId;
    const startPointer = pointerToPageMm(event.clientX, event.clientY, surface.getBoundingClientRect());
    const startClient = { x: event.clientX, y: event.clientY };
    let started = !threshold;
    let settled = false;
    const frame = (clientX: number, clientY: number) => {
      const now = pointerToPageMm(clientX, clientY, surface.getBoundingClientRect());
      const dx = now.xMm - startPointer.xMm;
      const dy = now.yMm - startPointer.yMm;
      if (kind === "text") {
        const right = origin.left + origin.width;
        let x = origin.left;
        let y = origin.top;
        let width = origin.width;
        if (mode === "move") {
          x = origin.left + dx;
          y = origin.top + dy;
        } else if (mode === "east") {
          width = Math.min(210 - origin.left, Math.max(20, origin.width + dx));
        } else if (mode === "west") {
          width = Math.min(right, Math.max(20, origin.width - dx));
          x = right - width;
        }
        const box = clampBox({ x, y, width, height: Math.max(4, origin.height) });
        if (mode === "east") box.x = origin.left;
        if (mode === "west") box.x = right - box.width;
        if (mode !== "move") box.y = origin.top;
        return { box, crop: undefined as ImageCrop | undefined };
      }
      if (mode.startsWith("crop")) {
        const base = clampCrop(image?.crop || { x: 0, y: 0, width: 1, height: 1 });
        const rx = dx / Math.max(8, origin.width);
        const ry = dy / Math.max(8, origin.height);
        const next = { ...base };
        if (mode === "crop-east") next.width = base.width + rx;
        if (mode === "crop-south") next.height = base.height + ry;
        if (mode === "crop-west") {
          next.x = base.x + rx;
          next.width = base.width - rx;
        }
        if (mode === "crop-north") {
          next.y = base.y + ry;
          next.height = base.height - ry;
        }
        return { box: { x: origin.left, y: origin.top, width: origin.width, height: origin.height }, crop: clampCrop(next) };
      }
      if (mode === "corner") {
        const ratio = origin.height / Math.max(0.1, origin.width);
        let width = Math.max(8, origin.width + dx);
        let height = width * ratio;
        const fit = Math.min(1, Math.max(8, 210 - origin.left) / width, Math.max(ratio * 8, 297 - origin.top) / height);
        width *= fit;
        height *= fit;
        return { box: { x: origin.left, y: origin.top, width, height }, crop: undefined as ImageCrop | undefined };
      }
      return {
        box: clampBox({ x: origin.left + dx, y: origin.top + dy, width: origin.width, height: origin.height }),
        crop: undefined as ImageCrop | undefined,
      };
    };
    const publish = (clientX: number, clientY: number) => {
      const next = frame(clientX, clientY);
      setDraft({
        selectKey: key,
        dx: next.box.x - origin.left,
        dy: next.box.y - origin.top,
        widthMm: next.box.width,
        heightMm: next.box.height,
        crop: next.crop,
      });
    };
    const finish = (clientX: number, clientY: number) => {
      const moved = Math.hypot(clientX - startClient.x, clientY - startClient.y) >= 4;
      setDraft(null);
      if (!moved) return;
      if (threshold) {
        const swallow = (ev: Event) => {
          ev.stopPropagation();
          ev.preventDefault();
          window.removeEventListener("click", swallow, true);
        };
        window.addEventListener("click", swallow, true);
        window.setTimeout(() => window.removeEventListener("click", swallow, true), 400);
      }
      const next = frame(clientX, clientY);
      if (kind === "text") {
        onCommitObject({ kind: "text", blockId, pageIndex: page.index, xMm: next.box.x, yMm: next.box.y, widthMm: next.box.width });
        return;
      }
      if (next.crop) {
        onCommitObject({ kind: "crop", blockId, crop: next.crop });
        return;
      }
      onCommitObject({ kind: "image", blockId, pageIndex: page.index, xMm: next.box.x, yMm: next.box.y, widthMm: next.box.width, heightMm: next.box.height });
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!started && Math.hypot(ev.clientX - startClient.x, ev.clientY - startClient.y) < 4) return;
      started = true;
      ev.preventDefault();
      publish(ev.clientX, ev.clientY);
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId || settled) return;
      settled = true;
      if (started) finish(ev.clientX, ev.clientY);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const selectedBox = contentBox(page, activeKey);
  const overlayBox = selectedBox
    ? draft && draft.selectKey === activeKey
      ? { left: selectedBox.left + draft.dx, top: selectedBox.top + draft.dy, width: draft.widthMm, height: draft.heightMm }
      : selectedBox
    : null;
  const overlayBoxRef = useRef(overlayBox);
  overlayBoxRef.current = overlayBox;

  useLayoutEffect(() => {
    let frameId = 0;
    let last = "";
    const tick = () => {
      const surface = surfaceRef.current;
      const box = overlayBoxRef.current;
      if (!surface || !box) {
        if (last) {
          last = "";
          setChrome(null);
        }
      } else {
        const screen = screenBox(surface, box);
        const view = scrollViewport(surface);
        const key = [screen.left, screen.top, screen.width, screen.height, view.left, view.top, view.right, view.bottom].map((value) => Math.round(value)).join(",");
        if (key !== last) {
          last = key;
          setChrome({ screen, view });
        }
      }
      frameId = window.requestAnimationFrame(tick);
    };
    tick();
    return () => window.cancelAnimationFrame(frameId);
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
            <ReportImageView
              key={`${image.blockId}-${image.y}`}
              image={image}
              active={image.selectKey === activeKey}
              draft={draft}
              onSelect={() => onSelectImage(image, page.index)}
              onPointerDown={(event) => {
                event.stopPropagation();
                onSelectImage(image, page.index);
                gestureRef.current(event.nativeEvent, "move", true, {
                  selectKey: image.selectKey || `image:${image.blockId}`,
                  blockId: image.blockId,
                  kind: "image",
                  origin: { left: image.x, top: image.y, width: image.widthMm, height: image.heightMm },
                  image,
                });
              }}
            />
          ))}
          {draft?.selectKey === activeKey ? null : activeEditor}
          {page.lines.filter((line) => !line.positioned).map((line, index) => {
            const editingCover = Boolean(line.selectKey && line.selectKey === activeKey && line.coverField);
            const firstCoverLine = editingCover && page.lines.find((item) => item.selectKey === line.selectKey) === line;
            if (line.selectKey?.startsWith("block:") && line.selectKey === activeKey && hideBodyText && draft?.selectKey !== activeKey) return null;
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
            if (item.kind === "line" && hideBodyText && item.line.selectKey === activeKey && draft?.selectKey !== activeKey) return null;
            const shift = draft && item.kind === "line" && item.line.selectKey === draft.selectKey ? draft : null;
            return item.kind === "image" ? (
            <ReportImageView
              key={`overlay-image-${item.image.blockId}-${index}`}
              image={item.image}
              active={item.image.selectKey === activeKey}
              draft={draft}
              onSelect={() => onSelectImage(item.image, page.index)}
              onPointerDown={(event) => {
                event.stopPropagation();
                onSelectImage(item.image, page.index);
                gestureRef.current(event.nativeEvent, "move", true, {
                  selectKey: item.image.selectKey || `image:${item.image.blockId}`,
                  blockId: item.image.blockId,
                  kind: "image",
                  origin: { left: item.image.x, top: item.image.y, width: item.image.widthMm, height: item.image.heightMm },
                  image: item.image,
                });
              }}
            />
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
          {canEdit && activeKey && chrome ? (
            <ObjectOverlay
              screen={chrome.screen}
              view={chrome.view}
              kind={activeKey.startsWith("image:") ? "image" : "text"}
              movable={activeKey.startsWith("image:") || (activeKey.startsWith("block:") && !blockSpansPages(layout, activeKey.slice("block:".length)))}
              holdReason={activeKey.startsWith("block:") && blockSpansPages(layout, activeKey.slice("block:".length)) ? "This text continues on another page, so it cannot be moved." : activeKey.startsWith("field:") || activeKey.startsWith("extra:") || activeKey.startsWith("logo:") ? "Cover text stays in the cover layout." : ""}
              cropping={cropping && activeKey.startsWith("image:")}
              duplicateTitle={activeKey.startsWith("logo:") ? "A cover has one logo" : "Duplicate"}
              duplicateDisabled={activeKey.startsWith("logo:")}
              onDuplicate={onDuplicateSelection}
              onDelete={onDeleteSelection}
              onToggleCrop={() => setCropping((current) => !current)}
              onGesture={(event, mode) => gestureRef.current(event, mode, false)}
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

function screenBox(surface: HTMLElement, box: { left: number; top: number; width: number; height: number }) {
  const page = surface.getBoundingClientRect();
  return {
    left: page.left + (box.left / 210) * page.width,
    top: page.top + (box.top / 297) * page.height,
    width: (box.width / 210) * page.width,
    height: (box.height / 297) * page.height,
  };
}

function scrollViewport(node: HTMLElement | null) {
  let current = node?.parentElement || null;
  while (current) {
    const style = getComputedStyle(current);
    if (style.overflowY === "auto" || style.overflowY === "scroll") return current.getBoundingClientRect();
    current = current.parentElement;
  }
  return { left: 8, top: 8, right: window.innerWidth - 8, bottom: window.innerHeight - 8 };
}

function ObjectOverlay({
  screen,
  view,
  kind,
  movable,
  holdReason,
  cropping,
  duplicateTitle,
  duplicateDisabled,
  onDuplicate,
  onDelete,
  onToggleCrop,
  onGesture,
}: {
  screen: { left: number; top: number; width: number; height: number };
  view: { left: number; top: number; right: number; bottom: number };
  kind: "text" | "image";
  movable: boolean;
  holdReason: string;
  cropping: boolean;
  duplicateTitle: string;
  duplicateDisabled: boolean;
  onDuplicate: () => void;
  onDelete: () => void;
  onToggleCrop: () => void;
  onGesture: (event: PointerEvent, mode: GestureMode) => void;
}) {
  if (typeof document === "undefined") return null;
  const toolbarWidth = kind === "image" ? 132 : 84;
  const toolbarHeight = 40;
  const clearance = 22;
  let toolbarLeft = screen.left + screen.width / 2 - toolbarWidth / 2;
  let toolbarTop = screen.top - clearance - toolbarHeight - 8;
  if (toolbarTop < view.top + 8) toolbarTop = screen.top + screen.height + clearance + 8;
  toolbarLeft = Math.min(Math.max(toolbarLeft, view.left + 8), Math.max(view.left + 8, view.right - toolbarWidth - 8));
  toolbarTop = Math.min(Math.max(toolbarTop, view.top + 8), Math.max(view.top + 8, view.bottom - toolbarHeight - 8));
  const noteTop = Math.min(Math.max(toolbarTop + toolbarHeight + 6, view.top + 8), Math.max(view.top + 8, view.bottom - 36));
  const hit = "fixed z-50 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600";
  const dot = "h-2 w-2 rounded-sm border border-[#1D4ED8] bg-white shadow";
  const place = (mode: GestureMode) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    event.preventDefault();
    onGesture(event.nativeEvent, mode);
  };
  const action = "inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600 disabled:opacity-40";
  return createPortal(
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed z-40 rounded-sm"
        style={{ left: screen.left, top: screen.top, width: Math.max(8, screen.width), height: Math.max(8, screen.height), boxShadow: "0 0 0 1px #fff, 0 0 0 3px #1D4ED8" }}
      />
      {movable && !cropping ? (
        <>
          <button type="button" aria-label="Move" title="Move" className={`${hit} cursor-move`} style={{ left: screen.left + screen.width / 2, top: screen.top }} onPointerDown={place("move")}>
            <span className="flex h-4 w-4 items-center justify-center rounded-sm border border-[#1D4ED8] bg-white shadow">
              <Move size={10} aria-hidden="true" />
            </span>
          </button>
          {kind === "text" ? (
            <>
              <button type="button" aria-label="Resize width from the left" className={`${hit} cursor-ew-resize`} style={{ left: screen.left, top: screen.top + screen.height / 2 }} onPointerDown={place("west")}>
                <span className={dot} />
              </button>
              <button type="button" aria-label="Resize width from the right" className={`${hit} cursor-ew-resize`} style={{ left: screen.left + screen.width, top: screen.top + screen.height / 2 }} onPointerDown={place("east")}>
                <span className={dot} />
              </button>
            </>
          ) : (
            <button type="button" aria-label="Resize image" className={`${hit} cursor-nwse-resize`} style={{ left: screen.left + screen.width, top: screen.top + screen.height }} onPointerDown={place("corner")}>
              <span className={dot} />
            </button>
          )}
        </>
      ) : null}
      {kind === "image" && cropping ? (
        <>
          <button type="button" aria-label="Crop from the left" className={`${hit} cursor-ew-resize`} style={{ left: screen.left, top: screen.top + screen.height / 2 }} onPointerDown={place("crop-west")}><span className={dot} /></button>
          <button type="button" aria-label="Crop from the right" className={`${hit} cursor-ew-resize`} style={{ left: screen.left + screen.width, top: screen.top + screen.height / 2 }} onPointerDown={place("crop-east")}><span className={dot} /></button>
          <button type="button" aria-label="Crop from the top" className={`${hit} cursor-ns-resize`} style={{ left: screen.left + screen.width / 2, top: screen.top }} onPointerDown={place("crop-north")}><span className={dot} /></button>
          <button type="button" aria-label="Crop from the bottom" className={`${hit} cursor-ns-resize`} style={{ left: screen.left + screen.width / 2, top: screen.top + screen.height }} onPointerDown={place("crop-south")}><span className={dot} /></button>
        </>
      ) : null}
      <div className="fixed z-50 flex items-center gap-0.5 rounded-lg bg-white p-1 shadow-lg" style={{ left: toolbarLeft, top: toolbarTop }} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
        <button type="button" className={action} aria-label={kind === "image" ? "Duplicate image" : "Duplicate text"} title={duplicateTitle} disabled={duplicateDisabled} onMouseDown={(event) => event.preventDefault()} onClick={onDuplicate}>
          <Copy size={16} aria-hidden="true" />
        </button>
        <button type="button" className={action} aria-label={kind === "image" ? "Delete image" : "Delete text"} title="Delete" onMouseDown={(event) => event.preventDefault()} onClick={onDelete}>
          <Trash2 size={16} aria-hidden="true" />
        </button>
        {kind === "image" ? (
          <button type="button" className={`${action} ${cropping ? "bg-[#1D4ED8] text-white hover:bg-[#1D4ED8]" : ""}`} aria-label="Crop image" aria-pressed={cropping} title="Crop" onMouseDown={(event) => event.preventDefault()} onClick={onToggleCrop}>
            <Crop size={16} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {holdReason ? <p className="fixed z-50 max-w-56 rounded-md bg-white px-2 py-1 text-xs text-zinc-700 shadow" style={{ left: toolbarLeft, top: noteTop }}>{holdReason}</p> : null}
    </>,
    document.body,
  );
}

function ReportImageView({ image, active, draft, onSelect, onPointerDown }: { image: LaidImage; active: boolean; draft: ObjectDraft | null; onSelect: () => void; onPointerDown?: (event: ReactPointerEvent<HTMLButtonElement>) => void }) {
  const moved = draft && image.selectKey && draft.selectKey === image.selectKey ? draft : null;
  const source = moved?.crop || image.crop;
  const crop = source && (source.x > 0 || source.y > 0 || source.width < 1 || source.height < 1) ? clampCrop(source) : null;
  const left = image.x + (moved?.dx || 0);
  const top = image.y + (moved?.dy || 0);
  const width = moved?.widthMm || image.widthMm;
  const height = moved?.heightMm || image.heightMm;
  return (
    <button
      type="button"
      aria-pressed={active}
      className="absolute border border-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600"
      style={{ left: `${left}mm`, top: `${top}mm`, width: `${width}mm`, height: `${height}mm`, opacity: image.opacity ?? 1 }}
      onPointerDown={onPointerDown}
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
