"use client";

import { useEffect, useRef, useState } from "react";
import { Crop } from "lucide-react";
import { blockSpansPages, listMarker, type LaidImage, type LaidLine, type LaidPage, type ReportLayout } from "@/lib/institutionProjects/layout";
import { cssFontFamily } from "@/lib/institutionProjects/projectFonts";
import type { ImageCrop } from "@/lib/institutionProjects/types";
import { cropFractionsFromRects, mountSelectionSession } from "@/lib/selection/session";
import type { SelectionItem, SelectionSession, SelectionText, SelectionToolbarChrome } from "@/lib/selection/contract";
import { SharedSelectionToolbar } from "./SharedSelectionToolbar";

const PT_TO_MM = 25.4 / 72;

function selectionList(lines: LaidLine[]): SelectionText["list"] | undefined {
  for (const line of lines) {
    const marker = listMarker(line.text, line.sourceText);
    if (marker === "• ") return { kind: "bullet", start: 1, indentMm: 8 };
    if (!marker) continue;
    const number = Number.parseInt(marker, 10);
    if (Number.isFinite(number)) return { kind: "number", start: number - (line.itemIndex || 0), indentMm: 8 };
  }
}

function cssFont(font: string | undefined) {
  return cssFontFamily(font);
}

export function projectSelectionItems(page: LaidPage, layout: ReportLayout, blockText: Record<string, string>): SelectionItem[] {
  const items: SelectionItem[] = [];
  const seen = new Set<string>();
  for (const line of page.lines) {
    if (!line.selectKey?.startsWith("block:") || line.coverField || seen.has(line.blockId)) continue;
    if (blockSpansPages(layout, line.blockId)) continue;
    seen.add(line.blockId);
    const lines = page.lines.filter((item) => item.blockId === line.blockId && item.selectKey === line.selectKey);
    const wrap = Math.max(...lines.map((item) => item.wrapWidthMm || item.frameWidthMm || item.widthMm));
    const left = Math.min(...lines.map((item) => {
      if (item.align === "center") return item.x - (wrap - item.widthMm) / 2;
      if (item.align === "right") return item.x + item.widthMm - wrap;
      return item.x;
    }));
    const top = Math.min(...lines.map((item) => item.y - item.fontSizePt * PT_TO_MM));
    const width = wrap;
    const list = selectionList(lines);
    items.push({
      id: line.blockId,
      kind: "text",
      x: left,
      y: top,
      width: Math.max(8, width),
      height: Math.max(4, lines.reduce((sum, item) => sum + item.fontSizePt * PT_TO_MM * (item.lineSpacing || 1.35), 0)),
      rotation: false,
      text: {
        value: blockText[line.blockId] ?? lines.map((item) => item.text).join("\n"),
        fontSize: line.fontSizePt * PT_TO_MM,
        fontFamily: cssFont(line.fontFamily),
        fontWeight: line.fontWeight || 400,
        fontStyle: line.fontItalic ? "italic" : "normal",
        underline: line.underline,
        align: line.align,
        fill: line.color || "#141414",
        lineHeight: line.lineSpacing || 1.35,
        opacity: line.opacity ?? 1,
        letterSpacingMm: line.align === "justify" ? 0 : line.charSpaceMm || 0,
        ...(list ? { list } : {}),
      },
    });
  }
  for (const image of page.images) {
    if (!image.selectKey || seen.has(image.blockId)) continue;
    seen.add(image.blockId);
    items.push({
      id: image.blockId,
      kind: "image",
      x: image.x,
      y: image.y,
      width: image.widthMm,
      height: image.heightMm,
      image: { src: image.src, alt: image.alt, crop: image.crop, opacity: image.opacity },
    });
  }
  return items;
}

export type ProjectCropActions = {
  apply: () => void;
  cancel: () => void;
};

export function ProjectSelectionSurface({
  page,
  layout,
  blockText,
  onSelectLine,
  onSelectImage,
  onSelectPage,
  onCommitObject,
  onText,
  onDuplicate,
  onDelete,
  onGroupSelect,
  reselectIds,
  onReselectApplied,
  cropActionsRef,
  onCroppingChange,
}: {
  page: LaidPage;
  layout: ReportLayout;
  blockText: Record<string, string>;
  onSelectLine: (line: LaidLine, pageIndex: number) => void;
  onSelectImage: (image: LaidImage, pageIndex: number) => void;
  onSelectPage: (pageIndex: number) => void;
  onCommitObject?: (edit: { kind: "text"; blockId: string; pageIndex: number; xMm: number; yMm: number; widthMm: number } | { kind: "image"; blockId: string; pageIndex: number; xMm: number; yMm: number; widthMm: number; heightMm: number } | { kind: "crop"; blockId: string; pageIndex: number; xMm: number; yMm: number; widthMm: number; heightMm: number; previousTopMm: number; previousHeightMm: number; crop: ImageCrop }) => void;
  onText: (blockId: string, text: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onGroupSelect?: (ids: string[] | null) => void;
  reselectIds?: string[] | null;
  onReselectApplied?: () => void;
  cropActionsRef?: { current: ProjectCropActions | null };
  onCroppingChange?: (active: boolean) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sessionRef = useRef<SelectionSession | null>(null);
  const [chrome, setChrome] = useState<SelectionToolbarChrome | null>(null);
  const [cropping, setCropping] = useState(false);
  const pageRef = useRef(page);
  const layoutRef = useRef(layout);
  pageRef.current = page;
  layoutRef.current = layout;
  const commitRef = useRef(onCommitObject);
  const textRef = useRef(onText);
  const duplicateRef = useRef(onDuplicate);
  const deleteRef = useRef(onDelete);
  const groupRef = useRef(onGroupSelect);
  const reselectAppliedRef = useRef(onReselectApplied);
  const selectLineRef = useRef(onSelectLine);
  const selectImageRef = useRef(onSelectImage);
  const selectPageRef = useRef(onSelectPage);
  commitRef.current = onCommitObject;
  textRef.current = onText;
  duplicateRef.current = onDuplicate;
  deleteRef.current = onDelete;
  groupRef.current = onGroupSelect;
  reselectAppliedRef.current = onReselectApplied;
  selectLineRef.current = onSelectLine;
  selectImageRef.current = onSelectImage;
  selectPageRef.current = onSelectPage;
  const croppingChangeRef = useRef(onCroppingChange);
  const actionsHolderRef = useRef(cropActionsRef);
  croppingChangeRef.current = onCroppingChange;
  actionsHolderRef.current = cropActionsRef;

  useEffect(() => {
    const element = canvasRef.current;
    const host = hostRef.current;
    if (!element || !host) return;
    let disposed = false;
    const session = mountSelectionSession({
      element,
      width: 210,
      height: 297,
      canEdit: true,
      allowTextRotation: false,
      onChrome: (next) => { if (!disposed) setChrome(next); },
      onCropping: (active) => { if (!disposed) setCropping(active); },
      onSelectIds: (ids) => {
        groupRef.current?.(ids && ids.length >= 2 ? ids : null);
      },
      onSelect: (id) => {
        const current = pageRef.current;
        if (!id) {
          selectPageRef.current(current.index);
          return;
        }
        const image = current.images.find((item) => item.blockId === id);
        if (image) {
          selectImageRef.current(image, current.index);
          return;
        }
        const line = current.lines.find((item) => item.blockId === id);
        if (line) selectLineRef.current(line, current.index);
      },
      onMiss: (point) => {
        const current = pageRef.current;
        const line = current.lines.find((item) => {
          if (!item.selectKey?.startsWith("block:") || !blockSpansPages(layoutRef.current, item.blockId)) return false;
          const top = item.y - item.fontSizePt * PT_TO_MM;
          const height = item.fontSizePt * PT_TO_MM * (item.lineSpacing || 1.35);
          return point.x >= item.x && point.x <= item.x + Math.max(item.widthMm, item.frameWidthMm || 0) && point.y >= top && point.y <= top + height;
        });
        if (!line) return false;
        selectLineRef.current(line, current.index);
        return true;
      },
      onTransform: (edit) => {
        const current = pageRef.current;
        const image = current.images.find((item) => item.blockId === edit.id);
        if (image) {
          commitRef.current?.({ kind: "image", blockId: edit.id, pageIndex: current.index, xMm: edit.x, yMm: edit.y, widthMm: edit.width, heightMm: edit.height });
          return;
        }
        commitRef.current?.({ kind: "text", blockId: edit.id, pageIndex: current.index, xMm: edit.x, yMm: edit.y, widthMm: edit.width });
      },
      onCropApply: (edit) => {
        if (!edit.frame) return;
        commitRef.current?.({
          kind: "crop",
          blockId: edit.id,
          crop: edit.crop,
          pageIndex: pageRef.current.index,
          xMm: edit.frame.x,
          yMm: edit.frame.y,
          widthMm: edit.frame.width,
          heightMm: edit.frame.height,
          previousTopMm: edit.frame.previousTop,
          previousHeightMm: edit.frame.previousHeight,
        });
      },
      onText: (edit) => textRef.current(edit.id, edit.text),
      onDuplicate: () => duplicateRef.current(),
      onDelete: () => deleteRef.current(),
    });
    sessionRef.current = session;
    const fit = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (width > 0 && height > 0) session.resize(width, height);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(host);
    return () => {
      disposed = true;
      observer.disconnect();
      session.destroy();
      sessionRef.current = null;
    };
    // The session is mounted once per page. Item and callback changes go through update().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.index]);

  useEffect(() => {
    const session = sessionRef.current;
    if (!session) return;
    session.update(projectSelectionItems(page, layout, blockText));
    if (reselectIds && reselectIds.length >= 2) {
      session.selectIds(reselectIds);
      reselectAppliedRef.current?.();
    }
  }, [blockText, layout, page, reselectIds]);

  useEffect(() => {
    const holder = actionsHolderRef.current;
    if (!holder) return;
    holder.current = {
      apply: () => { sessionRef.current?.applyFractionCrop(); },
      cancel: () => { sessionRef.current?.cancelCrop(); },
    };
    return () => {
      holder.current = null;
    };
  }, []);

  useEffect(() => {
    croppingChangeRef.current?.(cropping);
  }, [cropping]);

  useEffect(() => () => croppingChangeRef.current?.(false), []);

  useEffect(() => {
    if (!cropping) return;
    let handled = false;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || handled) return;
      if (event.key !== "Enter" && event.key !== "Escape") return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        if (target.isContentEditable || target.closest("input, textarea, select, button")) return;
      }
      event.preventDefault();
      handled = true;
      const session = sessionRef.current;
      if (event.key === "Enter") {
        const result = session?.applyFractionCrop();
        if (result && !result.ok) handled = false;
        return;
      }
      session?.cancelCrop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cropping]);

  const cropAction = "inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600";
  return (
    <div ref={hostRef} className="absolute inset-0 z-30">
      <canvas ref={canvasRef} className="h-full w-full" />
      {chrome ? (
        <SharedSelectionToolbar
          left={chrome.left}
          top={chrome.top}
          duplicateLabel={(chrome.ids?.length || 0) >= 2 ? "Duplicate selection" : chrome.kind === "image" ? "Duplicate image" : "Duplicate text"}
          deleteLabel={(chrome.ids?.length || 0) >= 2 ? "Delete selection" : chrome.kind === "image" ? "Delete image" : "Delete text"}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
          after={chrome.kind === "image" && !(chrome.ids && chrome.ids.length >= 2) && !cropping ? (
            <button type="button" className={cropAction} aria-label="Crop image" onMouseDown={(event) => event.preventDefault()} onClick={() => sessionRef.current?.beginCrop()}>
              <Crop size={14} aria-hidden="true" /> Crop
            </button>
          ) : null}
        />
      ) : null}
    </div>
  );
}

export { cropFractionsFromRects };
