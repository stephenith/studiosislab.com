"use client";

import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Underline } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { auth } from "@/lib/firebaseAuth";
import { useAuth } from "@/lib/useAuth";
import { projectApi } from "@/lib/institutionProjects/clientApi";
import { applyCropToBlock, resizedImageFrame, shownImageSize } from "@/lib/institutionProjects/cropCommit";
import { embedReportImages } from "@/lib/institutionProjects/embedImages";
import { exportReportPdf } from "@/lib/institutionProjects/exportPdf";
import { layoutReport, placedTextFits, type LaidImage, type LaidLine } from "@/lib/institutionProjects/layout";
import { addBlankPageAfter, deleteReportPage, duplicateReportPage, insertReportBlock } from "@/lib/institutionProjects/pageActions";
import { describeProjectSaveError, projectImageWithinLimit, roleAllows } from "@/lib/institutionProjects/permissions";
import {
  createInstitutionProject,
  materializeReportAssets,
  readInstitutionProject,
  reportHasLocalImages,
  reportWithoutLocalImages,
  saveInstitutionProject,
  type StoredProject,
} from "@/lib/institutionProjects/store";
import {
  newBlockId,
  paragraphBlock,
  type CoverFieldKey,
  type CoverFields,
  type TextPaint,
  type InstitutionReport,
  type PageMarginsMm,
  type ProjectRole,
  type ReportBlock,
  type ReportFont,
  type TextAlign,
} from "@/lib/institutionProjects/types";
import { ImageInsertMenu, TextInsertMenu, textBlockForFormat, type TextFormatId } from "./InsertMenus";
import ProjectShell from "./ProjectShell";
import type { ProjectCropActions } from "@/components/selection/ProjectSelectionSurface";
import ReportCanvas, { type ObjectEdit } from "./ReportCanvas";
import ShareDialog from "./ShareDialog";

const PT_TO_MM = 25.4 / 72;
const primary =
  "inline-flex items-center justify-center rounded-xl bg-[#338D11] px-3 py-2 text-sm font-medium text-white hover:bg-[#2C7A0E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 disabled:opacity-50";
const quiet =
  "inline-flex items-center justify-center rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 disabled:opacity-50";

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > 9 * 1024 * 1024) {
      reject(new Error("Images must be smaller than 10 MB."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function imageSize(src: string): Promise<{ widthMm: number; heightMm: number }> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const widthMm = Math.min(160, (image.naturalWidth * 25.4) / 96);
      const heightMm = widthMm * (image.naturalHeight / Math.max(1, image.naturalWidth));
      resolve({ widthMm, heightMm });
    };
    image.onerror = () => resolve({ widthMm: 80, heightMm: 50 });
    image.src = src;
  });
}

export default function ProjectEditor({
  projectId: initialProjectId,
  initialReport,
  templateId = null,
  templateVersion = null,
}: {
  projectId?: string;
  initialReport?: InstitutionReport;
  templateId?: string | null;
  templateVersion?: number | null;
}) {
  const router = useRouter();
  const { user, authReady, signInWithGoogle } = useAuth();
  const [projectId, setProjectId] = useState<string | null>(initialProjectId || null);
  const [report, setReport] = useState<InstitutionReport | null>(initialReport || null);
  const [revision, setRevision] = useState<number | null>(initialProjectId ? null : null);
  const [role, setRole] = useState<ProjectRole | null>(initialProjectId ? null : "owner");
  const [members, setMembers] = useState<Record<string, { role: ProjectRole; name: string }>>({});
  const initialTextId =
    !initialProjectId && templateId === "blank"
      ? initialReport?.blocks.find((block) => block.kind === "paragraph" || block.kind === "heading" || block.kind === "list")?.id || null
      : null;
  const [activeId, setActiveId] = useState<string | null>(initialTextId);
  const [coverKey, setCoverKey] = useState<string | null>(null);
  const caretRef = useRef<{ start: number; end: number; fragment: string } | null>(null);
  const [anchorId, setAnchorId] = useState<string | null>(initialReport?.blocks.find((block) => block.kind !== "pageBreak")?.id || null);
  const [selectedPage, setSelectedPage] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<"local" | "saving" | "saved" | "error" | "conflict">("local");
  const [conflict, setConflict] = useState<StoredProject | null>(null);
  const [message, setMessage] = useState("");
  const [insertMenu, setInsertMenu] = useState<null | "text" | "image">(null);
  const [dropPage, setDropPage] = useState<number | null>(null);
  const insertMenuRef = useRef<HTMLDivElement>(null);
  const [loadError, setLoadError] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [drawer, setDrawer] = useState<"pages" | "properties" | null>(null);
  const [imageCropping, setImageCropping] = useState(false);
  const cropActionsRef = useRef<ProjectCropActions | null>(null);
  const [panel, setPanel] = useState<"page" | "cover" | "text" | "image">(initialTextId ? "text" : "page");
  const [clipboard, setClipboard] = useState<ReportBlock | null>(null);
  const [pageUndo, setPageUndo] = useState<{
    report: InstitutionReport;
    page: number;
    selection?: { activeId: string | null; coverKey: string | null; panel: "page" | "cover" | "text" | "image" };
  } | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const suppressScrollRef = useRef(false);
  const typingRef = useRef(false);

  const canEdit = role === "owner" || role === "editor";

  useEffect(() => {
    if (!initialProjectId || !user) return;
    let cancelled = false;
    setLoadError("");
    readInstitutionProject(initialProjectId, user.uid)
      .then((project) => {
        if (cancelled) return;
        if (!project) {
          setLoadError("This project is not available on this account.");
          setReport(null);
          return;
        }
        setReport({
          title: project.title,
          pageSize: "A4",
          marginsMm: project.marginsMm,
          cover: project.cover,
          coverHidden: project.coverHidden === true,
          blocks: project.blocks,
        });
        setRevision(project.revision);
        setRole(project.role);
        setMembers(project.memberProfiles || {});
        setActiveId(null);
        setAnchorId(project.blocks.find((block) => block.kind !== "pageBreak")?.id || null);
        setDirty(false);
        setSaveState("saved");
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Could not open this project.");
      });
    return () => {
      cancelled = true;
    };
  }, [initialProjectId, user]);

  useEffect(() => {
    if (!initialTextId || window.matchMedia("(max-width: 1023px)").matches) return;
    const timer = window.setTimeout(() => {
      const node = scrollerRef.current?.querySelector<HTMLTextAreaElement>(`[data-fragment="${CSS.escape(`block:${initialTextId}:0`)}"]`);
      node?.focus();
      if (node) node.setSelectionRange(0, node.value.length);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialTextId]);

  useEffect(() => {
    const prevent = (event: globalThis.DragEvent) => {
      const items = event.dataTransfer?.items;
      if (!items || ![...items].some((item) => item.kind === "file")) return;
      event.preventDefault();
    };
    window.addEventListener("dragover", prevent);
    window.addEventListener("drop", prevent);
    return () => {
      window.removeEventListener("dragover", prevent);
      window.removeEventListener("drop", prevent);
    };
  }, []);

  useEffect(() => {
    if (!insertMenu) return;
    const close = (event: globalThis.MouseEvent) => {
      if (!insertMenuRef.current?.contains(event.target as Node)) setInsertMenu(null);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setInsertMenu(null);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [insertMenu]);

  const layout = useMemo(() => (report ? layoutReport(report) : null), [report]);
  const active = report?.blocks.find((block) => block.id === activeId) || null;

  const mark = useCallback((recipe: (current: InstitutionReport) => InstitutionReport, undo?: { report: InstitutionReport; page: number; selection?: { activeId: string | null; coverKey: string | null; panel: "page" | "cover" | "text" | "image" } } | null) => {
    setPageUndo(undo === undefined ? null : undo);
    setReport((current) => (current ? recipe(current) : current));
    setDirty(true);
    setSaveState((current) => (current === "conflict" ? current : "local"));
  }, []);

  const persist = useCallback(async () => {
    if (!report || !canEdit || conflict) return;
    const actor = user || auth.currentUser;
    if (!actor) {
      await signInWithGoogle();
      if (!auth.currentUser) return;
    }
    const signedIn = auth.currentUser;
    if (!signedIn) return;
    setSaveState("saving");
    setMessage("");
    try {
      let id = projectId;
      let base = revision || 1;
      let next = report;
      if (!id) {
        const pendingImages = reportHasLocalImages(report);
        id = await createInstitutionProject({
          uid: signedIn.uid,
          ownerName: signedIn.displayName || signedIn.email || "Owner",
          report: pendingImages ? reportWithoutLocalImages(report) : report,
          templateId,
          templateVersion,
        });
        setProjectId(id);
        setRevision(1);
        setRole("owner");
        setMembers({ [signedIn.uid]: { role: "owner", name: signedIn.displayName || "Owner" } });
        if (!pendingImages) {
          setDirty(false);
          setSaveState("saved");
          router.replace(`/projects/${id}`);
          return;
        }
        next = await materializeReportAssets(id, report);
        base = 1;
      } else if (reportHasLocalImages(report)) {
        next = await materializeReportAssets(id, report);
      }
      if (next !== report) setReport(next);
      const saved = await saveInstitutionProject({ projectId: id, uid: signedIn.uid, baseRevision: base, report: next });
      if (!saved.ok) {
        if (saved.reason === "conflict") {
          setConflict(saved.project || null);
          setSaveState("conflict");
          return;
        }
        setSaveState("error");
        setMessage(saved.reason === "forbidden" ? "You can view this project, but you cannot edit it." : "Could not save this project.");
        return;
      }
      setRevision(saved.revision);
      setDirty(false);
      setSaveState("saved");
      if (!projectId) router.replace(`/projects/${id}`);
    } catch (error) {
      setSaveState("error");
      setMessage(describeProjectSaveError(error));
    }
  }, [canEdit, conflict, projectId, report, revision, router, signInWithGoogle, templateId, templateVersion, user]);

  useEffect(() => {
    if (!dirty || !projectId || !user || !canEdit || conflict || saveState === "saving") return;
    const timer = window.setTimeout(() => {
      void persist();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [canEdit, conflict, dirty, persist, projectId, saveState, user]);

  function updateBlock(id: string, patch: Partial<ReportBlock>) {
    mark((current) => ({
      ...current,
      blocks: current.blocks.map((block) => {
        if (block.id !== id) return block;
        const next = { ...block, ...patch };
        for (const key of Object.keys(patch) as (keyof ReportBlock)[]) {
          if (patch[key] === undefined) delete next[key];
        }
        return next;
      }),
    }));
  }

  function insertAfter(block: ReportBlock) {
    mark((current) => {
      const index = current.blocks.findIndex((item) => item.id === (activeId || anchorId));
      const blocks = [...current.blocks];
      blocks.splice(index >= 0 ? index + 1 : blocks.length, 0, block);
      return { ...current, blocks };
    });
    setAnchorId(block.id);
    if (block.kind === "image") {
      setActiveId(block.id);
      setPanel("image");
    }
  }

  function onEnter(event: KeyboardEvent<HTMLTextAreaElement>, block: ReportBlock, rangeStart = 0) {
    if (event.key !== "Enter" || !report) return;
    if (block.kind === "list") return;
    if (event.shiftKey) return;
    event.preventDefault();
    const caret = rangeStart + (event.currentTarget.selectionStart || 0);
    const before = block.text.slice(0, caret);
    const after = block.text.slice(caret);
    const next = paragraphBlock(after);
    mark((current) => {
      const blocks = current.blocks.flatMap((item) => (item.id === block.id ? [{ ...item, text: before }, next] : [item]));
      return { ...current, blocks };
    });
    setActiveId(next.id);
    setAnchorId(next.id);
  }

  function contentAnchor(): string | null {
    if (!active) return null;
    if (active.kind === "paragraph" || active.kind === "heading" || active.kind === "list" || active.kind === "image") return active.id;
    return null;
  }

  function placeBlock(block: ReportBlock, pageIndex: number, afterSelection: boolean) {
    if (!report) return;
    const next = insertReportBlock(report, pageIndex, block, afterSelection ? contentAnchor() : null);
    const laid = layoutReport(next);
    const found = laid.pages.findIndex((page) => page.placedBlockIds.includes(block.id) || page.images.some((image) => image.blockId === block.id));
    const page = found >= 0 ? found : pageIndex;
    mark(() => next);
    setAnchorId(block.id);
    setActiveId(block.id);
    setCoverKey(null);
    setSelectedPage(page);
    setPanel(block.kind === "image" ? "image" : "text");
    setInsertMenu(null);
    scrollToPage(page);
    if (block.kind !== "image") focusFragment(`block:${block.id}:${page}`, true);
  }

  function addTextFormat(id: TextFormatId) {
    if (!canEdit) return;
    placeBlock(textBlockForFormat(id), selectedPage, true);
  }

  function isReportImage(file: File): boolean {
    const type = file.type.toLowerCase();
    if (type === "image/jpeg" || type === "image/jpg" || type === "image/png" || type === "image/webp" || type === "image/gif") return true;
    return /\.(png|jpe?g|webp|gif)$/i.test(file.name);
  }

  async function addImageFiles(files: File[], pageIndex: number, afterSelection: boolean) {
    if (!report || !canEdit || !files.length) return;
    let current = report;
    let last: ReportBlock | null = null;
    let page = pageIndex;
    let rejected = false;
    for (const file of files) {
      if (!isReportImage(file)) {
        rejected = true;
        continue;
      }
      if (!projectImageWithinLimit(file.size)) {
        setMessage("Use an image under 10 MB.");
        continue;
      }
      try {
        const src = await readFile(file);
        if (!src.startsWith("data:image/")) {
          rejected = true;
          continue;
        }
        const size = await imageSize(src);
        const block: ReportBlock = {
          id: newBlockId(),
          kind: "image",
          text: "",
          image: { src, storagePath: null, widthMm: size.widthMm, heightMm: size.heightMm, alt: file.name || "Report image" },
        };
        const afterId = afterSelection ? last?.id || contentAnchor() : null;
        current = insertReportBlock(current, pageIndex, block, afterId);
        last = block;
        const laid = layoutReport(current);
        const found = laid.pages.findIndex((item) => item.images.some((image) => image.blockId === block.id));
        if (found >= 0) page = found;
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Could not add that image.");
        rejected = false;
      }
    }
    if (rejected) setMessage("Use a JPEG, PNG, WebP, or GIF image.");
    if (!last) return;
    mark(() => current);
    setAnchorId(last.id);
    setActiveId(last.id);
    setCoverKey(null);
    setSelectedPage(page);
    setPanel("image");
    setInsertMenu(null);
    scrollToPage(page);
  }

  async function addCopiedImage(src: string, credit: string) {
    if (!canEdit || !src.startsWith("data:image/")) return;
    const size = await imageSize(src);
    placeBlock(
      {
        id: newBlockId(),
        kind: "image",
        text: "",
        image: { src, storagePath: null, widthMm: size.widthMm, heightMm: size.heightMm, alt: credit, attribution: credit },
      },
      selectedPage,
      true,
    );
  }

  async function addImage(file: File | undefined) {
    if (!file || !canEdit) return;
    if (!projectImageWithinLimit(file.size)) {
      setMessage("Use an image under 10 MB.");
      return;
    }
    try {
      const src = await readFile(file);
      if (!src.startsWith("data:image/")) {
        setMessage("Use a JPEG, PNG, WebP, or GIF image.");
        return;
      }
      const copyIndex = selectedCoverIndex();
      if (copyIndex == null) {
        mark((current) => ({ ...current, cover: { ...current.cover, logoSrc: src, logoStoragePath: null } }));
      } else {
        mark((current) => {
          const blocks = current.blocks.slice();
          const block = blocks[copyIndex];
          if (!block || block.kind !== "coverPage" || !block.cover) return current;
          blocks[copyIndex] = { ...block, cover: { ...block.cover, logoSrc: src, logoStoragePath: null } };
          return { ...current, blocks };
        });
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not add that image.");
    }
  }

  async function exportPdf() {
    if (!report) return;
    setMessage("");
    try {
      const embedded = await embedReportImages(report);
      const blob = exportReportPdf(embedded);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${report.title || "project"}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not export the PDF.");
    }
  }

  async function saveCopy() {
    if (!user || !report) return;
    const copy = await createInstitutionProject({
      uid: user.uid,
      ownerName: user.displayName || "Owner",
      report: reportHasLocalImages(report) ? reportWithoutLocalImages(report) : report,
      templateId,
      templateVersion,
    });
    router.push(`/projects/${copy}`);
  }

  function reloadTheirs() {
    if (!conflict) return;
    setReport({
      title: conflict.title,
      pageSize: "A4",
      marginsMm: conflict.marginsMm,
      cover: conflict.cover,
      blocks: conflict.blocks,
    });
    setRevision(conflict.revision);
    setConflict(null);
    setDirty(false);
    setSaveState("saved");
    setMessage("Loaded the saved version. Your unsaved copy was replaced on this screen.");
  }

  async function removeProject() {
    if (!projectId || role !== "owner") return;
    if (!window.confirm(`Delete “${report?.title || "this project"}”? This cannot be undone.`)) return;
    await projectApi("/api/projects/delete", { projectId });
    router.push("/projects");
  }

  const status = saveState === "saving" ? "Saving" : saveState === "error" || conflict ? "Save failed" : !projectId || dirty || !user ? "Not saved yet" : "Saved";

  const blockLines = layout?.pages.flatMap((page) => page.lines.filter((line) => line.selectKey === `block:${activeId}`).map((line) => ({ pageIndex: page.index, line }))) || [];
  const editorSpacing = active?.lineSpacing && active.lineSpacing > 0 ? active.lineSpacing : 1.35;

  function rememberCaret() {
    const node = document.activeElement;
    if (!(node instanceof HTMLTextAreaElement || node instanceof HTMLInputElement)) return;
    if (!scrollerRef.current?.contains(node) || !node.dataset.fragment) return;
    caretRef.current = { start: node.selectionStart ?? 0, end: node.selectionEnd ?? 0, fragment: node.dataset.fragment };
  }

  function restoreCaret() {
    const saved = caretRef.current;
    window.requestAnimationFrame(() => {
      const root = scrollerRef.current;
      if (!root || !saved) return;
      const node = root.querySelector<HTMLTextAreaElement | HTMLInputElement>(`[data-fragment="${CSS.escape(saved.fragment)}"]`);
      if (!node) return;
      node.focus();
      const end = node.value.length;
      node.setSelectionRange(Math.min(saved.start, end), Math.min(saved.end, end));
    });
  }

  function fragmentRange(block: ReportBlock, lines: LaidLine[]): { start: number; end: number } {
    if (block.kind !== "list") {
      return { start: Math.min(...lines.map((line) => line.from)), end: Math.max(...lines.map((line) => line.to)) };
    }
    const spans: { start: number; end: number }[] = [];
    let cursor = 0;
    for (const part of block.text.split("\n")) {
      if (part.length > 0) spans.push({ start: cursor, end: cursor + part.length });
      cursor += part.length + 1;
    }
    const absolute = lines.map((line) => {
      const span = spans[line.itemIndex] || { start: 0, end: block.text.length };
      return { start: span.start + line.from, end: Math.min(block.text.length, span.start + line.to) };
    });
    return { start: Math.min(...absolute.map((item) => item.start)), end: Math.max(...absolute.map((item) => item.end)) };
  }

  function renderEditor(pageIndex: number): ReactNode {
    if (panel !== "text" || !canEdit || !active || !report) return null;
    if (active.kind !== "paragraph" && active.kind !== "heading" && active.kind !== "list") return null;
    const lines = blockLines.filter((item) => item.pageIndex === pageIndex).map((item) => item.line);
    const sample = lines[0];
    if (!sample) return null;
    const range = fragmentRange(active, lines);
    const fragment = `block:${active.id}:${pageIndex}`;
    const spacing = sample.lineSpacing || editorSpacing;
    return (
      <textarea
        key={fragment}
        aria-label="Edit selected text"
        data-fragment={fragment}
        value={active.text.slice(range.start, range.end)}
        onChange={(event) => updateBlock(active.id, { text: `${active.text.slice(0, range.start)}${event.target.value}${active.text.slice(range.end)}` })}
        onKeyDown={(event) => onEnter(event, active, range.start)}
        onKeyUp={rememberCaret}
        onSelect={rememberCaret}
        onClick={(event) => event.stopPropagation()}
        className="absolute z-10 resize-none overflow-hidden bg-transparent outline-none"
        style={{
          left: `${Math.min(...lines.map((line) => line.x))}mm`,
          top: `${Math.min(...lines.map((line) => line.y - line.fontSizePt * PT_TO_MM))}mm`,
          width: `${Math.max(12, Math.max(...lines.map((line) => line.x + Math.max(line.widthMm, line.frameWidthMm || 0))) - Math.min(...lines.map((line) => line.x)))}mm`,
          height: `${Math.max(8, Math.max(...lines.map((line) => line.y + line.fontSizePt * PT_TO_MM * ((line.lineSpacing || spacing) - 1))) - Math.min(...lines.map((line) => line.y - line.fontSizePt * PT_TO_MM)))}mm`,
          fontSize: `${sample.fontSizePt}pt`,
          fontFamily: sample.fontFamily === "times" ? '"Times New Roman", Times, serif' : sample.fontFamily === "courier" ? '"Courier New", Courier, monospace' : "Helvetica, Arial, sans-serif",
          fontWeight: sample.fontStyle === "bold" || sample.fontStyle === "bolditalic" ? 700 : 400,
          fontStyle: sample.fontStyle === "italic" || sample.fontStyle === "bolditalic" ? "italic" : "normal",
          textDecoration: sample.underline ? "underline" : "none",
          textAlign: sample.align || "left",
          lineHeight: spacing,
          letterSpacing: sample.align === "justify" ? undefined : sample.charSpaceMm ? `${sample.charSpaceMm}mm` : undefined,
          color: sample.color || "#141414",
          opacity: sample.opacity ?? 1,
        }}
      />
    );
  }

  function duplicateImage() {
    if (!active || active.kind !== "image" || !active.image) return;
    const { placement: _ignored, ...rest } = active;
    const copy: ReportBlock = { ...rest, id: newBlockId(), image: { ...active.image } };
    insertAfter(copy);
    setPanel("image");
  }

  function commitObject(edit: ObjectEdit) {
    if (!canEdit || !report) return;
    const next: InstitutionReport = {
      ...report,
      blocks: report.blocks.map((block) => {
        if (block.id !== edit.blockId) return block;
        if (edit.kind === "text") {
          return { ...block, placement: { pageIndex: edit.pageIndex, xMm: edit.xMm, yMm: edit.yMm, widthMm: edit.widthMm } };
        }
        if (!block.image) return block;
        if (edit.kind === "crop") return applyCropToBlock(block, edit);
          return {
            ...block,
            placement: { pageIndex: edit.pageIndex, xMm: edit.xMm, yMm: edit.yMm, widthMm: edit.widthMm, heightMm: edit.heightMm },
          };
      }),
    };
    if (edit.kind === "text" && !placedTextFits(next, edit.blockId)) {
      setMessage("That text does not fit on the page at that size.");
      return;
    }
    setMessage("");
    mark(() => next, { report, page: selectedPage, selection: { activeId, coverKey, panel } });
  }

  function resizeImage(widthMm: number) {
    if (!active?.image) return;
    const next = resizedImageFrame(active, widthMm);
    if (!next) return;
    updateBlock(active.id, next);
  }

  function scrollToPage(index: number) {
    suppressScrollRef.current = true;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const root = scrollerRef.current;
        const page = document.getElementById(`report-page-${index}`);
        if (!root || !page) {
          suppressScrollRef.current = false;
          return;
        }
        const top = root.scrollTop + page.getBoundingClientRect().top - root.getBoundingClientRect().top - 16;
        root.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
        const release = () => {
          suppressScrollRef.current = false;
          root.removeEventListener("scrollend", release);
        };
        root.addEventListener("scrollend", release);
        window.setTimeout(release, 700);
      });
    });
  }

  function revealThumbnail(index: number) {
    const button = [...document.querySelectorAll<HTMLElement>(`[data-page-thumb="${index}"]`)].find((item) => item.getClientRects().length > 0);
    const scroller = button?.closest<HTMLElement>("[data-page-scroller]");
    if (!button || !scroller) return;
    const scrollerRect = scroller.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    if (buttonRect.top < scrollerRect.top) scroller.scrollTop -= scrollerRect.top - buttonRect.top;
    else if (buttonRect.bottom > scrollerRect.bottom) scroller.scrollTop += buttonRect.bottom - scrollerRect.bottom;
  }

  function addSelectedPage() {
    if (!report || !canEdit) return;
    const next = addBlankPageAfter(report, selectedPage);
    if (!next) {
      setMessage("A blank page could not be added there without changing the other pages.");
      return;
    }
    mark(() => next, { report, page: selectedPage });
    const nextPage = selectedPage + 1;
    setSelectedPage(nextPage);
    setPanel("page");
    setActiveId(null);
    setCoverKey(null);
    scrollToPage(nextPage);
  }

  function deleteSelectedPage() {
    if (!report || !canEdit || !layout) return;
    const page = layout.pages[selectedPage];
    if (!page) return;
    const next = deleteReportPage(report, selectedPage);
    if (!next) {
      setMessage("That page could not be deleted without losing text on another page.");
      return;
    }
    const count = layoutReport(next).pages.length;
    mark(() => next, { report, page: selectedPage });
    const nearby = Math.min(selectedPage, Math.max(0, count - 1));
    setSelectedPage(nearby);
    setPanel("page");
    setActiveId(null);
    setCoverKey(null);
    scrollToPage(nearby);
  }

  function duplicateSelectedPage() {
    if (!report || !canEdit) return;
    const next = duplicateReportPage(report, selectedPage);
    if (!next) {
      setMessage("That page could not be duplicated without copying the following pages.");
      return;
    }
    mark(() => next, { report, page: selectedPage });
    const nextPage = selectedPage + 1;
    setSelectedPage(nextPage);
    setPanel("page");
    setActiveId(null);
    setCoverKey(null);
    scrollToPage(nextPage);
  }

  function undoPageAction() {
    if (!pageUndo || !canEdit) return;
    const point = pageUndo;
    const count = layoutReport(point.report).pages.length;
    const page = Math.min(point.page, Math.max(0, count - 1));
    mark(() => point.report, null);
    setSelectedPage(page);
    if (point.selection) {
      setActiveId(point.selection.activeId);
      setCoverKey(point.selection.coverKey);
      setPanel(point.selection.panel);
    } else {
      setPanel("page");
      setActiveId(null);
      setCoverKey(null);
    }
    scrollToPage(page);
  }

  function deleteImage() {
    if (!active || active.kind !== "image") return;
    const id = active.id;
    mark((current) => ({ ...current, blocks: current.blocks.filter((block) => block.id !== id) }));
    setActiveId(null);
    setCoverKey(null);
    setPanel("page");
  }

  function pagesPanel() {
    if (!layout) return null;
    return (
      <nav aria-label="Pages" className="space-y-3 pr-1">
        <h2 className="text-sm font-semibold text-zinc-900">Pages</h2>
        {layout.pages.map((page) => {
          const preview = page.lines.filter((line) => line.blockId !== "page-number").slice(0, 5);
          const selected = page.index === selectedPage;
          return (
            <button
              key={page.index}
              type="button"
              data-page-thumb={page.index}
              aria-current={selected ? "page" : undefined}
              title={page.kind === "cover" ? "Cover" : `Page ${page.index + 1}`}
              className={`block w-full rounded-xl p-1.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 ${selected ? "bg-blue-50" : "bg-transparent"}`}
              onClick={() => {
                setSelectedPage(page.index);
                setPanel("page");
                setActiveId(null);
                setCoverKey(null);
                scrollToPage(page.index);
              }}
            >
              <span className={`block aspect-[210/297] overflow-hidden rounded-md border bg-white p-1.5 shadow-sm ${selected ? "border-[#3B82F6]" : "border-zinc-200"}`}>
                <span className="block text-center text-[7px] font-semibold leading-tight text-zinc-800">
                  {page.kind === "cover" ? report?.cover.institution || "Cover" : preview[0]?.text || "Blank page"}
                </span>
                {preview.slice(page.kind === "cover" ? 0 : 1, 4).map((line, index) => (
                  <span key={`${line.blockId}-${index}`} className="mt-0.5 block truncate text-[6px] leading-tight text-zinc-500">
                    {line.text}
                  </span>
                ))}
              </span>
              <span className="mt-1 block text-center text-[11px] text-zinc-600">{page.kind === "cover" ? "Cover" : `Page ${page.index + 1}`}</span>
            </button>
          );
        })}
      </nav>
    );
  }

  function selectedCoverIndex(): number | null {
    const laid = layout?.pages[selectedPage];
    if (!report || !laid || laid.kind !== "cover" || laid.openedByBlock == null) return null;
    return report.blocks[laid.openedByBlock]?.kind === "coverPage" ? laid.openedByBlock : null;
  }

  function parseCoverKey(key: string | null): { kind: "field" | "extra" | "logo"; owner: string; field?: CoverFieldKey; extraId?: string } | null {
    if (!key) return null;
    const [kind, ownerToken, rest] = key.split(":");
    if ((kind !== "field" && kind !== "extra" && kind !== "logo") || !ownerToken) return null;
    const owner = ownerToken === "cover" || ownerToken === "cover-logo" ? "report" : ownerToken;
    const field = rest as CoverFieldKey;
    const known = ["institution", "projectTitle", "studentName", "studentId", "course", "department", "supervisor", "academicYear"];
    if (kind === "logo") return { kind, owner };
    if (kind === "field" && known.includes(field)) return { kind, owner, field };
    if (kind === "extra" && rest) return { kind, owner, extraId: rest };
    return null;
  }

  function withCover(owner: string, recipe: (fields: CoverFields) => CoverFields) {
    mark((current) => {
      if (owner === "report") return { ...current, cover: recipe(current.cover) };
      return {
        ...current,
        blocks: current.blocks.map((block) => (block.id === owner && block.cover ? { ...block, cover: recipe(block.cover) } : block)),
      };
    });
  }

  function normalizedPaint(patch: TextPaint): TextPaint {
    const next = { ...patch };
    if (next.opacity != null && next.opacity >= 1) next.opacity = undefined;
    if (next.letterSpacingMm === 0) next.letterSpacingMm = undefined;
    if (next.lineSpacing != null && Math.abs(next.lineSpacing - 1.35) < 0.001) next.lineSpacing = undefined;
    if (next.color && next.color.toLowerCase() === "#141414") next.color = undefined;
    return next;
  }

  function mergePaint<T extends TextPaint>(current: T, patch: TextPaint): T {
    const next = { ...current, ...patch };
    for (const key of Object.keys(patch) as (keyof TextPaint)[]) {
      if (patch[key] === undefined) delete next[key];
    }
    return next;
  }

  function applyPaint(patch: TextPaint, restore = false) {
    const paint = normalizedPaint(patch);
    rememberCaret();
    if (active && active.kind !== "image" && active.kind !== "coverPage" && active.kind !== "pageBreak") {
      updateBlock(active.id, paint);
    } else {
      const parsed = parseCoverKey(coverKey);
      if (!parsed || parsed.kind === "logo") return;
      withCover(parsed.owner, (fields) => {
        if (parsed.kind === "extra" && parsed.extraId) {
          return { ...fields, extraRows: (fields.extraRows || []).map((row) => (row.id === parsed.extraId ? mergePaint(row, paint) : row)) };
        }
        if (!parsed.field) return fields;
        return { ...fields, fieldStyles: { ...fields.fieldStyles, [parsed.field]: mergePaint(fields.fieldStyles?.[parsed.field] || {}, paint) } };
      });
    }
    if (restore) restoreCaret();
  }

  function coverValueChange(key: string, value: string) {
    const parsed = parseCoverKey(key);
    if (!parsed || parsed.kind === "logo") return;
    withCover(parsed.owner, (fields) => {
      if (parsed.kind === "extra" && parsed.extraId) {
        return { ...fields, extraRows: (fields.extraRows || []).map((row) => (row.id === parsed.extraId ? { ...row, text: value } : row)) };
      }
      if (!parsed.field) return fields;
      return { ...fields, [parsed.field]: value };
    });
  }

  function duplicateSelection() {
    if (coverKey?.startsWith("logo:")) return;
    if (active?.kind === "image") {
      duplicateImage();
      return;
    }
    if (active && (active.kind === "paragraph" || active.kind === "heading" || active.kind === "list")) {
      const { placement: _ignored, ...rest } = active;
      const copy: ReportBlock = { ...rest, id: newBlockId() };
      insertAfter(copy);
      setActiveId(copy.id);
      setCoverKey(null);
      setPanel("text");
      return;
    }
    const parsed = parseCoverKey(coverKey);
    if (!parsed || parsed.kind === "logo") return;
    const id = newBlockId();
    const ownerToken = parsed.owner === "report" ? "cover" : parsed.owner;
    withCover(parsed.owner, (fields) => {
      const rows = fields.extraRows ? [...fields.extraRows] : [];
      if (parsed.kind === "extra" && parsed.extraId) {
        const index = rows.findIndex((row) => row.id === parsed.extraId);
        const source = rows[index];
        if (!source) return fields;
        rows.splice(index + 1, 0, { ...source, id });
        return { ...fields, extraRows: rows };
      }
      if (!parsed.field) return fields;
      return {
        ...fields,
        extraRows: [...rows, { id, after: parsed.field, text: String(fields[parsed.field] || ""), ...fields.fieldStyles?.[parsed.field] }],
      };
    });
    setCoverKey(`extra:${ownerToken}:${id}`);
  }

  function deleteSelection() {
    if (active?.kind === "image") {
      deleteImage();
      return;
    }
    if (active && active.kind !== "coverPage" && active.kind !== "pageBreak") {
      const id = active.id;
      const replacement = paragraphBlock("");
      mark((current) => {
        const blocks = current.blocks.filter((block) => block.id !== id);
        const hasText = blocks.some((block) => block.kind === "paragraph" || block.kind === "heading" || block.kind === "list");
        if (hasText || blocks.some((block) => block.id === replacement.id)) return { ...current, blocks };
        return { ...current, blocks: [...blocks, replacement] };
      });
      setCoverKey(null);
      const hasOtherText = (report?.blocks || []).some((block) => block.id !== id && (block.kind === "paragraph" || block.kind === "heading" || block.kind === "list"));
      if (hasOtherText) {
        setActiveId(null);
        setPanel("page");
      } else {
        setActiveId(replacement.id);
        setAnchorId(replacement.id);
        setPanel("text");
      }
      return;
    }
    const parsed = parseCoverKey(coverKey);
    if (!parsed) return;
    if (parsed.kind === "logo") {
      withCover(parsed.owner, (fields) => ({ ...fields, logoSrc: null, logoStoragePath: null }));
    } else {
      withCover(parsed.owner, (fields) => {
        if (parsed.kind === "extra" && parsed.extraId) {
          return { ...fields, extraRows: (fields.extraRows || []).filter((row) => row.id !== parsed.extraId) };
        }
        if (!parsed.field || fields.omittedFields?.includes(parsed.field)) return fields;
        return { ...fields, omittedFields: [...(fields.omittedFields || []), parsed.field] };
      });
    }
    setCoverKey(null);
    setPanel("page");
  }

  function focusFragment(fragment: string, selectAll = false) {
    if (window.matchMedia("(max-width: 1023px)").matches) setDrawer("properties");
    const focus = (attempt: number) => {
      const node = scrollerRef.current?.querySelector<HTMLTextAreaElement | HTMLInputElement>(`[data-fragment="${CSS.escape(fragment)}"]`);
      if (!node) {
        if (attempt < 4) window.setTimeout(() => focus(attempt + 1), 30);
        return;
      }
      node.focus();
      if (selectAll && node instanceof HTMLTextAreaElement) node.setSelectionRange(0, node.value.length);
    };
    window.setTimeout(() => focus(0), 0);
  }

  function selectLine(line: LaidLine, pageIndex: number) {
    setSelectedPage(pageIndex);
    if (!canEdit || !line.selectKey || line.blockId === "page-number") {
      setActiveId(null);
      setCoverKey(null);
      setPanel("page");
      return;
    }
    if (line.selectKey.startsWith("block:")) {
      const id = line.selectKey.slice("block:".length);
      setAnchorId(id);
      setActiveId(id);
      setCoverKey(null);
      setPanel("text");
      focusFragment(`block:${id}:${pageIndex}`);
      return;
    }
    setActiveId(null);
    setCoverKey(line.selectKey);
    setPanel("text");
    focusFragment(line.selectKey);
  }

  function selectImage(image: LaidImage, pageIndex: number) {
    setSelectedPage(pageIndex);
    if (!canEdit) {
      setActiveId(null);
      setCoverKey(null);
      setPanel("page");
      return;
    }
    if (window.matchMedia("(max-width: 1023px)").matches) setDrawer("properties");
    if (image.selectKey?.startsWith("logo:")) {
      setActiveId(null);
      setCoverKey(image.selectKey);
      setPanel("image");
      return;
    }
    setCoverKey(null);
    setAnchorId(image.blockId);
    setActiveId(image.blockId);
    setPanel("image");
  }

  function selectPage(pageIndex: number) {
    setSelectedPage(pageIndex);
    setActiveId(null);
    setCoverKey(null);
    setPanel("page");
  }

  function pageSettings() {
    if (!report) return null;
    const choices = [10, 15, 20, 25, 30, 35];
    return (
      <div>
        <h2 className="text-sm font-semibold text-zinc-900">Page settings</h2>
        <label className="mt-3 block text-xs font-medium text-zinc-700">
          Page size
          <select aria-label="Page size" disabled className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm" value="A4">
            <option value="A4">A4 (210 × 297 mm)</option>
          </select>
        </label>
        <p className="mt-3 text-xs font-medium text-zinc-700">Margins</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["top", "bottom", "left", "right"] as const).map((side) => {
            const current = report.marginsMm[side];
            const options = choices.includes(current) ? choices : [...choices, current].sort((a, b) => a - b);
            return (
              <label key={side} className="text-xs font-medium capitalize text-zinc-700">
                {side}
                <select
                  aria-label={`${side} margin`}
                  disabled={!canEdit}
                  value={current}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    mark((item) => ({ ...item, marginsMm: { ...item.marginsMm, [side]: value } satisfies PageMarginsMm }));
                  }}
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm"
                >
                  {options.map((option) => (
                    <option key={option} value={option}>
                      {option} mm
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
        {layout?.pages[selectedPage]?.kind === "cover" || (role === "owner" && projectId) ? (
          <div className="mt-4 space-y-2">
            {layout?.pages[selectedPage]?.kind === "cover" ? (
              <label className={`${quiet} w-full`}>
                Institution logo
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" disabled={!canEdit} onChange={(event) => void addImage(event.target.files?.[0])} />
              </label>
            ) : null}
            {role === "owner" && projectId ? (
              <button type="button" className={`${quiet} w-full`} onClick={() => void removeProject()}>
                Delete project
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  function textSettings() {
    const line = layout?.pages.flatMap((page) => page.lines).find((item) => item.selectKey === (coverKey || (active ? `block:${active.id}` : "")));
    const body = active && active.kind !== "image" && active.kind !== "coverPage" && active.kind !== "pageBreak" ? active : null;
    if (!line && !body) return null;
    const fontFamily = body?.fontFamily || line?.fontFamily || "helvetica";
    const bold = body ? (body.bold != null ? body.bold : body.kind === "heading") : line?.fontStyle === "bold" || line?.fontStyle === "bolditalic";
    const italic = body ? Boolean(body.italic) : line?.fontStyle === "italic" || line?.fontStyle === "bolditalic";
    const styleName = bold && italic ? "bolditalic" : bold ? "bold" : italic ? "italic" : "regular";
    const size = body?.fontSizePt || line?.fontSizePt || 11;
    const align = body?.align || line?.align || "left";
    const color = body?.color || line?.color || "#141414";
    const tracking = align === "justify" ? 0 : body?.letterSpacingMm || (line?.align === "justify" ? 0 : line?.charSpaceMm) || 0;
    const spacing = body?.lineSpacing || line?.lineSpacing || 1.35;
    const opacity = body?.opacity ?? line?.opacity ?? 1;
    const hold = (event: MouseEvent) => {
      rememberCaret();
      event.preventDefault();
    };
    return (
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-zinc-900">Text</h2>
        <p className="text-xs text-zinc-500">{body ? "Formatting applies to this whole text block." : "Formatting applies to this whole cover field."}</p>
        <label className="block text-xs font-medium text-zinc-700">
          Font
          <select aria-label="Font family" disabled={!canEdit} value={fontFamily} onMouseDown={rememberCaret} onChange={(event) => applyPaint({ fontFamily: event.target.value as ReportFont }, true)} className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm">
            <option value="helvetica">Helvetica</option>
            <option value="times">Times</option>
            <option value="courier">Courier</option>
          </select>
        </label>
        <label className="block text-xs font-medium text-zinc-700">
          Font style
          <select
            aria-label="Font style"
            disabled={!canEdit}
            value={styleName}
            onMouseDown={rememberCaret}
            onChange={(event) => {
              const next = event.target.value;
              applyPaint({ bold: next === "bold" || next === "bolditalic", italic: next === "italic" || next === "bolditalic" }, true);
            }}
            className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm"
          >
            <option value="regular">Regular</option>
            <option value="bold">Bold</option>
            <option value="italic">Italic</option>
            <option value="bolditalic">Bold Italic</option>
          </select>
        </label>
        <div>
          <p className="text-xs font-medium text-zinc-700">Size</p>
          <div className="mt-1 flex items-center gap-1">
            <button type="button" className={quiet} aria-label="Decrease font size" disabled={!canEdit} onMouseDown={hold} onClick={() => applyPaint({ fontSizePt: Math.max(8, size - 1) }, true)}>−</button>
            <input aria-label="Font size" type="number" min={8} max={96} disabled={!canEdit} value={size} onChange={(event) => applyPaint({ fontSizePt: Math.max(8, Math.min(96, Number(event.target.value) || size)) })} className="w-full rounded-lg border border-zinc-300 px-2 py-1.5 text-sm" />
            <button type="button" className={quiet} aria-label="Increase font size" disabled={!canEdit} onMouseDown={hold} onClick={() => applyPaint({ fontSizePt: Math.min(96, size + 1) }, true)}>+</button>
          </div>
        </div>
        <div>
          <p className="text-xs font-medium text-zinc-700">Color</p>
          <div className="mt-1 flex items-center gap-2">
            <input aria-label="Text color" type="color" disabled={!canEdit} value={/^#[0-9a-fA-F]{6}$/.test(color) ? color : "#141414"} onChange={(event) => applyPaint({ color: event.target.value })} className="h-9 w-12 rounded border border-zinc-300 bg-white" />
            <input aria-label="Hex color" key={color} defaultValue={color} disabled={!canEdit} onBlur={(event) => { const next = event.target.value.trim(); if (/^#[0-9a-fA-F]{6}$/.test(next)) applyPaint({ color: next }); else event.target.value = color; }} className="w-full rounded-lg border border-zinc-300 px-2 py-1.5 text-sm" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${pressed(Boolean(body?.underline || line?.underline))} h-8 w-8 px-0`} aria-label="Underline" title="Underline" aria-pressed={Boolean(body?.underline || line?.underline)} disabled={!canEdit} onMouseDown={hold} onClick={() => applyPaint({ underline: !(body?.underline || line?.underline) }, true)}>
            <Underline size={16} aria-hidden="true" />
          </button>
          {([
            ["left", AlignLeft],
            ["center", AlignCenter],
            ["right", AlignRight],
            ["justify", AlignJustify],
          ] as const).map(([item, Icon]) => (
            <button key={item} type="button" className={`${pressed(align === item)} h-8 w-8 px-0`} aria-label={`Align ${item}`} title={`Align ${item}`} aria-pressed={align === item} disabled={!canEdit} onMouseDown={hold} onClick={() => applyPaint({ align: item }, true)}>
              <Icon size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
        {body ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={pressed(body.kind === "list" && body.listKind !== "number")} disabled={!canEdit} onMouseDown={hold} onClick={() => { rememberCaret(); updateBlock(body.id, { kind: "list", listKind: "bullet" }); restoreCaret(); }}>Bullets</button>
            <button type="button" className={pressed(body.kind === "list" && body.listKind === "number")} disabled={!canEdit} onMouseDown={hold} onClick={() => { rememberCaret(); updateBlock(body.id, { kind: "list", listKind: "number" }); restoreCaret(); }}>Numbered</button>
          </div>
        ) : null}
        <label className="block text-xs font-medium text-zinc-700">
          Letter spacing
          <input aria-label="Letter spacing" type="number" step="0.05" min={-0.5} max={3} disabled={!canEdit || align === "justify"} value={tracking} onChange={(event) => applyPaint({ letterSpacingMm: Number(event.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-zinc-300 px-2 py-1.5 text-sm disabled:bg-zinc-50" />
          {align === "justify" ? <span className="mt-1 block font-normal text-zinc-500">Justify uses its own spacing.</span> : null}
        </label>
        <label className="block text-xs font-medium text-zinc-700">
          Line spacing
          <input aria-label="Line spacing" type="number" step="0.05" min={1} max={3} disabled={!canEdit} value={spacing} onChange={(event) => applyPaint({ lineSpacing: Math.max(1, Math.min(3, Number(event.target.value) || 1.35)) })} className="mt-1 w-full rounded-lg border border-zinc-300 px-2 py-1.5 text-sm" />
        </label>
        <label className="block text-xs font-medium text-zinc-700">
          Opacity
          <input aria-label="Text opacity" type="range" min={0.15} max={1} step={0.05} disabled={!canEdit} value={opacity} onChange={(event) => applyPaint({ opacity: Number(event.target.value) })} className="mt-2 w-full" />
        </label>
      </div>
    );
  }

  function imageSettings() {
    const logo = coverKey?.startsWith("logo:");
    if (!active?.image && !logo) return null;
    return (
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-zinc-900">Image</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={quiet} disabled={!canEdit || logo} title={logo ? "A cover has one logo" : "Duplicate"} onClick={duplicateSelection}>
            Duplicate
          </button>
          {active?.image ? (
            <>
              <button type="button" className={quiet} disabled={!canEdit} onClick={() => setClipboard(structuredClone(active))}>Copy</button>
              <button type="button" className={quiet} disabled={!canEdit || !clipboard || clipboard.kind !== "image"} onClick={() => clipboard && insertAfter({ ...clipboard, id: newBlockId(), image: clipboard.image ? { ...clipboard.image } : undefined })}>Paste</button>
            </>
          ) : null}
          <button type="button" className={quiet} disabled={!canEdit} onClick={deleteSelection}>Delete</button>
        </div>
        {logo ? (
          <label className={`${quiet} w-full`}>
            Replace logo
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" disabled={!canEdit} onChange={(event) => void addImage(event.target.files?.[0])} />
          </label>
        ) : active?.image ? (
          <>
            <label className="block text-xs font-medium text-zinc-700">
              Width
              <input type="range" min={20} max={170} disabled={!canEdit} value={Math.round(shownImageSize(active)?.width || active.image.widthMm)} aria-label="Image width" onChange={(event) => resizeImage(Number(event.target.value))} className="mt-2 w-full" />
              <span className="mt-1 block text-zinc-500">{Math.round(shownImageSize(active)?.width || active.image.widthMm)} × {Math.round(shownImageSize(active)?.height || active.image.heightMm)} mm</span>
              {active.image.attribution ? <span className="mt-1 block font-normal text-zinc-500">{active.image.attribution}</span> : null}
            </label>
            <label className="block text-xs font-medium text-zinc-700">
              Opacity
              <input aria-label="Image opacity" type="range" min={0.15} max={1} step={0.05} disabled={!canEdit} value={active.image.opacity ?? 1} onChange={(event) => {
                if (!active.image) return;
                const opacity = Number(event.target.value);
                const image = { ...active.image };
                if (opacity >= 0.999) delete image.opacity;
                else image.opacity = opacity;
                updateBlock(active.id, { image });
              }} className="mt-2 w-full" />
            </label>
          </>
        ) : null}
      </div>
    );
  }

  function onImageCropping(active: boolean) {
    setImageCropping(active);
    if (active && window.matchMedia("(max-width: 1023px)").matches) setDrawer("properties");
  }

  function cropControls() {
    if (!imageCropping) return null;
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-3">
        <p className="text-xs font-medium text-zinc-700">Crop</p>
        <p className="mt-1 text-xs text-zinc-500">Drag the box, then choose Apply crop. Enter applies and Escape cancels.</p>
        <div className="mt-3 flex gap-2">
          <button type="button" className={`${quiet} flex-1`} onMouseDown={(event) => event.preventDefault()} onClick={() => cropActionsRef.current?.cancel()}>
            Cancel
          </button>
          <button type="button" className="inline-flex flex-1 items-center justify-center rounded-xl bg-[#FF991C] px-3 py-2 text-sm font-medium text-white hover:bg-[#E07A00] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 disabled:opacity-50" onMouseDown={(event) => event.preventDefault()} onClick={() => cropActionsRef.current?.apply()}>
            Apply crop
          </button>
        </div>
      </div>
    );
  }

  function propertiesPanel() {
    const textOpen = panel === "text" && ((active && active.kind !== "image" && active.kind !== "coverPage") || coverKey?.startsWith("field:") || coverKey?.startsWith("extra:"));
    const body = textOpen ? textSettings() : panel === "image" && (active?.kind === "image" || coverKey?.startsWith("logo:")) ? imageSettings() : pageSettings();
    if (!imageCropping) return body;
    return (
      <div className="space-y-3">
        {cropControls()}
        {body}
      </div>
    );
  }

  useEffect(() => {
    revealThumbnail(selectedPage);
  }, [selectedPage, layout?.pages.length]);

  useEffect(() => {
    const root = scrollerRef.current;
    if (!root || !layout) return;
    const nodes = [...root.querySelectorAll<HTMLElement>("[data-page-index]")];
    if (!nodes.length) return;
    const observer = new IntersectionObserver((entries) => {
      if (suppressScrollRef.current || typingRef.current) return;
      let best: { index: number; ratio: number } | null = null;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const index = Number((entry.target as HTMLElement).dataset.pageIndex);
        if (!Number.isInteger(index)) continue;
        if (!best || entry.intersectionRatio > best.ratio) best = { index, ratio: entry.intersectionRatio };
      }
      if (!best) return;
      const nextIndex = best.index;
      setSelectedPage((current) => (current === nextIndex ? current : nextIndex));
    }, { root, rootMargin: "-40% 0px -45% 0px", threshold: [0, 0.25, 0.5, 0.75, 1] });
    for (const node of nodes) observer.observe(node);
    return () => observer.disconnect();
  }, [layout]);

  useEffect(() => {
    const root = scrollerRef.current;
    if (!root) return;
    const enter = (event: FocusEvent) => {
      const target = event.target;
      if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) typingRef.current = true;
    };
    const leave = () => {
      typingRef.current = false;
    };
    root.addEventListener("focusin", enter);
    root.addEventListener("focusout", leave);
    return () => {
      root.removeEventListener("focusin", enter);
      root.removeEventListener("focusout", leave);
    };
  }, [layout]);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z" || event.shiftKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (!pageUndo || !canEdit) return;
      event.preventDefault();
      undoPageAction();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const pressed = (on: boolean) => (on ? `${quiet} border-[#338D11]` : quiet);
  const textLine = layout?.pages.flatMap((page) => page.lines).find((item) => item.selectKey === (coverKey || (active && active.kind !== "image" ? `block:${active.id}` : "")));
  const bodyTarget = active && active.kind !== "image" && active.kind !== "coverPage" && active.kind !== "pageBreak" ? active : null;
  const textTarget = Boolean(bodyTarget || coverKey?.startsWith("field:") || coverKey?.startsWith("extra:"));
  const toolbarBold = bodyTarget ? (bodyTarget.bold != null ? bodyTarget.bold : bodyTarget.kind === "heading") : textLine?.fontStyle === "bold" || textLine?.fontStyle === "bolditalic";
  const toolbarItalic = bodyTarget ? Boolean(bodyTarget.italic) : textLine?.fontStyle === "italic" || textLine?.fontStyle === "bolditalic";
  const toolbarUnderline = Boolean(bodyTarget?.underline || textLine?.underline);
  const toolbarFont = bodyTarget?.fontFamily || textLine?.fontFamily || "helvetica";
  const toolbarSize = bodyTarget?.fontSizePt || textLine?.fontSizePt || (bodyTarget?.kind === "heading" ? (bodyTarget.level === 3 ? 12 : bodyTarget.level === 2 ? 14 : 16) : 11);
  const toolbarAlign = bodyTarget?.align || textLine?.align || "left";
  const toolbarSizes = [10, 11, 12, 14, 16, 18, 22].includes(toolbarSize) ? [10, 11, 12, 14, 16, 18, 22] : [toolbarSize, 10, 11, 12, 14, 16, 18, 22];
  const activeKey = !canEdit ? null : coverKey || (active?.kind === "image" ? `image:${active.id || ""}` : bodyTarget ? `block:${bodyTarget.id}` : null);
  const holdToolbar = (event: MouseEvent) => {
    rememberCaret();
    event.preventDefault();
  };

  const icon = "inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-sm text-zinc-700 hover:bg-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 disabled:opacity-40";
  const iconOn = `${icon} bg-green-50 text-[#14532d]`;

  return (
    <ProjectShell wide viewportLock>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-zinc-200 pb-3">
          <Link href="/projects" className={quiet}>
            ← Back to Projects
          </Link>
          <input
            value={report?.title || ""}
            disabled={!report || !canEdit}
            aria-label="Project title"
            onChange={(event) => mark((current) => ({ ...current, title: event.target.value.slice(0, 180) }))}
            className="min-w-[10rem] flex-1 rounded-lg border border-transparent px-2 py-1.5 text-base font-semibold text-zinc-900 hover:border-zinc-200 focus:border-zinc-300 focus:outline-none disabled:bg-transparent"
          />
          <p className="inline-flex items-center gap-1.5 text-sm text-zinc-600" role="status">
            <span className={`h-2 w-2 rounded-full ${status === "Saved" ? "bg-[#338D11]" : status === "Save failed" ? "bg-red-600" : "bg-zinc-400"}`} aria-hidden="true" />
            {status}
          </p>
          {status !== "Saved" ? (
            <button type="button" className={quiet} disabled={!canEdit || Boolean(conflict)} onClick={() => void persist()}>
              Save
            </button>
          ) : null}
          {pageUndo ? (
            <button type="button" className={quiet} disabled={!canEdit} onClick={undoPageAction}>
              Undo
            </button>
          ) : null}
          <button type="button" className={quiet} disabled={!projectId || role !== "owner"} onClick={() => setShareOpen(true)}>
            Share
          </button>
          <button type="button" className={primary} disabled={!report || !roleAllows(role, "export")} onClick={() => void exportPdf()}>
            Export PDF
          </button>
        </div>
        {authReady && !user ? (
          <p className="mt-3 text-sm text-zinc-600">
            This copy stays on this screen until you sign in and save.{" "}
            <button type="button" className="underline" onClick={() => void signInWithGoogle()}>
              Sign in with Google
            </button>
          </p>
        ) : null}
        {initialProjectId && authReady && !user ? <p className="mt-3 text-sm text-zinc-600">Sign in to open a saved project.</p> : null}
        {loadError ? <p className="mt-3 text-sm text-red-700">{loadError}</p> : null}
        {message ? <p className="mt-3 text-sm text-zinc-700">{message}</p> : null}
        {conflict ? (
          <div className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-zinc-800">
            <p>Another save landed first. Your typing is still on this screen and was not overwritten.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={primary} onClick={() => void saveCopy()}>
                Save a copy
              </button>
              <button type="button" className={quiet} onClick={reloadTheirs}>
                Reload their version
              </button>
              <button type="button" className={quiet} onClick={() => setMessage("Autosave is paused until you save a copy or reload.")}>
                Keep editing
              </button>
            </div>
          </div>
        ) : null}

        {report && layout ? (
          <>
            <div className="mt-2 flex shrink-0 flex-wrap items-center gap-1 border-b border-zinc-200 pb-2" role="toolbar" aria-label="Formatting">
              <div ref={insertMenuRef} className="relative flex flex-wrap items-center gap-1">
                <button type="button" className={quiet} disabled={!canEdit} aria-expanded={insertMenu === "text"} aria-haspopup="menu" onClick={() => setInsertMenu((current) => (current === "text" ? null : "text"))}>
                  Add Text
                </button>
                <button type="button" className={quiet} disabled={!canEdit} aria-expanded={insertMenu === "image"} aria-haspopup="dialog" onClick={() => setInsertMenu((current) => (current === "image" ? null : "image"))}>
                  Add Image
                </button>
                {insertMenu === "text" ? <TextInsertMenu onChoose={addTextFormat} /> : null}
                {insertMenu === "image" ? (
                  <ImageInsertMenu onFile={(file) => void addImageFiles([file], selectedPage, true)} onCopied={addCopiedImage} />
                ) : null}
              </div>
              <span className="mx-1 hidden h-5 w-px bg-zinc-200 sm:block" aria-hidden="true" />
              <button type="button" title="Bold" className={toolbarBold ? iconOn : icon} aria-pressed={Boolean(toolbarBold)} disabled={!canEdit || !textTarget} onMouseDown={holdToolbar} onClick={() => applyPaint({ bold: !toolbarBold }, true)}>
                <span className="font-bold">B</span>
              </button>
              <button type="button" title="Italic" className={toolbarItalic ? iconOn : icon} aria-pressed={Boolean(toolbarItalic)} disabled={!canEdit || !textTarget} onMouseDown={holdToolbar} onClick={() => applyPaint({ italic: !toolbarItalic }, true)}>
                <span className="italic">I</span>
              </button>
              <button type="button" title="Underline" aria-label="Underline" className={toolbarUnderline ? iconOn : icon} aria-pressed={toolbarUnderline} disabled={!canEdit || !textTarget} onMouseDown={holdToolbar} onClick={() => applyPaint({ underline: !toolbarUnderline }, true)}>
                <Underline size={16} aria-hidden="true" />
              </button>
              <span className="mx-1 h-5 w-px bg-zinc-200" aria-hidden="true" />
              <select
                aria-label="Font family"
                title="Font family"
                disabled={!canEdit || !textTarget}
                value={toolbarFont}
                onMouseDown={rememberCaret}
                onChange={(event) => applyPaint({ fontFamily: event.target.value as ReportFont }, true)}
                className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-sm"
              >
                <option value="helvetica">Helvetica</option>
                <option value="times">Times</option>
                <option value="courier">Courier</option>
              </select>
              <select
                aria-label="Font size"
                title="Font size"
                disabled={!canEdit || !textTarget}
                value={toolbarSize}
                onMouseDown={rememberCaret}
                onChange={(event) => applyPaint({ fontSizePt: Number(event.target.value) }, true)}
                className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-sm"
              >
                {toolbarSizes.map((size) => (
                  <option key={size} value={size}>
                    {size} pt
                  </option>
                ))}
              </select>
              <span className="mx-1 h-5 w-px bg-zinc-200" aria-hidden="true" />
              {([
                ["left", AlignLeft],
                ["center", AlignCenter],
                ["right", AlignRight],
                ["justify", AlignJustify],
              ] as const).map(([align, Icon]) => (
                <button key={align} type="button" title={`Align ${align}`} aria-label={`Align ${align}`} className={toolbarAlign === align ? iconOn : icon} aria-pressed={toolbarAlign === align} disabled={!canEdit || !textTarget} onMouseDown={holdToolbar} onClick={() => applyPaint({ align }, true)}>
                  <Icon size={16} aria-hidden="true" />
                </button>
              ))}
              <span className="mx-1 h-5 w-px bg-zinc-200" aria-hidden="true" />
              <button type="button" title="Bulleted list" className={bodyTarget?.kind === "list" && bodyTarget.listKind !== "number" ? iconOn : icon} disabled={!canEdit || !bodyTarget} onMouseDown={holdToolbar} onClick={() => { if (!bodyTarget) return; updateBlock(bodyTarget.id, { kind: "list", listKind: "bullet" }); restoreCaret(); }}>
                •
              </button>
              <button type="button" title="Numbered list" className={bodyTarget?.kind === "list" && bodyTarget.listKind === "number" ? iconOn : icon} disabled={!canEdit || !bodyTarget} onMouseDown={holdToolbar} onClick={() => { if (!bodyTarget) return; updateBlock(bodyTarget.id, { kind: "list", listKind: "number" }); restoreCaret(); }}>
                1.
              </button>
            </div>
            <div className="mt-3 flex shrink-0 gap-2 lg:hidden">
              <button type="button" className={quiet} aria-expanded={drawer === "pages"} onClick={() => setDrawer((current) => (current === "pages" ? null : "pages"))}>
                Pages
              </button>
              <button type="button" className={quiet} aria-expanded={drawer === "properties"} onClick={() => setDrawer((current) => (current === "properties" ? null : "properties"))}>
                Properties
              </button>
            </div>
            <div className="relative mt-3 grid min-h-0 flex-1 gap-3 overflow-hidden lg:grid-cols-[9.5rem_minmax(0,1fr)_16rem]">
              <aside data-page-scroller="true" className="hidden min-h-0 overflow-y-auto overscroll-contain lg:block">{pagesPanel()}</aside>
              <div ref={scrollerRef} className="min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain rounded-2xl bg-zinc-100">
                <ReportCanvas
                  layout={layout}
                  activeKey={activeKey}
                  selectedPage={selectedPage}
                  canEdit={canEdit}
                  onAddPage={addSelectedPage}
                  onDeletePage={deleteSelectedPage}
                  onDuplicatePage={duplicateSelectedPage}
                  onSelectLine={selectLine}
                  onSelectImage={selectImage}
                  onSelectPage={selectPage}
                  onDuplicateSelection={duplicateSelection}
                  onDeleteSelection={deleteSelection}
                  onCoverValue={coverValueChange}
                  onCommitObject={commitObject}
                  blockText={Object.fromEntries((report?.blocks || []).map((block) => [block.id, block.text]))}
                  onSessionText={(blockId, text) => updateBlock(blockId, { text })}
                  cropActionsRef={cropActionsRef}
                  onCroppingChange={onImageCropping}
                  renderEditor={renderEditor}
                  dropPage={dropPage}
                  onDragOverPage={(pageIndex, event) => {
                    if (!canEdit) return;
                    const transfer = event.dataTransfer;
                    const fileDrag = [...transfer.items].some((item) => item.kind === "file") || transfer.files.length > 0;
                    if (!fileDrag) return;
                    event.preventDefault();
                    transfer.dropEffect = "copy";
                    setDropPage(pageIndex);
                  }}
                  onDragLeavePage={(pageIndex, event) => {
                    const next = event.relatedTarget;
                    if (next instanceof Node && event.currentTarget.contains(next)) return;
                    setDropPage((current) => (current === pageIndex ? null : current));
                  }}
                  onDropPage={(pageIndex, event) => {
                    event.preventDefault();
                    setDropPage(null);
                    if (!canEdit) return;
                    const files = [...event.dataTransfer.files];
                    if (files.length) void addImageFiles(files, pageIndex, false);
                  }}
                />
              </div>
              <aside className="hidden min-h-0 overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200 bg-white p-3 lg:block">{propertiesPanel()}</aside>
              {drawer ? (
                <div data-page-scroller="true" className={`absolute inset-x-0 z-20 overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200 bg-white p-3 shadow-lg lg:hidden ${drawer === "properties" ? "bottom-0 max-h-[42%]" : "top-0 max-h-[70%]"}`}>
                  {drawer === "pages" ? pagesPanel() : propertiesPanel()}
                </div>
              ) : null}
            </div>
          </>
        ) : initialProjectId && user ? (
          <p className="mt-6 text-sm text-zinc-600">Opening project…</p>
        ) : null}
      </div>
      {shareOpen && projectId ? (
        <ShareDialog projectId={projectId} members={members} onClose={() => setShareOpen(false)} onChanged={() => {
          if (user) {
            void readInstitutionProject(projectId, user.uid).then((project) => {
              if (project) setMembers(project.memberProfiles || {});
            });
          }
        }} />
      ) : null}
    </ProjectShell>
  );
}
