"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlignCenterHorizontal as AlignMiddle,
  AlignCenterVertical as AlignCenter,
  AlignEndHorizontal as AlignBottom,
  AlignEndVertical as AlignRight,
  AlignHorizontalSpaceBetween,
  AlignStartHorizontal as AlignTop,
  AlignStartVertical as AlignLeft,
  AlignVerticalSpaceBetween,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  GripVertical,
  LayoutGrid,
  Plus,
  Redo2,
  Trash2,
  Undo2,
} from "lucide-react";
import { useFabricEditor } from "@/components/editor/useFabricEditor";
import { EditorSidebar } from "@/components/editor/sidebar/EditorSidebar";
import { TextInspectorPanel } from "@/components/editor/TextInspectorPanel";
import { ShapeInspectorPanel } from "@/components/editor/ShapeInspectorPanel";
import { ImageInspectorPanel } from "@/components/editor/ImageInspectorPanel";
import { TableInspectorPanel } from "@/components/editor/TableInspectorPanel";
import { SkillBarInspectorPanel } from "@/components/editor/SkillBarInspectorPanel";
import { StarRatingInspectorPanel } from "@/components/editor/StarRatingInspectorPanel";
import { FloatingSelectionToolbar } from "@/components/editor/FloatingSelectionToolbar";
import { useFloatingToolbarPosition } from "@/components/editor/useFloatingToolbarPosition";
import { toHexColor } from "@/lib/color";
import { doc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { HOME_LOGOS_DARK } from "@/components/home/homeLogoAssets";
import BrandLoadMark from "@/components/brand/BrandLoadMark";
import { endGalleryEditorOpen } from "@/lib/editor/galleryEditorOpen";
import { auth } from "@/lib/firebaseAuth";
import { db } from "@/lib/firebaseData";
import { trackEvent } from "@/lib/analytics";
import {
  dataTransferHasImageFiles,
  extractImageFiles,
  processLocalImageFiles,
} from "@/components/editor/processLocalImageFiles";

const IS_DEV = process.env.NODE_ENV !== "production";
function devLog(...args: unknown[]) {
  if (IS_DEV) globalThis["console"].log(...args);
}
function devWarn(...args: unknown[]) {
  if (IS_DEV) globalThis["console"].warn(...args);
}

/** Recursively removes all keys with value === undefined. */
function sanitizeJSON(value: any): any {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === "number" && !Number.isFinite(value)) return null;
  if (Array.isArray(value)) {
    return value.map(sanitizeJSON).filter((v) => v !== undefined);
  }
  if (value && typeof value === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return value;
    const out: any = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;
      const cleaned = sanitizeJSON(v);
      if (cleaned !== undefined) out[k] = cleaned;
    }
    return out;
  }
  return value;
}

/** Validates and cleans a single Fabric object for save. Returns null to skip. */
function sanitizeFabricObject(obj: any): any | null {
  if (!obj || typeof obj !== "object") return obj;

  // Skip invalid path objects
  if (obj.type === "path" && (!Array.isArray(obj.path) || obj.path.length === 0)) {
    devWarn("[save] Skipping invalid path object");
    return null;
  }

  // Skip image objects without src
  if (String(obj.type || "").toLowerCase() === "image" && !obj.src) {
    devWarn("[save] Skipping image object without src");
    return null;
  }

  // Clone and remove undefined path (common in Fabric image objects)
  const cleaned = { ...obj };
  if (cleaned.path === undefined) delete cleaned.path;

  // Recursively sanitize nested structures
  return sanitizeJSON(cleaned);
}

/** Sanitize pagesData for Firestore. Removes undefined, invalid path/image objects. */
function sanitizeFabricPagesData(pagesData: any[]): any[] {
  if (!Array.isArray(pagesData)) return [];
  return pagesData.map((page) => {
    if (!page || typeof page !== "object") return page;
    const cleanedPage = { ...page };
    if (Array.isArray(cleanedPage.objects)) {
      cleanedPage.objects = cleanedPage.objects
        .map((obj: any) => sanitizeFabricObject(obj))
        .filter((obj: any) => obj != null);
    }
    return sanitizeJSON(cleanedPage);
  });
}

/** Sanitize single-page canvas JSON for Firestore. */
function sanitizeFabricCanvasJson(json: any): any {
  if (!json || typeof json !== "object") return json;
  const cleaned = { ...json };
  if (Array.isArray(cleaned.objects)) {
    cleaned.objects = cleaned.objects
      .map((obj: any) => sanitizeFabricObject(obj))
      .filter((obj: any) => obj != null);
  }
  return sanitizeJSON(cleaned);
}

function stripUndefinedDeep(value: any): any {
  return sanitizeJSON(value);
}

function findUndefinedPaths(value: any, prefix: string[] = []): string[] {
  if (value === undefined) return [prefix.join(".") || "(root)"];
  if (Array.isArray(value)) {
    return value.flatMap((v, i) => findUndefinedPaths(v, [...prefix, String(i)]));
  }
  if (value && typeof value === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return [];
    return Object.entries(value).flatMap(([k, v]) =>
      findUndefinedPaths(v, [...prefix, k])
    );
  }
  return [];
}

function isAbortError(err: any) {
  const name = err?.name || "";
  const msg = typeof err?.message === "string" ? err.message : "";
  return name === "AbortError" || msg.toLowerCase().includes("aborted");
}

function makeThumbnailFromCanvasEl(canvasEl: HTMLCanvasElement, maxW = 360): string | null {
  try {
    const w = canvasEl.width || 1;
    const h = canvasEl.height || 1;

    const scale = Math.min(1, maxW / w);
    const outW = Math.max(1, Math.round(w * scale));
    const outH = Math.max(1, Math.round(h * scale));

    const out = document.createElement("canvas");
    out.width = outW;
    out.height = outH;

    const ctx = out.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(canvasEl, 0, 0, outW, outH);

    return out.toDataURL("image/png");
  } catch {
    return null;
  }
}

type EditorShellProps =
  | { variant: "new"; templateId?: never; docId?: never }
  | { variant: "template"; templateId: string; docId?: never }
  | { variant: "doc"; docId: string; templateId?: never };

const PAGE_HEADER_HEIGHT = 48;
const PAGE_GAP = 48;
const TOP_EDITOR_OFFSET = 88;
const PAGE_REVEAL_OFFSET = 16;
const PINCH_WHEEL_SENSITIVITY = 0.006;
const PINCH_MAX_DELTA = 80;
const PINCH_WHEEL_DEAD_ZONE = 0.75;
function getInitials(name: string | null | undefined): string {
  if (!name || typeof name !== "string") return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

const AVATAR_COLORS = [
  "bg-indigo-500",
  "bg-violet-500",
  "bg-purple-500",
  "bg-fuchsia-500",
  "bg-pink-500",
  "bg-rose-500",
  "bg-teal-500",
  "bg-cyan-500",
] as const;
function getAvatarColor(name: string | null | undefined): string {
  if (!name) return AVATAR_COLORS[0];
  let n = 0;
  for (let i = 0; i < name.length; i++) n = (n << 5) - n + name.charCodeAt(i);
  return AVATAR_COLORS[Math.abs(n) % AVATAR_COLORS.length];
}

export default function EditorShell({
  templateId,
  docId,
  variant,
}: EditorShellProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const pinchZoomRafRef = useRef<number | null>(null);
  const pinchZoomFactorRef = useRef(1);
  const pinchZoomBaseRef = useRef<number | null>(null);

  const [filename, setFilename] = useState("Untitled Resume");
  const [isDownloadOpen, setIsDownloadOpen] = useState(false);
  const [isAdOpen, setIsAdOpen] = useState(false);
  const [pendingExport, setPendingExport] = useState<
    null | { format: "pdf" | "png"; pages: number[] }
  >(null);
  const [selectedDownloadFormat, setSelectedDownloadFormat] = useState<"pdf" | "png">(
    "pdf"
  );
  const [selectedPages, setSelectedPages] = useState<number[]>([0]); // 0-based page indexes
  const [tool, setTool] = useState<
    "select" | "text" | "shape" | "line" | "image" | "imageFrameSquare" | "imageFrameCircle" | "templates"
  >("select");
  const [showFrameDeleteModal, setShowFrameDeleteModal] = useState(false);
  const [showPageGrid, setShowPageGrid] = useState(false);
  const [isDragOverViewport, setIsDragOverViewport] = useState(false);
  const dragDepthRef = useRef(0);

  const [resumeId, setResumeId] = useState<string | null>(null);
  const [resumeCreatedAt, setResumeCreatedAt] = useState<any>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [avatarImageError, setAvatarImageError] = useState(false);

  const editorParams =
    variant === "doc"
      ? ({ variant, docId } as const)
      : variant === "template"
        ? ({ variant, templateId } as const)
        : ({ variant: "new" } as const);

  const editor = useFabricEditor(editorParams);

  useEffect(() => {
    if (editor.loadError || editor.isDocDataReady) endGalleryEditorOpen();
  }, [editor.isDocDataReady, editor.loadError]);

  const positionToolBtn =
    "border border-zinc-200 rounded-lg h-9 px-3 flex items-center justify-center gap-2 text-zinc-600 hover:bg-zinc-100 hover:shadow-sm active:scale-[0.97] transition-transform";
  const iconSize = 16;

  useEffect(() => {
    setAvatarImageError(false);
  }, [auth.currentUser?.photoURL]);

  useEffect(() => {
    if (editor?.docTitle) setFilename(editor.docTitle);
  }, [editor?.docTitle]);

  useEffect(() => {
    const el = editor.viewportRef?.current as HTMLDivElement | null;
    if (!el) return;

    requestAnimationFrame(() => {
      el.scrollTop = 0;
      el.scrollLeft = 0;
    });
  }, []);

  useEffect(() => {
    if (!saveNotice) return;
    const id = window.setTimeout(() => setSaveNotice(null), 2000);
    return () => window.clearTimeout(id);
  }, [saveNotice]);

  useEffect(() => {
    if (editor?.docId) setResumeId(editor.docId);
    if (editor?.docCreatedAt) setResumeCreatedAt(editor.docCreatedAt);
  }, [editor?.docId, editor?.docCreatedAt]);

  const autosaveStatus = editor.autosaveStatus;

  useEffect(() => {
    const preventWindowFileDrop = (e: DragEvent) => {
      if (!dataTransferHasImageFiles(e.dataTransfer)) return;
      e.preventDefault();
    };
    window.addEventListener("dragover", preventWindowFileDrop);
    window.addEventListener("drop", preventWindowFileDrop);
    return () => {
      window.removeEventListener("dragover", preventWindowFileDrop);
      window.removeEventListener("drop", preventWindowFileDrop);
    };
  }, []);

  const handleViewportDragEnter = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!dataTransferHasImageFiles(e.dataTransfer)) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDragOverViewport(true);
  }, []);

  const handleViewportDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!dataTransferHasImageFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (!isDragOverViewport) setIsDragOverViewport(true);
  }, [isDragOverViewport]);

  const handleViewportDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!dataTransferHasImageFiles(e.dataTransfer)) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragOverViewport(false);
    }
  }, []);

  const handleViewportDrop = useCallback(
    async (e: React.DragEvent<HTMLDivElement>) => {
      if (!dataTransferHasImageFiles(e.dataTransfer)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDragOverViewport(false);

      const files = extractImageFiles(e.dataTransfer.files || []);
      if (!files.length) return;

      const uid = auth.currentUser?.uid;
      if (!uid) {
        console.warn("[editor-drop] user session not ready; ignoring dropped files");
        return;
      }

      await processLocalImageFiles({
        files,
        uid,
        docId: String(editor?.docId || "draft"),
        addImageFromUrl: editor?.addImageFromUrl,
      });
    },
    [editor?.addImageFromUrl, editor?.docId]
  );

  const handleAdComplete = useCallback(() => {
    if (!pendingExport) {
      setIsAdOpen(false);
      return;
    }
    const { format, pages } = pendingExport;
    setPendingExport(null);
    setIsAdOpen(false);
    const exported =
      format === "pdf" ? editor?.exportPDF?.(pages) === true : editor?.exportPNG?.(pages) === true;
    if (exported) {
      trackEvent("export_success", { format, flow: "resume_editor" });
    }
  }, [editor, pendingExport]);

  const rawZoomPercent =
    editor?.getZoomPercent?.() ?? Math.round((editor?.zoom ?? 1) * 100);
  const zoomPercent = Number.isFinite(rawZoomPercent) ? rawZoomPercent : 100;

  const pageSizePx = editor.getPageSizePx();
  const zoom = zoomPercent / 100;
  const displayW = Math.round(pageSizePx.w * zoom);
  const displayH = Math.round(pageSizePx.h * zoom);
  const [customUnit, setCustomUnit] = useState<"mm" | "cm" | "in" | "px" | "pt">("mm");
  const [customWidth, setCustomWidth] = useState("");
  const [customHeight, setCustomHeight] = useState("");

  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [editingLayerValue, setEditingLayerValue] = useState("");
  const [dragLayerIndex, setDragLayerIndex] = useState<number | null>(null);

  type InspectorSectionId = "page" | "position" | "layers";
  const [openSection, setOpenSection] = useState<InspectorSectionId | null>(null);

  const { position: toolbarPosition } = useFloatingToolbarPosition(
    editor.hasSelection,
    editor.getCanvas,
    editor.viewportRef as React.RefObject<HTMLDivElement | null>,
    editor.zoom ?? 1
  );

  const handleFloatingGroup = useCallback(() => {
    editor.groupSelected?.();
  }, [editor.groupSelected]);

  const handleFloatingUngroup = useCallback(() => {
    editor.ungroupSelected?.();
  }, [editor.ungroupSelected]);

  const handleFloatingDuplicate = useCallback(async () => {
    await editor.copy();
    await editor.paste();
  }, [editor.copy, editor.paste]);

  const handleFloatingDelete = useCallback(() => {
    editor.deleteSelected();
  }, [editor.deleteSelected]);

  const handleFloatingMore = useCallback(() => {
    devLog("More options");
  }, []);

  const pageRefs = useRef(new Map<string, HTMLDivElement>());

  const setPageRef = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) pageRefs.current.set(id, el);
    else pageRefs.current.delete(id);
  }, []);

  const canvasRefCallbacks = useRef(
    new Map<string, (el: HTMLCanvasElement | null) => void>()
  );

  const getCanvasRef = useCallback(
    (pageId: string) => {
      if (!canvasRefCallbacks.current.has(pageId)) {
        canvasRefCallbacks.current.set(pageId, (el: HTMLCanvasElement | null) => {
          editor.attachCanvasEl(pageId, el);
        });
      }
      return canvasRefCallbacks.current.get(pageId)!;
    },
    [editor]
  );

  const scrollToPage = useCallback(
    (pageId: string) => {
      const viewportEl = editor.viewportRef?.current as HTMLDivElement | null;
      const pageEl = pageRefs.current?.get?.(pageId) ?? null;
      if (!viewportEl || !pageEl) return;

      const viewportRect = viewportEl.getBoundingClientRect();
      const pageRect = pageEl.getBoundingClientRect();

      const relativeTop = pageRect.top - viewportRect.top;
      const rawTargetTop =
        viewportEl.scrollTop +
        relativeTop -
        TOP_EDITOR_OFFSET -
        PAGE_REVEAL_OFFSET;
      const targetTop = Math.max(0, rawTargetTop);

      if (process.env.NODE_ENV !== "production") {
        devLog("[scrollToPage]", { pageId, targetTop });
      }

      viewportEl.scrollTo({
        top: targetTop,
        behavior: "smooth",
      });
    },
    [editor]
  );

  const toPx = useCallback((value: number, unit: typeof customUnit) => {
    if (!Number.isFinite(value)) return 0;
    switch (unit) {
      case "mm":
        return (value / 25.4) * 96;
      case "cm":
        return (value / 2.54) * 96;
      case "in":
        return value * 96;
      case "pt":
        return (value / 72) * 96;
      case "px":
      default:
        return value;
    }
  }, []);

  const fromPx = useCallback((value: number, unit: typeof customUnit) => {
    if (!Number.isFinite(value)) return 0;
    switch (unit) {
      case "mm":
        return (value / 96) * 25.4;
      case "cm":
        return (value / 96) * 2.54;
      case "in":
        return value / 96;
      case "pt":
        return (value / 96) * 72;
      case "px":
      default:
        return value;
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const tag = (t as any)?.tagName;
      if (
        t?.closest?.('[data-layer-rename="1"]') ||
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        (t as any)?.isContentEditable
      ) {
        return;
      }
      const isMac = navigator.platform.toLowerCase().includes("mac");
      const mod = isMac ? e.metaKey : e.ctrlKey;

      if (editor.imageProps?.isCropping) {
        if (e.key === "Enter") {
          e.preventDefault();
          editor.applyImageCrop?.();
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          editor.cancelImageCrop?.();
          return;
        }
        return;
      }

      if (!mod) {
        const step = e.shiftKey ? 10 : 1;
        let dx = 0;
        let dy = 0;
        if (e.key === "ArrowLeft") dx = -step;
        else if (e.key === "ArrowRight") dx = step;
        else if (e.key === "ArrowUp") dy = -step;
        else if (e.key === "ArrowDown") dy = step;

        if (dx !== 0 || dy !== 0) {
          const moved = editor.nudgeSelected?.(dx, dy) ?? false;
          if (moved) {
            e.preventDefault();
            return;
          }
        }
      }

      if ((e.key === "Delete" || e.key === "Backspace") && !mod) {
        e.preventDefault();
        if (editor.isImageFrameSelected?.()) {
          setShowFrameDeleteModal(true);
        } else {
          editor.deleteSelected();
        }
      }

      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        editor.undo();
      }

      if (mod && e.key.toLowerCase() === "z" && e.shiftKey) {
        e.preventDefault();
        editor.redo();
      }

      if (mod && e.key.toLowerCase() === "c") {
        e.preventDefault();
        editor.copy();
      }

      if (mod && e.key.toLowerCase() === "v") {
        e.preventDefault();
        editor.paste();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editor]);

  useEffect(() => {
    if (!editor?.setViewportEl) return;
    editor.setViewportEl(editor.viewportRef?.current ?? null);
    return () => editor.setViewportEl?.(null);
  }, [editor.setViewportEl, editor.viewportRef]);

  useEffect(() => {
    const el = editor.viewportRef?.current ?? canvasWrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      // Trackpad pinch emits wheel+ctrlKey on macOS browsers.
      if (!e.ctrlKey) return;
      e.preventDefault();
      if (!Number.isFinite(e.deltaY)) return;
      if (Math.abs(e.deltaY) < PINCH_WHEEL_DEAD_ZONE) return;
      const clampedDelta = Math.max(
        -PINCH_MAX_DELTA,
        Math.min(PINCH_MAX_DELTA, e.deltaY)
      );
      const eventZoomFactor = Math.exp(-clampedDelta * PINCH_WHEEL_SENSITIVITY);
      if (!Number.isFinite(eventZoomFactor) || eventZoomFactor <= 0) return;

      if (pinchZoomBaseRef.current == null) {
        pinchZoomBaseRef.current = editor.getZoom?.() ?? editor.zoom ?? 1;
      }
      pinchZoomFactorRef.current *= eventZoomFactor;

      if (pinchZoomRafRef.current != null) return;
      pinchZoomRafRef.current = window.requestAnimationFrame(() => {
        pinchZoomRafRef.current = null;
        const baseZoom = pinchZoomBaseRef.current ?? (editor.getZoom?.() ?? editor.zoom ?? 1);
        const factor = pinchZoomFactorRef.current;
        pinchZoomBaseRef.current = null;
        pinchZoomFactorRef.current = 1;
        editor.setManualZooming?.(true);
        editor.setZoom?.(baseZoom * factor);
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      if (pinchZoomRafRef.current != null) {
        window.cancelAnimationFrame(pinchZoomRafRef.current);
        pinchZoomRafRef.current = null;
      }
      pinchZoomBaseRef.current = null;
      pinchZoomFactorRef.current = 1;
    };
  }, [
    editor.viewportRef,
    editor.getZoom,
    editor.setManualZooming,
    editor.setZoom,
    editor.zoom,
  ]);

  useEffect(() => {
    if (editor.pageSize === "Custom") return;
    const w = fromPx(pageSizePx.w, customUnit);
    const h = fromPx(pageSizePx.h, customUnit);
    setCustomWidth(w.toFixed(2).replace(/\.00$/, ""));
    setCustomHeight(h.toFixed(2).replace(/\.00$/, ""));
  }, [customUnit, editor.pageSize, pageSizePx.h, pageSizePx.w, fromPx]);

  useEffect(() => {
    if (editor.pageSize !== "Custom") return;
    const id = window.setTimeout(() => {
      const w = Number(customWidth);
      const h = Number(customHeight);
      if (!Number.isFinite(w) || !Number.isFinite(h)) return;
      const wPx = toPx(w, customUnit);
      const hPx = toPx(h, customUnit);
      if (wPx > 0 && hPx > 0) editor.setPageSizePx(wPx, hPx);
    }, 200);
    return () => window.clearTimeout(id);
  }, [customHeight, customUnit, customWidth, editor, toPx]);

  const toolButtonBase =
    "h-11 w-11 rounded-xl border shadow-sm flex items-center justify-center transition-all duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400";
  const toolButtonActive =
    "bg-indigo-50 border-indigo-300 text-indigo-700 shadow-md";
  const toolButtonIdle =
    "bg-white border-zinc-200 text-zinc-700 hover:-translate-y-0.5 hover:shadow-md hover:border-zinc-300";

  if (!editor.isDocDataReady) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-[#ebecf0]">
        {editor.loadError ? (
          <div className="max-w-sm px-6 text-center">
            <p className="text-sm text-amber-700">{editor.loadError}</p>
          </div>
        ) : (
          <BrandLoadMark label="Opening resume" />
        )}
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col">
      {/* Top Bar — LidoJS style */}
      <div className="h-[56px] shrink-0 sticky top-0 z-50 flex items-center justify-between px-6 bg-[#1f1f28] text-white">
        <div className="flex min-w-0 flex-1 items-center pl-0">
          <Link
            href="/"
            className="relative block h-9 w-[min(100%,220px)] shrink-0 sm:h-10 sm:w-[min(100%,260px)]"
          >
            <Image
              src={HOME_LOGOS_DARK.header}
              alt="StudiosisLab — home"
              fill
              className="object-contain object-left"
              sizes="260px"
              priority
            />
          </Link>
        </div>

        <input
          value={filename}
          onChange={(e) => setFilename(e.target.value)}
          placeholder="Untitled Resume"
          className="bg-transparent text-center text-sm font-medium outline-none border-none text-white placeholder:text-white/60 w-64 max-w-[40vw] flex-shrink-0"
          aria-label="Document name"
        />

        <div className="flex flex-1 items-center justify-end gap-2">
          <button
            type="button"
            onClick={editor.undo}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition text-white"
            title="Undo"
            aria-label="Undo"
          >
            <Undo2 size={18} />
          </button>
          <button
            type="button"
            onClick={editor.redo}
            className={`w-9 h-9 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition text-white ${(editor as any).canRedo === false ? "opacity-40 pointer-events-none" : ""}`}
            title="Redo"
            aria-label="Redo"
          >
            <Redo2 size={18} />
          </button>

          {autosaveStatus && (
            <span className="text-xs text-white/70 min-w-[4rem]">
              {autosaveStatus === "saving"
                ? "Saving..."
                : autosaveStatus === "syncing"
                  ? "Syncing..."
                  : autosaveStatus === "offlinePending"
                    ? "Offline changes pending"
                    : "All changes saved"}
            </span>
          )}

          {(() => {
            const user = auth.currentUser;
            const name = user?.displayName ?? user?.email ?? null;
            const initials = getInitials(name);
            const usePhoto = Boolean(user?.photoURL && !avatarImageError);
            const avatarBg = usePhoto ? "" : getAvatarColor(name);
            return (
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center font-semibold text-sm text-white flex-shrink-0 overflow-hidden ${avatarBg}`}
                title={name ?? "User"}
              >
                {usePhoto ? (
                  <img
                    src={user?.photoURL ?? ""}
                    alt=""
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                      setAvatarImageError(true);
                    }}
                  />
                ) : (
                  initials
                )}
              </div>
            );
          })()}

          <button
            type="button"
            onClick={() => setIsDownloadOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-md bg-white text-black font-medium hover:bg-gray-200 transition"
          >
            <Download size={18} />
            Download
          </button>
        </div>
      </div>

      {/* Save button + logic kept but hidden from main toolbar; trigger save from elsewhere if needed */}
      {false && (
        <button
          onClick={async () => {
                let saved = false;
                let rawPayload: Record<string, any> | null = null;

                try {
                  const u = auth.currentUser;
                  if (!u) {
                    alert("Please log in to save");
                    return;
                  }

                  const safeName = (filename || "Untitled").trim() || "Untitled";
                  const existingId = resumeId ?? editor.docId ?? null;

                  const newDocId =
                    existingId ||
                    (typeof crypto !== "undefined" && "randomUUID" in crypto
                      ? crypto.randomUUID()
                      : String(Date.now()));

                  const rawPagesData = editor.getPagesJsonForSave?.();
                  const hasMultiplePages = Array.isArray(rawPagesData) && rawPagesData.length > 1;
                  const rawJson = hasMultiplePages ? null : editor.getCanvasJson?.();
                  if (!rawPagesData && !rawJson) {
                    alert("Canvas not ready");
                    return;
                  }

                  const sanitizedPagesData = hasMultiplePages
                    ? sanitizeFabricPagesData(rawPagesData)
                    : null;
                  const sanitizedJson = !hasMultiplePages && rawJson
                    ? sanitizeFabricCanvasJson(rawJson)
                    : null;

                  const ref = doc(db, "users", u.uid, "resume_docs", newDocId);
                  const sourceTemplateId = templateId ?? "blank";

                  const zoomBeforeSave = editor.getZoom?.() ?? editor.zoom ?? 1;
                  devLog("[save] zoom before save:", zoomBeforeSave);

                  rawPayload = {
                    title: safeName,
                    templateId: sourceTemplateId,
                    sourceTemplateId: sourceTemplateId,
                    pageSize: editor.pageSize ?? "A4",
                    updatedAt: serverTimestamp(),
                    zoom: zoomBeforeSave,
                  };
                  if (hasMultiplePages && sanitizedPagesData) {
                    rawPayload.pagesData = sanitizedPagesData;
                  } else if (sanitizedJson) {
                    rawPayload.canvasJson = JSON.stringify(sanitizedJson);
                  }

                  // ---- THUMBNAIL GENERATION ----
                  try {
                    const fabricCanvas = editor?.getCanvas?.();
                    let canvasEl =
                     (fabricCanvas as any)?.lowerCanvasEl ||
                     (fabricCanvas as any)?.getElement?.() ||
                     undefined;

                    devLog("[thumb] canvas found?", !!canvasEl);

                    // DOM fallback (when hook doesn't expose Fabric canvas)
                    if (!canvasEl) {
                     const activePageId = editor?.pages?.[editor?.activePageIndex || 0]?.id;
                     const selector = activePageId
                       ? `[data-editor-viewport="${activePageId}"] canvas`
                       : `#slb-editor-viewport canvas`;

                     const domCanvas = document.querySelector(selector) as HTMLCanvasElement | null;
                     canvasEl = domCanvas || undefined;

                     devLog("[thumb] DOM canvas found?", !!canvasEl, "selector:", selector);
                    } 

                   if (canvasEl) {
                     const thumb = makeThumbnailFromCanvasEl(canvasEl, 360);
                     if (thumb) {
                      rawPayload.thumbnail = thumb;
                      devLog("Thumbnail generated ✅");
                     } else {
                      devWarn("Thumbnail generation returned null");
                     }
                   } else {
                     devWarn("No canvas element found for thumbnail");
                   }
                  } catch (e) {
                    devWarn("Thumbnail generation failed", e);
                  }

                  const isNewDoc = !existingId;
                  if (isNewDoc && !resumeCreatedAt) {
                    rawPayload.createdAt = serverTimestamp();
                  }

                  // =========================
                  // THUMBNAIL (store in Firestore)
                  // =========================
                  let thumbDataUrl: string | undefined;

                  try {
                    // Try a few possible places depending on your hook implementation
                    const anyEditor = editor as any;
                    const c =
                      anyEditor?.canvas ||
                      anyEditor?.fabricCanvas ||
                      anyEditor?.canvases?.[anyEditor?.activePageIndex ?? 0] ||
                      anyEditor?.pages?.[anyEditor?.activePageIndex ?? 0]?.canvas;

                    devLog("[thumb] canvas found?", !!c);
                    devLog("[thumb] has toDataURL?", typeof c?.toDataURL);

                    if (c?.toDataURL) {
                      // 0.25 = small preview. Increase if you want clearer thumbs.
                      thumbDataUrl = c.toDataURL({ format: "png", multiplier: 0.25 });
                    }
                  } catch (e) {
                    devWarn("Thumbnail export failed", e);
                  }

                  if (thumbDataUrl) {
                    rawPayload.thumbnail = thumbDataUrl; // this is the field you should render on /resume
                    devLog("[thumb] length", thumbDataUrl.length);
                  } else {
                    devLog("[thumb] NO thumbnail created");
                  }
                  // =========================

                  const payload = stripUndefinedDeep(rawPayload);

                  const undefinedPaths = findUndefinedPaths(payload);
                  if (undefinedPaths.length > 0) {
                    console.error("[save] Aborting: payload still has undefined after sanitization:", undefinedPaths);
                    setSaveNotice("Save failed: corrupted data");
                    return;
                  }

                  devLog("SAVE uid", u.uid);
                  devLog("SAVE path", ref.path);
                  if (process.env.NODE_ENV === "development") {
                    devLog("[save] payload keys", Object.keys(payload || {}));
                  }

                  await setDoc(ref, payload, { merge: true });

                  saved = true;
                  setResumeId(newDocId);
                  setSaveNotice("Saved");

                  const zoomAfterSave = editor.getZoom?.() ?? editor.zoom ?? 1;
                  devLog("[save] zoom after save:", zoomAfterSave);

                  if (!existingId) {
                    router.replace(`/editor/doc/${newDocId}`);
                  }
                } catch (err: any) {
                  if (IS_DEV) {
                    console.error("[save] Failed:", err?.name, err?.message, err);
                  } else {
                    console.error("[save] Failed:", err?.name, err?.message);
                  }

                  if (isAbortError(err)) {
                    setSaveNotice(saved ? "Saved" : "Save interrupted (aborted)");
                    return;
                  }

                  const message = typeof err?.message === "string" ? err.message : "";
                  if (message.toLowerCase().includes("insufficient permissions")) {
                    setSaveNotice("No permission to save (check Firestore rules)");
                  } else {
                    setSaveNotice("Save interrupted");
                  }

                  if (message.toLowerCase().includes("unsupported field value: undefined")) {
                    const paths = rawPayload ? findUndefinedPaths(rawPayload) : [];
                    devLog("[save] undefined paths", paths);
                  }
                }
              }}
              className="rounded border px-3 py-1 text-sm"
            >
              Save
            </button>
      )}

      {editor.loadError && (
        <div className="border-b bg-amber-50 px-4 py-2 text-sm text-amber-900">
          {editor.loadError}
        </div>
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left sidebar: icon strip + expandable panels (Canva/LidoJS style) */}
        <div className="relative z-20">
          <EditorSidebar editor={editor} />
        </div>

        {/* Center Canvas */}
        <div className="flex-1 min-h-0 min-w-0 flex flex-col" ref={canvasWrapRef}>
          <div
            ref={editor.viewportRef}
            id="slb-editor-viewport"
            className="relative flex-1 min-h-0 overflow-y-auto overflow-x-auto bg-[#ebecf0] flex flex-col"
            onDragEnter={handleViewportDragEnter}
            onDragOver={handleViewportDragOver}
            onDragLeave={handleViewportDragLeave}
            onDrop={handleViewportDrop}
          >
            {isDragOverViewport && (
              <div className="absolute inset-0 z-50 pointer-events-none flex items-center justify-center bg-indigo-500/10 border-2 border-dashed border-indigo-400">
                <div className="rounded-lg bg-white/90 px-4 py-2 text-sm font-medium text-zinc-800 shadow-sm">
                  Drop images here
                </div>
              </div>
            )}
            <FloatingSelectionToolbar
              visible={editor.hasSelection && !editor.isRotatingObject}
              position={toolbarPosition}
              isMultipleSelection={!!editor.canGroup}
              canGroup={!!editor.canGroup}
              onGroup={handleFloatingGroup}
              canUngroupSelection={!!editor.canUngroup}
              canUngroup={!!editor.canUngroup}
              onUngroup={handleFloatingUngroup}
              canDelete={!!editor.canDelete}
              onDuplicate={handleFloatingDuplicate}
              onDelete={handleFloatingDelete}
              onMore={handleFloatingMore}
            />
            {showPageGrid && (
              <div className="absolute top-0 left-0 right-0 bottom-16 bg-white z-40 overflow-auto p-6">
                <div className="grid grid-cols-2 gap-6 justify-center">
                  {editor.pages.map((page, idx) => (
                    <div
                      key={page.id}
                      className="bg-white border rounded shadow-sm hover:shadow-md flex flex-col items-center"
                    >
                      <div
                        className="text-sm text-zinc-600 py-2"
                        onClick={() => {
                          editor.setActivePageIndex(idx);
                          setShowPageGrid(false);
                        }}
                      >
                        Page {idx + 1}
                      </div>

                      <div
                        className="bg-white border"
                        style={{
                          width: pageSizePx.w * 0.55,
                          height: pageSizePx.h * 0.55,
                        }}
                      />

                      <div className="flex justify-center gap-2 pb-2 pt-1">
                        <button
                          type="button"
                          className="text-xs bg-white border rounded px-2 py-1 hover:bg-zinc-100"
                          onClick={(e) => {
                            e.stopPropagation();
                            editor.duplicatePage(idx);
                          }}
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          className="text-xs bg-white border rounded px-2 py-1 hover:bg-red-50 text-red-600 disabled:opacity-50 disabled:cursor-not-allowed"
                          onClick={(e) => {
                            e.stopPropagation();
                            editor.deletePage(idx);
                          }}
                          disabled={editor.pages.length <= 1}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="editor-viewport mx-auto flex w-max min-w-full flex-col items-center py-6">
              {editor.pages.map((page, idx) => {
                const isActive = editor.activePageIndex === idx;
                return (
                  <div
                    key={page.id}
                    ref={(el) => setPageRef(page.id, el)}
                    className="page-shell flex flex-col items-center w-full cursor-pointer"
                    style={{
                      scrollMarginTop: `${TOP_EDITOR_OFFSET + PAGE_REVEAL_OFFSET}px`,
                    }}
                    onClick={() => editor.setActivePageIndex(idx)}
                  >
                    <div
                      className="page-frame flex flex-col bg-transparent shadow-none"
                      style={{
                        width: displayW,
                        height: displayH + PAGE_HEADER_HEIGHT,
                      }}
                    >
                      <div
                        className="page-header flex items-center justify-between px-3 text-sm text-zinc-800 bg-transparent border-b border-zinc-300/40"
                        style={{ height: PAGE_HEADER_HEIGHT }}
                      >
                        <div className="font-medium">Page {idx + 1}</div>
                        <div className="flex items-center gap-2">
                          <button
                            className="p-1 hover:bg-zinc-200 rounded"
                            title="Move Page Up"
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              editor.movePageUp(idx);
                            }}
                          >
                            <ChevronUp size={16} />
                          </button>
                          <button
                            className="p-1 hover:bg-zinc-200 rounded"
                            title="Move Page Down"
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              editor.movePageDown(idx);
                            }}
                          >
                            <ChevronDown size={16} />
                          </button>
                          <button
                            className="p-1 hover:bg-zinc-200 rounded"
                            title="Duplicate Page"
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const newId = editor.duplicatePage(idx);
                              if (newId) {
                                requestAnimationFrame(() => {
                                  requestAnimationFrame(() => {
                                    scrollToPage(newId);
                                  });
                                });
                              }
                            }}
                          >
                            <Copy size={16} />
                          </button>
                          <button
                            className="p-1 hover:bg-zinc-200 rounded disabled:opacity-50 disabled:cursor-not-allowed"
                            title="Delete Page"
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              editor.deletePage(idx);
                            }}
                            disabled={editor.pages.length <= 1}
                          >
                            <Trash2 size={16} />
                          </button>
                          <button
                            type="button"
                            className="p-1 hover:bg-zinc-200 rounded"
                            title="Add Page"
                            onPointerDown={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const newId = editor.addPageAfter(idx);
                              if (newId) {
                                requestAnimationFrame(() => {
                                  requestAnimationFrame(() => {
                                    scrollToPage(newId);
                                  });
                                });
                              }
                            }}
                          >
                            <Plus size={16} />
                          </button>
                        </div>
                      </div>
                      <div
                        className={`page-canvas relative z-10 overflow-hidden box-border bg-white shadow-sm transition-colors duration-150 ${
                          isActive
                            ? "ring-2 ring-blue-500"
                            : "ring-1 ring-transparent hover:ring-blue-400"
                        }`}
                        style={{
                          width: displayW,
                          height: displayH,
                        }}
                      >
                        <div
                          data-editor-viewport={page.id}
                          className="canvas-container relative w-full h-full overflow-hidden"
                        style={{ width: "100%", height: "100%" }}
                        >
                          <canvas
                            ref={getCanvasRef(page.id)}
                            className="block"
                            style={{ width: "100%", height: "100%" }}
                          />
                        </div>
                      </div>
                    </div>
                    <div style={{ height: PAGE_GAP }} />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom toolbar */}
          <div className="editor-bottom-toolbar">
            <div className="h-[56px] flex items-center justify-between px-4 bg-white shadow-[0_-2px_10px_rgba(0,0,0,0.06)] rounded-t-xl relative z-10">
              <span className="text-sm text-zinc-600">
                Page {editor.activePageIndex + 1} / {editor.pages.length || 1}
              </span>

              <div className="flex items-center">
                <input
                  type="range"
                  min={20}
                  max={200}
                  value={zoomPercent}
                  onChange={(e) => {
                    const next = Number(e.target.value) || 100;
                    editor.setManualZooming(true);
                    if (editor?.setZoomPercent) editor.setZoomPercent(next);
                    else if (editor?.setZoom) editor.setZoom(next / 100);
                  }}
                  className="w-48"
                />
                <span className="text-sm text-zinc-600 ml-2">
                  {zoomPercent}%
                </span>
              </div>

              <button
                type="button"
                className="p-2 hover:bg-zinc-200 rounded"
                title="Page Grid"
                onClick={() => setShowPageGrid(!showPageGrid)}
              >
                <LayoutGrid size={18} />
              </button>
            </div>
          </div>
        </div>

        
        {/* Right Panel */}
        <aside className="w-[300px] shrink-0 h-full overflow-y-auto bg-transparent p-4 space-y-4 relative z-20">
          {editor.selectionType === "text" && (
            <TextInspectorPanel
              textProps={editor.textProps}
              setTextProp={editor.setTextProp}
              updateActiveObject={editor.updateActiveObject}
              toggleUppercase={editor.toggleUppercase}
              toggleBulletList={editor.toggleBulletList}
              toggleNumberedList={editor.toggleNumberedList}
            />
          )}
          {(editor.selectionType === "shape" ||
            ["rect", "circle", "triangle", "polygon", "ellipse", "line"].includes(editor.activeObjectType ?? "")) && (
            <ShapeInspectorPanel
              shapeProps={editor.shapeProps}
              activeObjectSnapshot={editor.activeObjectSnapshot}
              setShapeProp={editor.setShapeProp}
              updateActiveObject={editor.updateActiveObject}
            />
          )}
          {(editor.selectionType === "image" || editor.activeObjectType === "image") && (
            <ImageInspectorPanel
              imageProps={editor.imageProps}
              activeObjectSnapshot={editor.activeObjectSnapshot}
              updateActiveObject={editor.updateActiveObject}
              updateActiveObjectLive={editor.updateActiveObjectLive}
              commitActiveObjectUpdate={editor.commitActiveObjectUpdate}
              updateImageAdjustments={editor.updateImageAdjustments}
              resetImageAdjustments={editor.resetImageAdjustments}
              beginImageCrop={editor.beginImageCrop}
              applyImageCrop={editor.applyImageCrop}
              cancelImageCrop={editor.cancelImageCrop}
            />
          )}
          {editor.selectionType === "table" && (
            <TableInspectorPanel
              tableProps={editor.tableProps}
              setTableProp={editor.setTableProp}
            />
          )}
          {editor.selectionType === "skillBar" && (
            <SkillBarInspectorPanel
              skillBarProps={editor.skillBarProps}
              onPreviewValue={editor.previewSkillBarValue}
              onDone={editor.commitSkillBarValue}
              onCancel={editor.cancelSkillBarEdit}
            />
          )}
          {editor.selectionType === "starRating" && (
            <StarRatingInspectorPanel
              starRatingProps={editor.starRatingProps}
              onPreviewValue={editor.previewStarRatingValue}
              onDone={editor.commitStarRatingValue}
              onCancel={editor.cancelStarRatingEdit}
            />
          )}
          <div className="rounded-2xl bg-white border border-[#d6deeb] shadow-[0_6px_14px_rgba(30,64,175,0.08)] transition-shadow transition-colors duration-200 hover:shadow-lg hover:border-slate-400">
            {/* Grid row */}
            <div className="px-4 py-3 flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={editor.gridEnabled}
                  onChange={(e) => {
                    editor.setGridEnabled(e.target.checked);
                    editor.applyGrid(e.target.checked);
                  }}
                />
                <span>Grid</span>
              </label>
            </div>

            <div className="border-t border-zinc-200 opacity-60" />

            {/* Page section header */}
            <button
              type="button"
              onClick={() =>
                setOpenSection((prev) => (prev === "page" ? null : "page"))
              }
              className="w-full flex items-center justify-between px-4 py-3 text-sm"
            >
              <span className="font-medium text-zinc-700">Page</span>
              <ChevronDown
                size={14}
                className={
                  openSection === "page"
                    ? "transform rotate-180 transition-transform"
                    : "transition-transform"
                }
              />
            </button>

            {openSection === "page" && (
              <div className="px-4 pb-3 space-y-3">
                <select
                  className="w-full rounded border px-2 py-1 text-sm"
                  value={editor.pageSize}
                  onChange={(e) =>
                    editor.setPageSize(e.target.value as typeof editor.pageSize)
                  }
                >
                  <option value="A4">A4</option>
                  <option value="Letter">Letter</option>
                </select>

                <div>
                  <div className="text-xs text-zinc-500 mb-1">Page Color</div>
                  <input
                    type="color"
                    value={editor.bgColor || "#ffffff"}
                    onChange={(e) => editor.setPageBackground(e.target.value)}
                    className="w-full h-10 rounded border"
                  />
                </div>
              </div>
            )}

            <div className="border-t border-zinc-200 opacity-60" />

            {/* Position section header */}
            <button
              type="button"
              onClick={() =>
                setOpenSection((prev) =>
                  prev === "position" ? null : "position",
                )
              }
              className="w-full flex items-center justify-between px-4 py-3 text-sm"
            >
              <span className="font-medium text-zinc-700">Position</span>
              <ChevronDown
                size={14}
                className={
                  openSection === "position"
                    ? "transform rotate-180 transition-transform"
                    : "transition-transform"
                }
              />
            </button>

            {openSection === "position" && (
              <div className="px-4 pb-3 space-y-3">
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-zinc-500 mb-2">
                    Align Elements
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      title="Align left"
                      onClick={() => editor.alignSelected?.("left")}
                      className={positionToolBtn}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <AlignLeft size={iconSize} strokeWidth={1.75} />
                        <span className="text-xs font-medium">Left</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      title="Align center horizontally"
                      onClick={() => editor.alignSelected?.("centerX")}
                      className={positionToolBtn}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <AlignCenter size={iconSize} strokeWidth={1.75} />
                        <span className="text-xs font-medium">Center</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      title="Align right"
                      onClick={() => editor.alignSelected?.("right")}
                      className={positionToolBtn}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <AlignRight size={iconSize} strokeWidth={1.75} />
                        <span className="text-xs font-medium">Right</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      title="Align top"
                      onClick={() => editor.alignSelected?.("top")}
                      className={positionToolBtn}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <AlignTop size={iconSize} strokeWidth={1.75} />
                        <span className="text-xs font-medium">Top</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      title="Align middle"
                      onClick={() => editor.alignSelected?.("middle")}
                      className={positionToolBtn}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <AlignMiddle size={iconSize} strokeWidth={1.75} />
                        <span className="text-xs font-medium">Middle</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      title="Align bottom"
                      onClick={() => editor.alignSelected?.("bottom")}
                      className={positionToolBtn}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <AlignBottom size={iconSize} strokeWidth={1.75} />
                        <span className="text-xs font-medium">Bottom</span>
                      </div>
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] uppercase tracking-wide text-zinc-500 mb-2">
                    Space evenly
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      title="Distribute horizontally"
                      onClick={() => editor.distributeSelected?.("horizontal")}
                      className={positionToolBtn}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <AlignHorizontalSpaceBetween size={iconSize} strokeWidth={1.75} />
                        <span className="text-xs font-medium">Horizontal</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      title="Distribute vertically"
                      onClick={() => editor.distributeSelected?.("vertical")}
                      className={positionToolBtn}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <AlignVerticalSpaceBetween size={iconSize} strokeWidth={1.75} />
                        <span className="text-xs font-medium">Vertical</span>
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="border-t border-zinc-200 opacity-60" />

            {/* Layers section header */}
            <button
              type="button"
              onClick={() =>
                setOpenSection((prev) =>
                  prev === "layers" ? null : "layers",
                )
              }
              className="w-full flex items-center justify-between px-4 py-3 text-sm"
            >
              <span className="font-medium text-zinc-700">Layers</span>
              <ChevronDown
                size={14}
                className={
                  openSection === "layers"
                    ? "transform rotate-180 transition-transform"
                    : "transition-transform"
                }
              />
            </button>

            {openSection === "layers" && (
              <div className="px-4 pb-3 space-y-2">
                {editor.layers.map((layer, idx) => (
                  <div
                    key={layer.id}
                    draggable
                    onDragStart={(e) => {
                      setDragLayerIndex(idx);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragLayerIndex == null || dragLayerIndex === idx) return;
                      editor.reorderLayer?.(dragLayerIndex, idx);
                      setDragLayerIndex(null);
                    }}
                    onDragEnd={() => setDragLayerIndex(null)}
                    onClick={() => editor.selectLayerById?.(layer.id)}
                    className={`flex justify-between items-center text-xs rounded-lg px-2.5 py-2 border cursor-pointer transition-all
                      ${
                        editor.selectedLayerId === layer.id
                          ? "bg-zinc-900 text-white border-blue-400 ring-1 ring-blue-400 shadow-[0_8px_16px_rgba(0,0,0,0.35)]"
                          : "bg-zinc-900 text-white border-zinc-700 shadow-[0_4px_10px_rgba(0,0,0,0.25)] hover:border-zinc-500 hover:shadow-[0_6px_14px_rgba(0,0,0,0.32)]"
                      }
                      ${layer.visible ? "" : "opacity-65"}`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <GripVertical size={14} className="text-white/70 shrink-0" />
                      <span className="truncate">{layer.displayName}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title={layer.visible ? "Hide layer" : "Show layer"}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          editor.setLayerVisible?.(layer.id, !layer.visible);
                        }}
                        className="p-1 rounded hover:bg-white/10 text-white"
                      >
                        {layer.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          editor.layerBringForward(layer.id);
                        }}
                        className="px-1 rounded hover:bg-white/10 text-white"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          editor.layerSendBackward(layer.id);
                        }}
                        className="px-1 rounded hover:bg-white/10 text-white"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        title="Delete layer"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          editor.deleteLayerById?.(layer.id);
                        }}
                        className="p-1 rounded hover:bg-white/10 text-white"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {isDownloadOpen && (
        <div className="fixed inset-0 z-[9999] flex items-start justify-end p-4">
          <div className="absolute inset-0 bg-black/30" onClick={() => setIsDownloadOpen(false)} />

          <div className="relative w-[320px] rounded-xl bg-white shadow-xl border p-4">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold">Download</div>
              <button className="rounded border px-2 py-1 text-xs" onClick={() => setIsDownloadOpen(false)}>
                Close
              </button>
            </div>

            <div className="mt-3 space-y-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold uppercase text-zinc-500">Format</div>
                <select
                  className="w-full rounded border px-2 py-2 text-sm"
                  value={selectedDownloadFormat}
                  onChange={(e) => setSelectedDownloadFormat(e.target.value as "pdf" | "png")}
                >
                  <option value="pdf">PDF</option>
                  <option value="png">PNG</option>
                </select>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-semibold uppercase text-zinc-500">Pages</div>

                <div className="max-h-40 overflow-auto rounded border p-2 space-y-2">
                  {editor.pages.map((_, i) => {
                    const checked = selectedPages.includes(i);
                    return (
                      <label key={i} className="flex items-center justify-between text-sm">
                        <span>Page {i + 1}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const nextChecked = e.target.checked;
                            setSelectedPages((prev) => {
                              if (nextChecked) return Array.from(new Set([...prev, i])).sort((a, b) => a - b);
                              const next = prev.filter((x) => x !== i);
                              return next.length ? next : [0];
                            });
                          }}
                        />
                      </label>
                    );
                  })}
                </div>

                <button
                  className="text-xs underline text-zinc-600"
                  onClick={() => setSelectedPages(editor.pages.map((_, i) => i))}
                  type="button"
                >
                  Select all
                </button>
              </div>

              <button
                className="w-full rounded bg-black px-3 py-2 text-sm text-white"
                onClick={() => {
                  setIsDownloadOpen(false);
                  trackEvent("export_attempt", {
                    format: selectedDownloadFormat,
                    flow: "resume_editor",
                  });
                  setPendingExport({ format: selectedDownloadFormat, pages: selectedPages });
                  setIsAdOpen(true);
                }}
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {showFrameDeleteModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30"
            onClick={() => setShowFrameDeleteModal(false)}
          />
          <div className="relative w-[320px] rounded-xl bg-white shadow-xl border p-4">
            <div className="text-sm font-semibold mb-3">Delete Image Frame</div>
            <p className="text-sm text-zinc-600 mb-4">
              What would you like to do?
            </p>
            <div className="flex flex-col gap-2">
              <button
                className="w-full rounded bg-red-600 px-3 py-2 text-sm text-white hover:bg-red-700"
                onClick={() => {
                  editor.deleteFrameEntirely?.();
                  setShowFrameDeleteModal(false);
                }}
              >
                Delete Frame (remove entirely)
              </button>
              <button
                className="w-full rounded border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50"
                onClick={() => {
                  editor.removeImageFromFrame?.();
                  setShowFrameDeleteModal(false);
                }}
              >
                Remove Image Only (keep frame)
              </button>
              <button
                className="w-full rounded border border-zinc-200 px-3 py-2 text-sm text-zinc-500 hover:bg-zinc-50"
                onClick={() => setShowFrameDeleteModal(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {isAdOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" />

          <div className="relative w-[860px] max-w-[95vw] rounded-2xl bg-white shadow-2xl border p-6">
            <div className="flex items-center justify-between">
              <div className="text-base font-semibold text-zinc-900">Finish export</div>
              <button
                className="text-sm text-zinc-500 hover:text-zinc-700"
                onClick={() => setIsAdOpen(false)}
                type="button"
              >
                Close
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-6 text-center text-sm text-zinc-600">
              When you continue, your selected pages will be exported in the format you chose. You can
              close this dialog to go back without exporting.
            </div>

            <div className="mt-4 text-sm text-zinc-700">Ready when you are.</div>

            <button
              className="mt-4 w-full rounded-xl bg-black px-4 py-3 text-sm text-white"
              onClick={handleAdComplete}
              type="button"
            >
              Continue to download
            </button>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const files = e.target.files;
          if (!files?.length) {
            e.target.value = "";
            return;
          }

          const uid = auth.currentUser?.uid;
          if (!uid) {
            console.warn("[editor-upload] user session not ready; ignoring local image upload");
            e.target.value = "";
            return;
          }

          try {
            await processLocalImageFiles({
              files: Array.from(files),
              uid,
              docId: String(editor?.docId || "draft"),
              addImageFromUrl: editor?.addImageFromUrl,
            });
          } finally {
            e.target.value = "";
          }
        }}
      />
    </div>
  );
}
