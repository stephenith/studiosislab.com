"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type TouchEvent as ReactTouchEvent } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Copy,
  Crop,
  Download,
  Frame,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  Search,
  Shapes,
  Table2,
  Trash2,
  Type,
  LayoutTemplate,
} from "lucide-react";
import {
  MOBILE_ZOOM_PERCENT_MAX,
  MOBILE_ZOOM_PERCENT_MIN,
} from "@/lib/editor/mobileEditorUtils";
import { pageActionRowStyle } from "@/lib/editor/mobileImageCrop";
import { EDITOR_WORDMARK_WHITE } from "@/components/home/homeLogoAssets";
import TextEditSheet from "@/components/editor/mobile/TextEditSheet";
import SkillBarEditSheet from "@/components/editor/mobile/SkillBarEditSheet";
import { MOBILE_SHAPE_CHOICES } from "@/components/editor/mobile/mobileCanvasActions";
import { useMobileFabricEditor } from "@/components/editor/mobile/useMobileFabricEditor";
import {
  loadMobileFontCatalog,
  mobileFontFamilyOptions,
  mobileFontWeightLabel,
  mobileFontWeightsForFamily,
  nextMobileBoldWeight,
  type MobileFontFamily,
} from "@/lib/fonts/mobileFontCatalog";
import {
  isMobileTextFormattingFocus,
  MOBILE_KEYBOARD_DISMISS_SETTLE_MS,
  shouldFinishMobileTextEditingAfterKeyboardDismiss,
  shouldShowMobileEditorDock,
} from "@/lib/editor/mobileTextEditing";
import BrandLoadMark from "@/components/brand/BrandLoadMark";
import { endGalleryEditorOpen } from "@/lib/editor/galleryEditorOpen";
import { GuestResumeSignInPrompt } from "@/components/editor/GuestResumeSignInPrompt";
import { useAuth } from "@/lib/useAuth";
import { SYSTEM_TEMPLATES } from "@/data/systemTemplates/registry";

type MobileEditorShellProps = {
  templateId: string | null;
  docId: string | null;
  blank?: boolean;
  generatedDraftId?: string | null;
};

type DockTool = "templates" | "text" | "shapes" | "tables" | "frames" | "upload";

const DOCK: { id: DockTool; label: string; icon: typeof Type }[] = [
  { id: "templates", label: "Templates", icon: LayoutTemplate },
  { id: "text", label: "Text", icon: Type },
  { id: "shapes", label: "Shapes", icon: Shapes },
  { id: "upload", label: "Upload", icon: ImagePlus },
  { id: "tables", label: "Tables", icon: Table2 },
  { id: "frames", label: "Frames", icon: Frame },
];

const COLORS = ["#111827", "#374151", "#7C3AED", "#1d4ed8", "#b91c1c", "#15803d"];

function saveStatusLabel(status: string): string {
  switch (status) {
    case "saving":
      return "Saving";
    case "saved":
      return "Saved";
    case "unsaved":
      return "Unsaved";
    case "error":
      return "Save failed";
    case "stale":
      return "Newer version";
    default:
      return "Not saved yet";
  }
}

const ACTIVE_TEXT_CONTROL = "border-blue-600 bg-blue-600 text-white";
const IDLE_TEXT_CONTROL = "border-zinc-200 bg-white text-zinc-800";

function keepTextFieldFocus(event: { preventDefault: () => void }) {
  event.preventDefault();
}

const TEXT_COLOR_PALETTE_WIDTH = 192;
const TEXT_COLOR_PALETTE_HEIGHT = 92;

function placeMobileTextColorPalette(anchor: DOMRect): { top: number; left: number } {
  const viewport = window.visualViewport;
  const viewTop = viewport?.offsetTop ?? 0;
  const viewLeft = viewport?.offsetLeft ?? 0;
  const viewWidth = viewport?.width ?? window.innerWidth;
  const viewHeight = viewport?.height ?? window.innerHeight;
  const viewRight = viewLeft + viewWidth;
  const viewBottom = viewTop + viewHeight;
  const gap = 4;
  const spaceBelow = viewBottom - anchor.bottom - gap;
  const spaceAbove = anchor.top - viewTop - gap;
  const openDown = spaceBelow >= TEXT_COLOR_PALETTE_HEIGHT || spaceBelow >= spaceAbove;
  let top = openDown ? anchor.bottom + gap : anchor.top - TEXT_COLOR_PALETTE_HEIGHT - gap;
  let left = anchor.right - TEXT_COLOR_PALETTE_WIDTH;
  left = Math.max(viewLeft + 8, Math.min(left, viewRight - TEXT_COLOR_PALETTE_WIDTH - 8));
  top = Math.max(viewTop + 8, Math.min(top, viewBottom - TEXT_COLOR_PALETTE_HEIGHT - 8));
  return { top, left };
}

function TextStyleBar({
  style,
  onChange,
  onFormattingBlur,
}: {
  style: NonNullable<ReturnType<typeof useMobileFabricEditor>["textStyle"]>;
  onChange: (props: {
    fontFamily?: string;
    fontSize?: number;
    fontWeight?: number;
    fontStyle?: "normal" | "italic";
    underline?: boolean;
    textAlign?: "left" | "center" | "right";
    fill?: string;
  }) => void;
  onFormattingBlur?: () => void;
}) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [palettePos, setPalettePos] = useState({ top: 0, left: 0 });
  const [catalog, setCatalog] = useState<MobileFontFamily[] | null>(null);
  const colorButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let cancelled = false;
    void loadMobileFontCatalog().then((next) => {
      if (!cancelled) setCatalog(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  useLayoutEffect(() => {
    if (!paletteOpen) return;
    const update = () => {
      const button = colorButtonRef.current;
      if (!button) return;
      setPalettePos(placeMobileTextColorPalette(button.getBoundingClientRect()));
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
    };
  }, [paletteOpen]);
  const fonts = mobileFontFamilyOptions(catalog || [], style.fontFamily);
  const weights = mobileFontWeightsForFamily(catalog || [], style.fontFamily, style.fontStyle, style.fontWeight);
  const swatches = COLORS.includes(style.fill) ? COLORS : [style.fill, ...COLORS];
  const handleFormattingBlur = (relatedTarget: EventTarget | null) => {
    if (isMobileTextFormattingFocus(relatedTarget)) return;
    onFormattingBlur?.();
  };
  return (
    <>
    <section
      aria-label="Text formatting"
      data-slb-text-formatting="true"
      className="mb-1 max-w-full rounded-2xl border border-[#d6deeb] bg-white p-1.5"
      onPointerDown={(event) => event.stopPropagation()}
      onBlur={(event) => handleFormattingBlur(event.relatedTarget)}
    >
      <div className="flex min-w-0 items-center gap-1" data-slb-text-toolbar-row="1">
        <label className="min-w-0 max-w-[46%] flex-1">
          <span className="sr-only">Font family</span>
          <select
            aria-label="Font family"
            value={style.fontFamily}
            onChange={(event) => onChange({ fontFamily: event.target.value })}
            className="h-11 w-full max-w-full rounded-xl border border-zinc-200 bg-white px-2 text-sm text-zinc-900"
          >
            {fonts.map((font) => (
              <option key={font} value={font}>
                {font}
              </option>
            ))}
          </select>
        </label>
        <div className="inline-flex shrink-0 items-center rounded-xl border border-zinc-200 bg-white" role="group" aria-label="Font size">
          <button type="button" className="inline-flex h-11 w-10 items-center justify-center" aria-label="Smaller text" onPointerDown={keepTextFieldFocus} onClick={() => onChange({ fontSize: Math.max(8, style.fontSize - 2) })}>
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-7 text-center text-sm tabular-nums text-zinc-900">{style.fontSize}</span>
          <button type="button" className="inline-flex h-11 w-10 items-center justify-center" aria-label="Larger text" onPointerDown={keepTextFieldFocus} onClick={() => onChange({ fontSize: style.fontSize + 2 })}>
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <button
          ref={colorButtonRef}
          type="button"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white"
          aria-label="Text color"
          aria-expanded={paletteOpen}
          onPointerDown={keepTextFieldFocus}
          onClick={() => setPaletteOpen((open) => !open)}
        >
          <span className="h-5 w-5 shrink-0 rounded-md border border-zinc-200" style={{ background: style.fill }} />
        </button>
      </div>
      <div className="mt-1 flex max-w-full items-center gap-1" data-slb-text-toolbar-row="2">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        <div className="inline-flex shrink-0 rounded-xl border border-zinc-200 p-0.5" role="group" aria-label="Text style">
          <button type="button" className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border font-bold ${style.fontWeight >= 600 ? ACTIVE_TEXT_CONTROL : IDLE_TEXT_CONTROL}`} aria-label="Bold" aria-pressed={style.fontWeight >= 600} onPointerDown={keepTextFieldFocus} onClick={() => onChange({ fontWeight: nextMobileBoldWeight(style.fontWeight, weights) })}>
            B
          </button>
          <button type="button" className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border italic ${style.fontStyle === "italic" ? ACTIVE_TEXT_CONTROL : IDLE_TEXT_CONTROL}`} aria-label="Italic" aria-pressed={style.fontStyle === "italic"} onPointerDown={keepTextFieldFocus} onClick={() => onChange({ fontStyle: style.fontStyle === "italic" ? "normal" : "italic" })}>
            I
          </button>
          <button type="button" className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border underline ${style.underline ? ACTIVE_TEXT_CONTROL : IDLE_TEXT_CONTROL}`} aria-label="Underline" aria-pressed={style.underline} onPointerDown={keepTextFieldFocus} onClick={() => onChange({ underline: !style.underline })}>
            U
          </button>
        </div>
        <div className="inline-flex shrink-0 rounded-xl border border-zinc-200 p-0.5" role="group" aria-label="Text alignment">
          {([
            ["left", AlignLeft],
            ["center", AlignCenter],
            ["right", AlignRight],
          ] as const).map(([align, Icon]) => (
            <button key={align} type="button" className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border ${style.textAlign === align ? ACTIVE_TEXT_CONTROL : IDLE_TEXT_CONTROL}`} aria-label={`Align ${align}`} aria-pressed={style.textAlign === align} onPointerDown={keepTextFieldFocus} onClick={() => onChange({ textAlign: align })}>
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
        <label className="shrink-0">
          <span className="sr-only">Font weight</span>
          <select
            aria-label="Font weight"
            value={String(style.fontWeight)}
            onChange={(event) => onChange({ fontWeight: Number(event.target.value) })}
            className="h-10 max-w-[7.5rem] rounded-xl border border-zinc-200 bg-white px-2 text-xs text-zinc-900"
          >
            {weights.map((weight) => (
              <option key={weight} value={weight}>
                {mobileFontWeightLabel(weight)}
              </option>
            ))}
          </select>
        </label>
        </div>
      </div>
    </section>
    {paletteOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            data-slb-text-formatting="true"
            data-slb-text-color-palette="true"
            className="fixed z-[80] w-48 max-w-[calc(100vw-2rem)] rounded-xl border border-zinc-200 bg-white p-2 shadow-sm"
            style={{ top: palettePos.top, left: palettePos.left }}
            role="group"
            aria-label="Text color palette"
            onPointerDown={(event) => event.stopPropagation()}
            onBlur={(event) => handleFormattingBlur(event.relatedTarget)}
          >
            <div className="grid grid-cols-6 gap-1">
              {swatches.map((color) => (
                <button key={color} type="button" aria-label={`Text color ${color}`} onPointerDown={keepTextFieldFocus} onClick={() => { onChange({ fill: color }); setPaletteOpen(false); }} className="aspect-square w-full rounded-md border border-zinc-200" style={{ background: color }} />
              ))}
            </div>
            <label className="mt-2 flex items-center gap-2 text-xs text-zinc-600">
              Custom
              <input aria-label="Custom text color" type="color" value={/^#[0-9a-f]{6}$/i.test(style.fill) ? style.fill : "#111827"} onChange={(event) => onChange({ fill: event.target.value })} className="h-8 w-10 border-0 bg-transparent p-0" />
            </label>
          </div>,
          document.body
        )
      : null}
    </>
  );
}

const RESIZE_CORNERS = [
  { id: "tl" as const, label: "Resize from the top left corner" },
  { id: "tr" as const, label: "Resize from the top right corner" },
  { id: "bl" as const, label: "Resize from the bottom left corner" },
  { id: "br" as const, label: "Resize from the bottom right corner" },
];

function SelectionChrome({
  frame,
  boundsWidth,
  boundsHeight,
  showHandles,
  lineEndpoints,
  showActions,
  imageActions,
  accent,
  onResize,
  onLineEndpointResize,
  onDuplicate,
  onDelete,
  onCrop,
}: {
  frame: { left: number; top: number; width: number; height: number };
  boundsWidth: number;
  boundsHeight: number;
  showHandles: boolean;
  lineEndpoints: [{ x: number; y: number }, { x: number; y: number }] | null;
  showActions: boolean;
  imageActions: boolean;
  accent: "blue" | "violet";
  onResize: (corner: "tl" | "tr" | "bl" | "br", phase: "start" | "move" | "end", clientX: number, clientY: number) => void;
  onLineEndpointResize: (endpoint: 0 | 1, phase: "start" | "move" | "end", clientX: number, clientY: number) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onCrop: () => void;
}) {
  const actionWidth = imageActions ? 148 : 96;
  let actionLeft = frame.left + frame.width / 2 - actionWidth / 2;
  let actionTop = frame.top - 52;
  if (actionTop < 8) actionTop = frame.top + frame.height + 8;
  if (boundsWidth > 0) {
    actionLeft = Math.max(8, Math.min(actionLeft, boundsWidth - actionWidth - 8));
    actionTop = Math.max(8, Math.min(actionTop, Math.max(8, boundsHeight - 52)));
  }
  const actionFocus = accent === "blue" ? "focus-visible:outline-blue-300" : "focus-visible:outline-violet-300";
  return (
    <>
      <div
        className={`pointer-events-none absolute z-10 rounded-sm ring-2 ${accent === "blue" ? "ring-[#2563eb]" : "ring-violet-600"}`}
        style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}
      />
      {showHandles
        ? RESIZE_CORNERS.map((corner) => {
            const x = corner.id === "tl" || corner.id === "bl" ? frame.left : frame.left + frame.width;
            const y = corner.id === "tl" || corner.id === "tr" ? frame.top : frame.top + frame.height;
            let left = x - 22;
            let top = y - 22;
            if (boundsWidth > 0) {
              left = Math.max(0, Math.min(left, boundsWidth - 44));
              top = Math.max(0, Math.min(top, boundsHeight - 44));
            }
            return (
              <button
                key={corner.id}
                type="button"
                data-slb-canvas-control="true"
                data-slb-resize-handle="true"
                aria-label={corner.label}
                className="absolute z-30 inline-flex h-11 w-11 items-center justify-center"
                style={{ left, top, touchAction: "none" }}
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  onResize(corner.id, "start", event.clientX, event.clientY);
                }}
                onPointerMove={(event) => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                  onResize(corner.id, "move", event.clientX, event.clientY);
                }}
                onPointerUp={(event) => {
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
                  onResize(corner.id, "end", event.clientX, event.clientY);
                }}
                onPointerCancel={(event) => onResize(corner.id, "end", event.clientX, event.clientY)}
                onTouchStart={(event) => event.stopPropagation()}
                onTouchMove={(event) => {
                  event.stopPropagation();
                  event.preventDefault();
                }}
              >
                <span className={`pointer-events-none h-3.5 w-3.5 rounded-full border-2 bg-white shadow-sm ${accent === "blue" ? "border-[#2563eb]" : "border-violet-600"}`} />
              </button>
            );
          })
        : null}
      {lineEndpoints
        ? lineEndpoints.map((point, index) => {
            const endpoint = (index === 0 ? 0 : 1) as 0 | 1;
            let left = point.x - 22;
            let top = point.y - 22;
            if (boundsWidth > 0) {
              left = Math.max(0, Math.min(left, boundsWidth - 44));
              top = Math.max(0, Math.min(top, boundsHeight - 44));
            }
            return (
              <button
                key={endpoint === 0 ? "line-start" : "line-end"}
                type="button"
                data-slb-canvas-control="true"
                data-slb-line-endpoint="true"
                aria-label={endpoint === 0 ? "Resize line start" : "Resize line end"}
                className="absolute z-30 inline-flex h-11 w-11 items-center justify-center"
                style={{ left, top, touchAction: "none" }}
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  onLineEndpointResize(endpoint, "start", event.clientX, event.clientY);
                }}
                onPointerMove={(event) => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                  onLineEndpointResize(endpoint, "move", event.clientX, event.clientY);
                }}
                onPointerUp={(event) => {
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
                  onLineEndpointResize(endpoint, "end", event.clientX, event.clientY);
                }}
                onPointerCancel={(event) => onLineEndpointResize(endpoint, "end", event.clientX, event.clientY)}
                onTouchStart={(event) => event.stopPropagation()}
                onTouchMove={(event) => {
                  event.stopPropagation();
                  event.preventDefault();
                }}
              >
                <span className={`pointer-events-none h-3.5 w-3.5 rounded-full border-2 bg-white shadow-sm ${accent === "blue" ? "border-[#2563eb]" : "border-violet-600"}`} />
              </button>
            );
          })
        : null}
      {imageActions ? (
        <div
          data-slb-canvas-control="true"
          className="absolute z-30 flex items-center gap-2"
          style={{ left: actionLeft, top: actionTop }}
          onTouchStart={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Delete selection"
            onClick={onDelete}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/80 text-zinc-800 shadow-sm backdrop-blur-sm focus-visible:outline focus-visible:outline-2 ${actionFocus}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Crop selection"
            onClick={onCrop}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/80 text-zinc-800 shadow-sm backdrop-blur-sm focus-visible:outline focus-visible:outline-2 ${actionFocus}`}
          >
            <Crop className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Duplicate selection"
            onClick={onDuplicate}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/80 text-zinc-800 shadow-sm backdrop-blur-sm focus-visible:outline focus-visible:outline-2 ${actionFocus}`}
          >
            <Copy className="h-4 w-4" />
          </button>
        </div>
      ) : showActions ? (
        <div
          data-slb-canvas-control="true"
          className="absolute z-30 flex items-center gap-2"
          style={{ left: actionLeft, top: actionTop }}
          onTouchStart={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Duplicate selection"
            onClick={onDuplicate}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/80 text-zinc-800 shadow-sm backdrop-blur-sm focus-visible:outline focus-visible:outline-2 ${actionFocus}`}
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Delete selection"
            onClick={onDelete}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/80 text-zinc-800 shadow-sm backdrop-blur-sm focus-visible:outline focus-visible:outline-2 ${actionFocus}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ) : null}
    </>
  );
}

const CROP_EDGES = [
  { id: "n" as const, cursor: "ns-resize" },
  { id: "s" as const, cursor: "ns-resize" },
  { id: "e" as const, cursor: "ew-resize" },
  { id: "w" as const, cursor: "ew-resize" },
  { id: "tl" as const, cursor: "nwse-resize" },
  { id: "tr" as const, cursor: "nesw-resize" },
  { id: "bl" as const, cursor: "nesw-resize" },
  { id: "br" as const, cursor: "nwse-resize" },
];

function CropChrome({
  rect,
  boundsWidth,
  boundsHeight,
  onChange,
  onDone,
  onCancel,
}: {
  rect: { left: number; top: number; width: number; height: number };
  boundsWidth: number;
  boundsHeight: number;
  onChange: (next: { left: number; top: number; width: number; height: number }) => void;
  onDone: () => void;
  onCancel: () => void;
}) {
  const dragRef = useRef<{
    kind: "move" | (typeof CROP_EDGES)[number]["id"];
    startX: number;
    startY: number;
    start: { left: number; top: number; width: number; height: number };
  } | null>(null);
  const stopSingleTouch = (event: ReactTouchEvent) => {
    if (event.touches.length === 1) event.stopPropagation();
  };
  const applyDrag = (clientX: number, clientY: number) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = clientX - drag.startX;
    const dy = clientY - drag.startY;
    if (drag.kind === "move") {
      onChange({ ...drag.start, left: drag.start.left + dx, top: drag.start.top + dy });
      return;
    }
    let left = drag.start.left;
    let top = drag.start.top;
    let right = drag.start.left + drag.start.width;
    let bottom = drag.start.top + drag.start.height;
    const edge = drag.kind;
    if (edge === "w" || edge === "tl" || edge === "bl") left += dx;
    if (edge === "e" || edge === "tr" || edge === "br") right += dx;
    if (edge === "n" || edge === "tl" || edge === "tr") top += dy;
    if (edge === "s" || edge === "bl" || edge === "br") bottom += dy;
    onChange({ left, top, width: right - left, height: bottom - top });
  };
  const bindDrag = (kind: "move" | (typeof CROP_EDGES)[number]["id"]) => ({
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = { kind, startX: event.clientX, startY: event.clientY, start: rect };
    },
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      applyDrag(event.clientX, event.clientY);
    },
    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      dragRef.current = null;
    },
    onPointerCancel: () => {
      dragRef.current = null;
    },
  });
  let actionLeft = rect.left + rect.width / 2 - 84;
  let actionTop = rect.top + rect.height + 8;
  if (boundsWidth > 0) {
    actionLeft = Math.max(8, Math.min(actionLeft, boundsWidth - 176));
    actionTop = Math.max(8, Math.min(actionTop, Math.max(8, boundsHeight - 52)));
  }
  return (
    <>
      <div
        data-slb-canvas-control="true"
        className="absolute z-40 box-border rounded-sm border-2 border-white/90 bg-black/10 shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]"
        style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height, touchAction: "none" }}
        {...bindDrag("move")}
        onTouchStart={stopSingleTouch}
        onTouchMove={(event) => {
          if (event.touches.length === 1) {
            event.stopPropagation();
            event.preventDefault();
          }
        }}
      />
      {CROP_EDGES.map((edge) => {
        const midX = rect.left + rect.width / 2;
        const midY = rect.top + rect.height / 2;
        const x = edge.id === "w" || edge.id === "tl" || edge.id === "bl" ? rect.left : edge.id === "e" || edge.id === "tr" || edge.id === "br" ? rect.left + rect.width : midX;
        const y = edge.id === "n" || edge.id === "tl" || edge.id === "tr" ? rect.top : edge.id === "s" || edge.id === "bl" || edge.id === "br" ? rect.top + rect.height : midY;
        return (
          <button
            key={edge.id}
            type="button"
            data-slb-canvas-control="true"
            aria-label={`Resize crop ${edge.id}`}
            className="absolute z-50 inline-flex h-11 w-11 items-center justify-center"
            style={{ left: x - 22, top: y - 22, touchAction: "none", cursor: edge.cursor }}
            {...bindDrag(edge.id)}
            onTouchStart={stopSingleTouch}
            onTouchMove={(event) => {
              if (event.touches.length === 1) {
                event.stopPropagation();
                event.preventDefault();
              }
            }}
          >
            <span className="pointer-events-none h-3.5 w-3.5 rounded-full border-2 border-white bg-violet-600 shadow-sm" />
          </button>
        );
      })}
      <div
        data-slb-canvas-control="true"
        className="absolute z-50 flex items-center gap-2"
        style={{ left: actionLeft, top: actionTop }}
        onTouchStart={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Cancel crop"
          onClick={onCancel}
          className="inline-flex h-11 items-center rounded-full bg-white/85 px-4 text-sm font-medium text-zinc-800 shadow-sm backdrop-blur-sm"
        >
          Cancel
        </button>
        <button
          type="button"
          aria-label="Done cropping"
          onClick={onDone}
          className="inline-flex h-11 items-center rounded-full bg-violet-600 px-4 text-sm font-medium text-white shadow-sm"
        >
          Done
        </button>
      </div>
    </>
  );
}

export default function MobileEditorShell({
  templateId,
  docId,
  blank = false,
  generatedDraftId = null,
}: MobileEditorShellProps) {
  const { user } = useAuth();
  const editor = useMobileFabricEditor({ templateId, docId, blank, generatedDraftId });
  const shellRef = useRef<HTMLElement>(null);
  const [tool, setTool] = useState<DockTool | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const zoomControlRef = useRef<HTMLDivElement>(null);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);
  const keyboardWasOpenRef = useRef(false);
  const keyboardDismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textEditingRef = useRef(editor.textEditing);
  const finishTextEditingRef = useRef(editor.finishTextEditing);
  const busyDownload = editor.downloadKind !== null;
  const selected = Boolean(editor.selectionLabel);
  const textFormatting = Boolean(editor.textStyle);
  const showDock = shouldShowMobileEditorDock(editor.textEditing);
  textEditingRef.current = editor.textEditing;
  finishTextEditingRef.current = editor.finishTextEditing;

  const scheduleKeyboardDismissCheck = () => {
    if (keyboardDismissTimerRef.current) {
      clearTimeout(keyboardDismissTimerRef.current);
      keyboardDismissTimerRef.current = null;
    }
    keyboardDismissTimerRef.current = setTimeout(() => {
      keyboardDismissTimerRef.current = null;
      const formattingFocused = isMobileTextFormattingFocus(
        typeof document !== "undefined" ? document.activeElement : null
      );
      if (
        shouldFinishMobileTextEditingAfterKeyboardDismiss({
          textEditing: textEditingRef.current,
          keyboardOpen: false,
          keyboardWasOpen: keyboardWasOpenRef.current,
          formattingFocused,
        })
      ) {
        keyboardWasOpenRef.current = false;
        finishTextEditingRef.current();
      }
    }, MOBILE_KEYBOARD_DISMISS_SETTLE_MS);
  };

  useEffect(() => {
    if (editor.loadError || !editor.loading) endGalleryEditorOpen();
  }, [editor.loadError, editor.loading]);

  useEffect(() => {
    if (!textFormatting) return;
    const scroller = shellRef.current?.querySelector("[data-slb-tool-scroll]");
    if (scroller instanceof HTMLElement) scroller.scrollTop = 0;
  }, [editor.selectionLabel, textFormatting]);

  useEffect(() => {
    setZoomOpen(false);
  }, [tool]);

  useEffect(() => {
    if (!zoomOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && zoomControlRef.current?.contains(target)) return;
      setZoomOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [zoomOpen]);

  useEffect(() => {
    const root = shellRef.current;
    const viewport = window.visualViewport;
    if (!root) return;
    const sync = () => {
      const height = viewport?.height ?? window.innerHeight;
      const top = viewport?.offsetTop ?? 0;
      setKeyboardOpen(window.innerHeight - height > 80);
      root.style.position = "fixed";
      root.style.left = "0";
      root.style.right = "0";
      root.style.width = "100%";
      root.style.top = `${top}px`;
      root.style.height = `${Math.round(height)}px`;
    };
    sync();
    viewport?.addEventListener("resize", sync);
    viewport?.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    return () => {
      viewport?.removeEventListener("resize", sync);
      viewport?.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, [editor.loadError]);

  useEffect(() => {
    if (keyboardOpen) {
      keyboardWasOpenRef.current = true;
      if (keyboardDismissTimerRef.current) {
        clearTimeout(keyboardDismissTimerRef.current);
        keyboardDismissTimerRef.current = null;
      }
      return;
    }
    if (!editor.textEditing) {
      keyboardWasOpenRef.current = false;
      if (keyboardDismissTimerRef.current) {
        clearTimeout(keyboardDismissTimerRef.current);
        keyboardDismissTimerRef.current = null;
      }
      return;
    }
    if (!keyboardWasOpenRef.current) return;
    scheduleKeyboardDismissCheck();
    return () => {
      if (keyboardDismissTimerRef.current) {
        clearTimeout(keyboardDismissTimerRef.current);
        keyboardDismissTimerRef.current = null;
      }
    };
  }, [editor.textEditing, keyboardOpen]);

  useEffect(() => {
    return () => {
      if (keyboardDismissTimerRef.current) {
        clearTimeout(keyboardDismissTimerRef.current);
        keyboardDismissTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files || []).filter((file) => file.type.startsWith("image/"));
      if (!files.length) return;
      event.preventDefault();
      void editor.uploadImages(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [editor]);

  return (
    <main
      ref={shellRef}
      className="flex h-[100dvh] w-full max-w-[100vw] flex-col overflow-hidden bg-[#ebecf0] font-[family-name:var(--font-inter)]"
    >
      <header
        className="z-30 flex shrink-0 items-center gap-2 bg-[#1f1f28] px-2 pb-2 text-white"
        style={{
          paddingTop: "max(0.4rem, env(safe-area-inset-top))",
          paddingLeft: "max(0.5rem, env(safe-area-inset-left))",
          paddingRight: "max(0.5rem, env(safe-area-inset-right))",
        }}
      >
        <Link
          href="/resume"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"
          aria-label="Back to Resume Hub"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <img src={EDITOR_WORDMARK_WHITE} alt="StudiosisLab" className="h-7 w-auto max-w-[46vw] shrink object-contain object-left" />
        <button
          type="button"
          onClick={() => setDownloadOpen((open) => !open)}
          aria-expanded={downloadOpen}
          className="ml-auto inline-flex h-11 shrink-0 items-center gap-1 rounded-xl bg-white px-3 text-sm font-medium text-[#1f1f28] focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"
        >
          <Download className="h-4 w-4" />
          Download
        </button>
      </header>

      {downloadOpen ? (
        <div className="flex shrink-0 gap-2 border-b border-[#d6deeb] bg-white px-3 py-2" role="group" aria-label="Download format">
          <button
            type="button"
            onClick={() => void editor.downloadPdf()}
            disabled={editor.loading || busyDownload}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-zinc-200 text-sm font-medium disabled:opacity-50"
          >
            {editor.downloadKind === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : "PDF"}
          </button>
          <button
            type="button"
            onClick={() => void editor.downloadPng()}
            disabled={editor.loading || busyDownload}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-zinc-200 text-sm font-medium disabled:opacity-50"
          >
            {editor.downloadKind === "png" ? <Loader2 className="h-4 w-4 animate-spin" /> : "PNG"}
          </button>
        </div>
      ) : null}

      {editor.saveError ? (
        <div className="shrink-0 bg-white px-3 py-2 text-sm text-zinc-800">
          <p>{editor.saveError}</p>
          {editor.saveStatus === "stale" ? (
            <button type="button" onClick={editor.reloadLatest} className="mt-2 inline-flex min-h-11 items-center rounded-xl bg-zinc-900 px-4 text-sm text-white">
              Reload latest
            </button>
          ) : null}
        </div>
      ) : null}
      {editor.imageNotice ? <p className="shrink-0 bg-white px-3 py-2 text-xs text-zinc-600">{editor.imageNotice}</p> : null}
      {editor.actionNotice ? <p className="shrink-0 bg-white px-3 py-2 text-xs text-zinc-700">{editor.actionNotice}</p> : null}

      <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative z-0 min-h-[46%] flex-1 overflow-hidden">
        <div ref={editor.viewportRef} className="absolute inset-0 overflow-hidden touch-none">
          {editor.loading && !editor.loadError ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#ebecf0]/80">
              <BrandLoadMark label={docId ? "Opening saved resume" : "Opening resume"} />
            </div>
          ) : null}
          <div
            ref={editor.canvasWrapRef}
            className={`relative h-full w-full${editor.loadError ? " pointer-events-none" : ""}`}
          >
            <canvas ref={editor.attachCanvasEl} className="block" />
            {!editor.loadError && editor.pageFrames[editor.pageIndex] ? (
              <div
                aria-hidden="true"
                data-slb-active-page-outline="true"
                className="pointer-events-none absolute z-10 rounded-sm ring-2 ring-blue-500"
                style={{
                  left: editor.pageFrames[editor.pageIndex].left,
                  top: editor.pageFrames[editor.pageIndex].top,
                  width: editor.pageFrames[editor.pageIndex].width,
                  height: editor.pageFrames[editor.pageIndex].height,
                }}
              />
            ) : null}
            {!editor.loadError && editor.selectionFrame && !editor.imageCropping ? (
              <SelectionChrome
                frame={editor.selectionFrame}
                boundsWidth={editor.viewportRef.current?.clientWidth || 0}
                boundsHeight={editor.viewportRef.current?.clientHeight || 0}
                showHandles={editor.selectionResizable && !editor.skillBarEdit && !editor.textEdit && (textFormatting || !keyboardOpen)}
                lineEndpoints={
                  editor.selectionLineEndpoints && !editor.skillBarEdit && !editor.textEdit && (textFormatting || !keyboardOpen)
                    ? editor.selectionLineEndpoints
                    : null
                }
                showActions={!editor.selectedIsImage && !editor.skillBarEdit && !editor.textEdit && (textFormatting || (!keyboardOpen && !tool))}
                imageActions={editor.selectedIsImage && !editor.skillBarEdit && !editor.textEdit}
                accent={editor.textStyle ? "blue" : "violet"}
                onResize={editor.resizeSelectionByCorner}
                onLineEndpointResize={editor.resizeLineByEndpoint}
                onDuplicate={() => void editor.duplicateSelection()}
                onDelete={editor.deleteSelection}
                onCrop={editor.beginImageCrop}
              />
            ) : null}
            {!editor.loadError && editor.imageCropping && editor.cropWrapRect ? (
              <CropChrome
                rect={editor.cropWrapRect}
                boundsWidth={editor.viewportRef.current?.clientWidth || 0}
                boundsHeight={editor.viewportRef.current?.clientHeight || 0}
                onChange={editor.updateImageCropWrap}
                onDone={editor.applyImageCrop}
                onCancel={editor.cancelImageCrop}
              />
            ) : null}
            {!editor.loadError &&
              editor.pageFrames.map((frame) => (
              <div
                key={frame.index}
                data-slb-canvas-control="true"
                role="group"
                aria-label="Page controls"
                className="pointer-events-none absolute z-20 flex w-max items-center justify-center gap-3"
                style={pageActionRowStyle(frame)}
              >
                <button type="button" onClick={() => void editor.duplicateCurrentPage(frame.index)} className="pointer-events-auto inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-zinc-800 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300" aria-label="Duplicate page">
                  <Copy className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={editor.pageCount < 2}
                  onClick={() => {
                    if (window.confirm("Delete this page? The other pages stay in the resume.")) void editor.deleteCurrentPage(frame.index);
                  }}
                  className="pointer-events-auto inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-zinc-800 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 disabled:opacity-40"
                  aria-label="Delete page"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => void editor.addPageAfter(frame.index)} className="pointer-events-auto inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-zinc-800 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300" aria-label="Add page">
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          {editor.loadError ? (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center bg-[#ebecf0] p-6"
              data-slb-load-error="true"
              data-slb-load-stage={editor.loadFailure?.stage || ""}
              data-slb-load-reason={editor.loadFailure?.reason || ""}
              data-slb-load-source={editor.loadFailure?.source || ""}
              data-slb-load-error-name={editor.loadFailure?.errorName || ""}
              data-slb-load-error-code={editor.loadFailure?.errorCode || ""}
              role="alert"
            >
              <div className="w-full max-w-sm rounded-2xl border border-[#d6deeb] bg-white p-6 text-center">
                <h1 className="text-base font-semibold text-zinc-900">Unable to open resume</h1>
                <p className="mt-2 text-sm text-zinc-600">{editor.loadError}</p>
                <div className="mt-5 flex w-full flex-col gap-3">
                  <button
                    type="button"
                    onClick={editor.reloadLatest}
                    className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-zinc-900 px-5 text-sm text-white"
                  >
                    Try again
                  </button>
                  <Link
                    href="/resume"
                    className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#d6deeb] bg-white text-sm font-medium text-zinc-700"
                  >
                    Back to Resume Hub
                  </Link>
                </div>
              </div>
            </div>
          ) : null}
        </div>
        {!editor.loadError ? (
        <div
          ref={zoomControlRef}
          data-slb-canvas-control="true"
          className="absolute bottom-2 z-20"
          style={{ right: "max(0.5rem, env(safe-area-inset-right))" }}
        >
          {zoomOpen ? (
            <div
              id="mobile-editor-zoom-popover"
              className="absolute bottom-12 right-0 w-[min(13.5rem,calc(100vw-1.5rem))] rounded-2xl border border-[#d6deeb] bg-white p-3 shadow-[0_8px_24px_rgba(31,31,40,0.16)]"
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <p className="text-xs font-medium tabular-nums text-zinc-900" aria-live="polite">
                  {editor.zoomPercent}%
                </p>
                <button
                  type="button"
                  onClick={() => editor.resetView()}
                  className="inline-flex h-8 items-center rounded-full px-2 text-[11px] font-medium text-zinc-600"
                >
                  Fit
                </button>
              </div>
              <input
                type="range"
                min={MOBILE_ZOOM_PERCENT_MIN}
                max={MOBILE_ZOOM_PERCENT_MAX}
                step={1}
                value={editor.zoomPercent}
                aria-label="Zoom"
                aria-valuemin={MOBILE_ZOOM_PERCENT_MIN}
                aria-valuemax={MOBILE_ZOOM_PERCENT_MAX}
                aria-valuenow={editor.zoomPercent}
                onChange={(event) => editor.setZoomPercent(Number(event.target.value))}
                className="h-11 w-full accent-violet-600"
              />
            </div>
          ) : null}
          <button
            type="button"
            aria-label="Zoom"
            aria-expanded={zoomOpen}
            aria-controls="mobile-editor-zoom-popover"
            onClick={() => setZoomOpen((open) => !open)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#d6deeb] bg-white text-zinc-800 shadow-sm"
          >
            <Search className="h-4 w-4" />
          </button>
        </div>
        ) : null}
      </div>

      <div className="flex max-h-[54%] min-h-0 flex-col overflow-hidden">
      {editor.saveStatus === "saving" ||
      editor.saveStatus === "unsaved" ||
      editor.saveStatus === "error" ||
      editor.saveStatus === "stale" ||
      (editor.saveStatus === "saved" && !user) ? (
        <p className="shrink-0 bg-white px-3 py-1 text-center text-xs text-zinc-600" aria-live="polite">
          {!user && editor.saveStatus === "saved" ? "Saved on this device" : saveStatusLabel(editor.saveStatus)}
        </p>
      ) : null}
      <GuestResumeSignInPrompt />
      <p className="sr-only" aria-live="polite">
        {`Page ${editor.pageIndex + 1} of ${editor.pageCount}`}
      </p>
      <div
        data-slb-tool-scroll="true"
        className="min-h-0 overflow-y-auto bg-[#f7f7f8]"
        style={{
          paddingLeft: "max(0.5rem, env(safe-area-inset-left))",
          paddingRight: "max(0.5rem, env(safe-area-inset-right))",
        }}
      >
        {selected || tool || editor.skillBarEdit || editor.textEdit ? (
          <div className="overflow-y-auto px-2 py-2">
            {editor.skillBarEdit ? (
              <SkillBarEditSheet
                open
                label={editor.skillBarEdit.label}
                value={editor.skillBarEdit.draftValue}
                max={editor.skillBarEdit.max}
                onChange={editor.setSkillBarDraftValue}
                onCancel={editor.cancelSkillBarEdit}
                onDone={editor.commitSkillBarEdit}
              />
            ) : null}
            {editor.textEdit ? (
              <TextEditSheet
                open
                value={editor.textEdit.draft}
                onChange={(draft) => editor.setTextEdit({ draft })}
                onCancel={editor.closeTextEdit}
                onSave={editor.commitTextEdit}
              />
            ) : null}
            {editor.textStyle ? (
              <TextStyleBar
                style={editor.textStyle}
                onChange={editor.updateSelectedText}
                onFormattingBlur={() => {
                  if (!editor.textEditing || keyboardOpen) return;
                  scheduleKeyboardDismissCheck();
                }}
              />
            ) : null}
            {tool === "templates" ? (
              <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Resume templates">
                {SYSTEM_TEMPLATES.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    className="w-24 shrink-0 text-left"
                    onClick={() => {
                      const ok = window.confirm(`Replace the current page with ${template.name}? Other pages stay in this resume.`);
                      if (ok) void editor.applyTemplateToPage(template.id);
                    }}
                  >
                    <img src={template.thumbnail} alt="" className="h-28 w-24 rounded-lg border border-[#d6deeb] bg-white object-cover" />
                    <span className="mt-1 block truncate text-[11px] text-zinc-700">{template.name}</span>
                  </button>
                ))}
              </div>
            ) : null}
            {tool === "text" ? (
              <button type="button" onClick={editor.addTextBox} className="inline-flex h-11 items-center rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white">
                Add text
              </button>
            ) : null}
            {tool === "shapes" ? (
              <div className="flex flex-wrap gap-1">
                {MOBILE_SHAPE_CHOICES.map((shape) => (
                  <button key={shape.id} type="button" onClick={() => editor.addShape(shape.id)} className="inline-flex h-11 items-center rounded-xl bg-white px-3 text-xs">
                    {shape.label}
                  </button>
                ))}
              </div>
            ) : null}
            {tool === "tables" ? (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2">
                <label className="text-xs text-zinc-600">
                  Rows
                  <input type="number" min={1} max={8} value={tableRows} onChange={(event) => setTableRows(Number(event.target.value) || 1)} className="ml-1 h-11 w-16 rounded-lg border border-zinc-200 px-2" />
                </label>
                <label className="text-xs text-zinc-600">
                  Columns
                  <input type="number" min={1} max={6} value={tableCols} onChange={(event) => setTableCols(Number(event.target.value) || 1)} className="ml-1 h-11 w-16 rounded-lg border border-zinc-200 px-2" />
                </label>
                <button type="button" onClick={() => editor.addTable(tableRows, tableCols)} className="inline-flex h-11 items-center rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white">
                  Insert table
                </button>
              </div>
            ) : null}
            {tool === "frames" ? (
              <div className="flex gap-2">
                <button type="button" onClick={() => editor.addFrame("square")} className="inline-flex h-11 items-center rounded-xl bg-white px-3 text-sm">
                  Square frame
                </button>
                <button type="button" onClick={() => editor.addFrame("circle")} className="inline-flex h-11 items-center rounded-xl bg-white px-3 text-sm">
                  Circle frame
                </button>
              </div>
            ) : null}
            {tool === "upload" ? (
              <div className="rounded-2xl bg-white p-3">
                <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white">
                  Choose photo
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(event) => {
                      const files = Array.from(event.target.files || []);
                      if (files.length) void editor.uploadImages(files);
                      event.target.value = "";
                    }}
                  />
                </label>
                <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                  Upload uses your photo library. Pasting an image works only when this browser allows it.
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

        {showDock ? (
        <nav
          aria-label="Editor tools"
          className="flex shrink-0 gap-1 overflow-x-auto bg-[#1f1f28] px-2 py-1.5"
          style={{ paddingBottom: "max(0.25rem, env(safe-area-inset-bottom))" }}
        >
          {DOCK.map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTool((current) => (current === item.id ? null : item.id))}
                className={`inline-flex h-14 min-w-16 shrink-0 flex-col items-center justify-center rounded-xl px-2 text-[11px] font-medium ${active ? "bg-violet-600 text-white" : "text-white/75"}`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
        ) : null}
      </div>
      </div>
    </main>
  );
}
