"use client";

import { Copy, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import type { CropCommit } from "@/lib/institutionProjects/cropCommit";
import { blockSpansPages, clampCrop, coverWaves, type LaidImage, type LaidLine, type LaidPage, type ReportLayout } from "@/lib/institutionProjects/layout";
import { BORDER_DASH_MM, GUIDE_COLOR, GUIDE_STROKE_MM, borderFrames, guideLines } from "@/lib/institutionProjects/pageChrome";
import { cssFontFamily } from "@/lib/institutionProjects/projectFonts";
import { ProjectSelectionSurface, type ProjectCropActions } from "@/components/selection/ProjectSelectionSurface";
import { SelectionToolbarActions } from "@/components/selection/SharedSelectionToolbar";

export type ObjectEdit =
  | { kind: "text"; blockId: string; pageIndex: number; xMm: number; yMm: number; widthMm: number }
  | { kind: "image"; blockId: string; pageIndex: number; xMm: number; yMm: number; widthMm: number; heightMm: number }
  | ({ kind: "crop"; blockId: string } & CropCommit);

const PT_TO_MM = 25.4 / 72;

function cssFont(font: string | undefined) {
  return cssFontFamily(font);
}

function PageDecorations({ page, layout, layer }: { page: LaidPage; layout: ReportLayout; layer: "guides" | "border" }) {
  const viewBox = `0 0 ${layout.pageWidthMm} ${layout.pageHeightMm}`;
  if (layer === "guides") {
    if (!page.chrome.guides) return null;
    const lines = guideLines(layout.pageWidthMm, layout.pageHeightMm, layout.marginsMm);
    if (!lines.length) return null;
    return (
      <svg viewBox={viewBox} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        {lines.map((line) => (
          <line key={line.y} x1={line.x1} x2={line.x2} y1={line.y} y2={line.y} stroke={GUIDE_COLOR} strokeWidth={GUIDE_STROKE_MM} strokeOpacity={page.chrome.guideOpacity} />
        ))}
      </svg>
    );
  }
  const frames = borderFrames(layout.pageWidthMm, layout.pageHeightMm, page.chrome);
  if (!frames.length) return null;
  return (
    <svg viewBox={viewBox} className="pointer-events-none absolute inset-0 z-10 h-full w-full" aria-hidden="true">
      {frames.map((frame, index) => (
        <rect
          key={`${frame.x}-${index}`}
          x={frame.x}
          y={frame.y}
          width={frame.width}
          height={frame.height}
          fill="none"
          stroke={page.chrome.borderColor}
          strokeWidth={page.chrome.borderThicknessMm}
          strokeOpacity={page.chrome.borderOpacity}
          strokeDasharray={frame.dotted ? BORDER_DASH_MM.join(" ") : undefined}
        />
      ))}
    </svg>
  );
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

function cssWeight(line: LaidLine) {
  return line.fontWeight || 400;
}

function cssStyle(line: LaidLine) {
  return line.fontItalic ? "italic" : "normal";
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

function sessionOwns(layout: ReportLayout, selectKey: string | undefined) {
  if (!selectKey?.startsWith("block:")) return selectKey?.startsWith("image:") === true;
  return !blockSpansPages(layout, selectKey.slice("block:".length));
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
  onGroupSelect,
  reselectIds,
  onReselectApplied,
  onCoverValue,
  renderEditor,
  dropPage,
  onDragOverPage,
  onDragLeavePage,
  onDropPage,
  onCommitObject,
  blockText,
  onSessionText,
  cropActionsRef,
  onCroppingChange,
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
  onGroupSelect?: (ids: string[] | null) => void;
  reselectIds?: string[] | null;
  onReselectApplied?: () => void;
  onCoverValue: (selectKey: string, value: string) => void;
  renderEditor?: (pageIndex: number) => ReactNode;
  dropPage?: number | null;
  onDragOverPage?: (pageIndex: number, event: DragEvent<HTMLElement>) => void;
  onDragLeavePage?: (pageIndex: number, event: DragEvent<HTMLElement>) => void;
  onDropPage?: (pageIndex: number, event: DragEvent<HTMLElement>) => void;
  onCommitObject?: (edit: ObjectEdit) => void;
  blockText: Record<string, string>;
  onSessionText: (blockId: string, text: string) => void;
  cropActionsRef?: { current: ProjectCropActions | null };
  onCroppingChange?: (active: boolean) => void;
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
            onGroupSelect={onGroupSelect}
            reselectIds={page.index === selectedPage ? reselectIds : null}
            onReselectApplied={onReselectApplied}
            onCoverValue={onCoverValue}
            activeEditor={editor}
            dropTarget={dropPage === page.index}
            onDragOverPage={onDragOverPage}
            onDragLeavePage={onDragLeavePage}
            onDropPage={onDropPage}
            onCommitObject={onCommitObject}
            layout={layout}
            blockText={blockText}
            onSessionText={onSessionText}
            cropActionsRef={cropActionsRef}
            onCroppingChange={onCroppingChange}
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
  onGroupSelect,
  reselectIds,
  onReselectApplied,
  onCoverValue,
  activeEditor,
  dropTarget,
  onDragOverPage,
  onDragLeavePage,
  onDropPage,
  onCommitObject,
  layout,
  blockText,
  onSessionText,
  cropActionsRef,
  onCroppingChange,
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
  onGroupSelect?: (ids: string[] | null) => void;
  reselectIds?: string[] | null;
  onReselectApplied?: () => void;
  onCoverValue: (selectKey: string, value: string) => void;
  activeEditor?: ReactNode;
  dropTarget?: boolean;
  onDragOverPage?: (pageIndex: number, event: DragEvent<HTMLElement>) => void;
  onDragLeavePage?: (pageIndex: number, event: DragEvent<HTMLElement>) => void;
  onDropPage?: (pageIndex: number, event: DragEvent<HTMLElement>) => void;
  onCommitObject?: (edit: ObjectEdit) => void;
  layout: ReportLayout;
  blockText: Record<string, string>;
  onSessionText: (blockId: string, text: string) => void;
  cropActionsRef?: { current: ProjectCropActions | null };
  onCroppingChange?: (active: boolean) => void;
}) {
  const [scale, setScale] = useState(1);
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
  const sessionOn = selected && canEdit && page.kind === "body";
  const owned = (selectKey: string | undefined) => sessionOn && sessionOwns(layout, selectKey);
  const lockedReason = !canEdit || !activeKey || owned(activeKey)
    ? ""
    : activeKey.startsWith("block:") && blockSpansPages(layout, activeKey.slice("block:".length))
      ? "This text continues on another page, so it cannot be moved."
      : activeKey.startsWith("field:") || activeKey.startsWith("extra:") || activeKey.startsWith("logo:")
        ? "Cover text stays in the cover layout."
        : "";
  const lockedBox = lockedReason ? contentBox(page, activeKey) : null;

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
          <PageDecorations page={page} layout={layout} layer="guides" />
          {dropTarget ? <div className="pointer-events-none absolute inset-3 z-40 rounded-sm border-2 border-dashed border-[#3B82F6]" /> : null}
          {page.kind === "cover" ? <CoverWaves /> : null}
          {page.rules.map((rule) => (
            <span
              key={`${rule.y}-${rule.x}`}
              className="pointer-events-none absolute bg-[#338D11]"
              style={{ left: `${rule.x}mm`, top: `${rule.y}mm`, width: `${rule.widthMm}mm`, height: "0.35mm" }}
            />
          ))}
          {page.images.filter((image) => !image.positioned && !owned(image.selectKey)).map((image) => (
            <ReportImageView
              key={`${image.blockId}-${image.y}`}
              image={image}
              active={image.selectKey === activeKey}
              onSelect={() => onSelectImage(image, page.index)}
            />
          ))}
          {sessionOn || owned(activeKey || undefined) ? null : activeEditor}
          {page.lines.filter((line) => !line.positioned).map((line, index) => {
            const editingCover = Boolean(line.selectKey && line.selectKey === activeKey && line.coverField);
            const firstCoverLine = editingCover && page.lines.find((item) => item.selectKey === line.selectKey) === line;
            if (owned(line.selectKey)) return null;
            if (line.selectKey?.startsWith("block:") && line.selectKey === activeKey && hideBodyText) return null;
            if (editingCover && !firstCoverLine) return null;
            const left = line.x;
            const top = line.y - line.fontSizePt * PT_TO_MM;
            const clickable = line.blockId !== "page-number";
            const textStyle = {
              fontSize: `${line.fontSizePt}pt`,
              fontFamily: cssFont(line.fontFamily),
              fontWeight: cssWeight(line),
              fontStyle: cssStyle(line),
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
            if (item.kind === "line" && (owned(item.line.selectKey) || (hideBodyText && item.line.selectKey === activeKey))) return null;
            if (item.kind === "image" && owned(item.image.selectKey)) return null;
            return item.kind === "image" ? (
            <ReportImageView
              key={`overlay-image-${item.image.blockId}-${index}`}
              image={item.image}
              active={item.image.selectKey === activeKey}
              onSelect={() => onSelectImage(item.image, page.index)}
            />
          ) : (
            <button
              key={`overlay-line-${item.line.blockId}-${index}`}
              type="button"
              className="absolute whitespace-pre border-0 bg-transparent p-0 text-left cursor-text"
              style={{
                left: `${item.line.x}mm`,
                top: `${item.line.y - item.line.fontSizePt * PT_TO_MM}mm`,
                fontSize: `${item.line.fontSizePt}pt`,
                fontFamily: cssFont(item.line.fontFamily),
                fontWeight: cssWeight(item.line),
                fontStyle: cssStyle(item.line),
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
          {!sessionOn && lockedBox ? (
            <div className="absolute z-20" style={{ left: `${lockedBox.left}mm`, top: `${Math.max(0, lockedBox.top - 14)}mm` }} onClick={(event) => event.stopPropagation()}>
              <div className="flex items-center gap-0.5 rounded-lg bg-white p-1 shadow-lg">
                <SelectionToolbarActions
                  onDuplicate={onDuplicateSelection}
                  onDelete={onDeleteSelection}
                  duplicateDisabled={activeKey?.startsWith("logo:") === true}
                  duplicateLabel={activeKey?.startsWith("logo:") ? "A cover has one logo" : "Duplicate"}
                />
              </div>
              <p className="mt-1 max-w-56 rounded-md bg-white px-2 py-1 text-xs text-zinc-700 shadow">{lockedReason}</p>
            </div>
          ) : null}
          <PageDecorations page={page} layout={layout} layer="border" />
        </div>
        {sessionOn ? (
          <ProjectSelectionSurface
            page={page}
            layout={layout}
            blockText={blockText}
            onSelectLine={onSelectLine}
            onSelectImage={onSelectImage}
            onSelectPage={onSelectPage}
            onCommitObject={onCommitObject}
            onText={onSessionText}
            onDuplicate={onDuplicateSelection}
            onDelete={onDeleteSelection}
            onGroupSelect={onGroupSelect}
            reselectIds={reselectIds}
            onReselectApplied={onReselectApplied}
            cropActionsRef={cropActionsRef}
            onCroppingChange={onCroppingChange}
          />
        ) : null}
        {sessionOn && (lockedBox || activeEditor) ? (
          <div
            className="pointer-events-none absolute left-0 top-0 z-40"
            style={{ width: "210mm", height: "297mm", transform: `scale(${scale})`, transformOrigin: "top left" }}
          >
            {owned(activeKey || undefined) ? null : activeEditor}
            {lockedBox ? (
              <div className="pointer-events-auto absolute z-20" style={{ left: `${lockedBox.left}mm`, top: `${Math.max(0, lockedBox.top - 14)}mm` }} onClick={(event) => event.stopPropagation()}>
                <div className="flex items-center gap-0.5 rounded-lg bg-white p-1 shadow-lg">
                  <SelectionToolbarActions
                    onDuplicate={onDuplicateSelection}
                    onDelete={onDeleteSelection}
                    duplicateDisabled={activeKey?.startsWith("logo:") === true}
                    duplicateLabel={activeKey?.startsWith("logo:") ? "A cover has one logo" : "Duplicate"}
                  />
                </div>
                <p className="mt-1 max-w-56 rounded-md bg-white px-2 py-1 text-xs text-zinc-700 shadow">{lockedReason}</p>
              </div>
            ) : null}
          </div>
        ) : null}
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

function ReportImageView({ image, active, onSelect }: { image: LaidImage; active: boolean; onSelect: () => void }) {
  const source = image.crop;
  const crop = source && (source.x > 0 || source.y > 0 || source.width < 1 || source.height < 1) ? clampCrop(source) : null;
  const left = image.x;
  const top = image.y;
  const width = image.widthMm;
  const height = image.heightMm;
  return (
    <button
      type="button"
      aria-pressed={active}
      className="absolute border border-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600"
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
