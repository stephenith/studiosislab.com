"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { auth } from "@/lib/firebaseAuth";
import { useAuth } from "@/lib/useAuth";
import { projectApi } from "@/lib/institutionProjects/clientApi";
import { embedReportImages } from "@/lib/institutionProjects/embedImages";
import { exportReportPdf } from "@/lib/institutionProjects/exportPdf";
import { layoutReport } from "@/lib/institutionProjects/layout";
import { addBlankPageAfter, deleteReportPage, duplicateReportPage } from "@/lib/institutionProjects/pageActions";
import { roleAllows } from "@/lib/institutionProjects/permissions";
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
  type CoverFields,
  type InstitutionReport,
  type PageMarginsMm,
  type ProjectRole,
  type ReportBlock,
  type ReportFont,
  type TextAlign,
} from "@/lib/institutionProjects/types";
import ProjectShell from "./ProjectShell";
import ReportCanvas from "./ReportCanvas";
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
  const [activeId, setActiveId] = useState<string | null>(null);
  const [anchorId, setAnchorId] = useState<string | null>(initialReport?.blocks.find((block) => block.kind !== "pageBreak")?.id || null);
  const [selectedPage, setSelectedPage] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<"local" | "saving" | "saved" | "error" | "conflict">("local");
  const [conflict, setConflict] = useState<StoredProject | null>(null);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [drawer, setDrawer] = useState<"pages" | "properties" | null>(null);
  const [panel, setPanel] = useState<"page" | "cover" | "text" | "image">("page");
  const [clipboard, setClipboard] = useState<ReportBlock | null>(null);
  const [pageUndo, setPageUndo] = useState<{ report: InstitutionReport; page: number } | null>(null);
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

  const layout = useMemo(() => (report ? layoutReport(report) : null), [report]);
  const active = report?.blocks.find((block) => block.id === activeId) || null;

  const mark = useCallback((recipe: (current: InstitutionReport) => InstitutionReport, undo?: { report: InstitutionReport; page: number } | null) => {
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
      setMessage(error instanceof Error ? error.message : "Could not save this project.");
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
      blocks: current.blocks.map((block) => (block.id === id ? { ...block, ...patch } : block)),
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

  function onEnter(event: KeyboardEvent<HTMLTextAreaElement>, block: ReportBlock) {
    if (event.key !== "Enter" || !report) return;
    if (block.kind === "list") return;
    if (event.shiftKey) return;
    event.preventDefault();
    const caret = event.currentTarget.selectionStart || 0;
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

  async function addImage(file: File | undefined, target: "logo" | "page") {
    if (!file || !canEdit) return;
    try {
      const src = await readFile(file);
      if (!src.startsWith("data:image/")) {
        setMessage("Use a JPEG, PNG, WebP, or GIF image.");
        return;
      }
      if (target === "logo") {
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
        return;
      }
      const size = await imageSize(src);
      insertAfter({
        id: newBlockId(),
        kind: "image",
        text: "",
        image: { src, storagePath: null, widthMm: size.widthMm, heightMm: size.heightMm, alt: file.name || "Report image" },
      });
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

  const firstLine = layout?.pages
    .flatMap((page) => page.lines.filter((line) => line.blockId === activeId).map((line) => ({ pageIndex: page.index, line })))
    .at(0);

  const editorNode =
    panel === "text" && canEdit && active && firstLine && (active.kind === "paragraph" || active.kind === "heading" || active.kind === "list") && report ? (
      <textarea
        aria-label="Edit selected text"
        value={active.text}
        onChange={(event) => updateBlock(active.id, { text: event.target.value })}
        onKeyDown={(event) => onEnter(event, active)}
        onClick={(event) => event.stopPropagation()}
        className="absolute resize-none overflow-hidden bg-transparent text-zinc-900 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600"
        style={{
          left: `${report.marginsMm.left}mm`,
          top: `${firstLine.line.y - firstLine.line.fontSizePt * PT_TO_MM}mm`,
          width: `${210 - report.marginsMm.left - report.marginsMm.right}mm`,
          minHeight: "8mm",
          fontSize: `${firstLine.line.fontSizePt}pt`,
          fontFamily: active.fontFamily === "times" ? '"Times New Roman", Times, serif' : active.fontFamily === "courier" ? '"Courier New", Courier, monospace' : "Helvetica, Arial, sans-serif",
          fontWeight: active.bold || active.kind === "heading" ? 700 : 400,
          fontStyle: active.italic ? "italic" : "normal",
          textDecoration: active.underline ? "underline" : "none",
          textAlign: active.align || "left",
          lineHeight: 1.35,
        }}
      />
    ) : null;

  function duplicateImage() {
    if (!active || active.kind !== "image" || !active.image) return;
    const copy: ReportBlock = { ...active, id: newBlockId(), image: { ...active.image } };
    insertAfter(copy);
    setPanel("image");
  }

  function resizeImage(widthMm: number) {
    if (!active?.image) return;
    const ratio = active.image.heightMm / Math.max(0.1, active.image.widthMm);
    const width = Math.min(170, Math.max(20, widthMm));
    updateBlock(active.id, { image: { ...active.image, widthMm: width, heightMm: Math.round(width * ratio * 10) / 10 } });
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
    scrollToPage(nextPage);
  }

  function deleteSelectedPage() {
    if (!report || !canEdit || !layout) return;
    const page = layout.pages[selectedPage];
    if (!page) return;
    const prompt = page.kind === "cover"
      ? "Delete this cover? The rest of the report stays. You can undo this."
      : layout.pages.length === 1
        ? "Delete this page? This is the last page, so the report will keep one blank page."
        : "Delete this page? The text and images on it will be removed. Other pages stay.";
    if (!window.confirm(prompt)) return;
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
    setPanel(layout?.pages[selectedPage]?.kind === "cover" ? "cover" : "page");
    setActiveId(null);
    scrollToPage(nextPage);
  }

  function undoPageAction() {
    if (!pageUndo || !canEdit) return;
    const point = pageUndo;
    const count = layoutReport(point.report).pages.length;
    const page = Math.min(point.page, Math.max(0, count - 1));
    mark(() => point.report, null);
    setSelectedPage(page);
    setPanel("page");
    setActiveId(null);
    scrollToPage(page);
  }

  function deleteImage() {
    if (!active || active.kind !== "image") return;
    const id = active.id;
    mark((current) => ({ ...current, blocks: current.blocks.filter((block) => block.id !== id) }));
    setActiveId(null);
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
              className={`block w-full rounded-xl p-1.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 ${selected ? "bg-green-50" : "bg-transparent"}`}
              onClick={() => {
                setSelectedPage(page.index);
                setPanel(page.kind === "cover" ? "cover" : "page");
                setActiveId(null);
                scrollToPage(page.index);
              }}
            >
              <span className={`block aspect-[210/297] overflow-hidden rounded-md border bg-white p-1.5 shadow-sm ${selected ? "border-[#86efac]" : "border-zinc-200"}`}>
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

  function coverFields() {
    if (!report) return null;
    const copyIndex = selectedCoverIndex();
    const fields = copyIndex == null ? report.cover : report.blocks[copyIndex]?.cover || report.cover;
    const field = (key: keyof CoverFields, label: string) => (
      <label key={key} className="block text-xs font-medium text-zinc-700">
        {label}
        <input
          value={String(fields[key] || "")}
          disabled={!canEdit}
          onChange={(event) => {
            const value = event.target.value;
            if (copyIndex == null) {
              mark((current) => ({ ...current, cover: { ...current.cover, [key]: value } }));
              return;
            }
            mark((current) => {
              const blocks = current.blocks.slice();
              const block = blocks[copyIndex];
              if (!block || block.kind !== "coverPage" || !block.cover) return current;
              blocks[copyIndex] = { ...block, cover: { ...block.cover, [key]: value } };
              return { ...current, blocks };
            });
          }}
          className="mt-1 w-full rounded-lg border border-zinc-300 px-2 py-1.5 text-sm disabled:bg-zinc-50"
        />
      </label>
    );
    return (
      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-zinc-900">Cover</h2>
        {field("institution", "Institution name")}
        {field("projectTitle", "Project title")}
        {field("studentName", "Student name")}
        {field("studentId", "Student ID or roll number")}
        {field("course", "Course")}
        {field("department", "Department")}
        {field("supervisor", "Supervisor or guide")}
        {field("academicYear", "Academic year")}
        <label className={`${quiet} mt-2 w-full`}>
          Institution logo
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" disabled={!canEdit} onChange={(event) => void addImage(event.target.files?.[0], "logo")} />
        </label>
      </div>
    );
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
        <div className="mt-4 space-y-2">
          <label className={`${quiet} w-full`}>
            Add image
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" disabled={!canEdit} onChange={(event) => void addImage(event.target.files?.[0], "page")} />
          </label>
          {role === "owner" && projectId ? (
            <button type="button" className={`${quiet} w-full`} onClick={() => void removeProject()}>
              Delete project
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  function textSettings() {
    if (!active) return null;
    return (
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-zinc-900">Text</h2>
        <label className="block text-xs font-medium text-zinc-700">
          Font
          <select
            aria-label="Font family"
            disabled={!canEdit}
            value={active.fontFamily || "helvetica"}
            onChange={(event) => updateBlock(active.id, { fontFamily: event.target.value as ReportFont })}
            className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm"
          >
            <option value="helvetica">Helvetica</option>
            <option value="times">Times</option>
            <option value="courier">Courier</option>
          </select>
        </label>
        <label className="block text-xs font-medium text-zinc-700">
          Size
          <select
            aria-label="Font size"
            disabled={!canEdit}
            value={active.fontSizePt || (active.kind === "heading" ? 16 : 11)}
            onChange={(event) => updateBlock(active.id, { fontSizePt: Number(event.target.value) })}
            className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm"
          >
            {[10, 11, 12, 14, 16, 18, 22].map((size) => (
              <option key={size} value={size}>
                {size} pt
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={pressed(Boolean(active.bold))} aria-pressed={Boolean(active.bold)} disabled={!canEdit} onClick={() => updateBlock(active.id, { bold: !active.bold })}>
            Bold
          </button>
          <button type="button" className={pressed(Boolean(active.italic))} aria-pressed={Boolean(active.italic)} disabled={!canEdit} onClick={() => updateBlock(active.id, { italic: !active.italic })}>
            Italic
          </button>
          <button type="button" className={pressed(Boolean(active.underline))} aria-pressed={Boolean(active.underline)} disabled={!canEdit} onClick={() => updateBlock(active.id, { underline: !active.underline })}>
            Underline
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["left", "center", "right", "justify"] as TextAlign[]).map((align) => (
            <button key={align} type="button" title={align} className={pressed(active.align === align)} aria-pressed={active.align === align} disabled={!canEdit} onClick={() => updateBlock(active.id, { align })}>
              {align}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={pressed(active.kind === "list" && active.listKind !== "number")} disabled={!canEdit} onClick={() => updateBlock(active.id, { kind: "list", listKind: "bullet" })}>
            Bullets
          </button>
          <button type="button" className={pressed(active.kind === "list" && active.listKind === "number")} disabled={!canEdit} onClick={() => updateBlock(active.id, { kind: "list", listKind: "number" })}>
            Numbered
          </button>
          <button type="button" className={pressed(active.kind === "heading")} disabled={!canEdit} onClick={() => updateBlock(active.id, { kind: "heading", level: 1 })}>
            Heading
          </button>
          <button type="button" className={pressed(active.kind === "paragraph")} disabled={!canEdit} onClick={() => updateBlock(active.id, { kind: "paragraph" })}>
            Paragraph
          </button>
        </div>
      </div>
    );
  }

  function imageSettings() {
    if (!active?.image) return null;
    return (
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-zinc-900">Image</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={quiet} disabled={!canEdit} onClick={duplicateImage}>
            Duplicate
          </button>
          <button type="button" className={quiet} disabled={!canEdit} onClick={() => setClipboard(structuredClone(active))}>
            Copy
          </button>
          <button type="button" className={quiet} disabled={!canEdit || !clipboard || clipboard.kind !== "image"} onClick={() => clipboard && insertAfter({ ...clipboard, id: newBlockId(), image: clipboard.image ? { ...clipboard.image } : undefined })}>
            Paste
          </button>
          <button type="button" className={quiet} disabled={!canEdit} onClick={deleteImage}>
            Delete
          </button>
        </div>
        <label className="block text-xs font-medium text-zinc-700">
          Width
          <input
            type="range"
            min={20}
            max={170}
            disabled={!canEdit}
            value={Math.round(active.image.widthMm)}
            aria-label="Image width"
            onChange={(event) => resizeImage(Number(event.target.value))}
            className="mt-2 w-full"
          />
          <span className="mt-1 block text-zinc-500">{Math.round(active.image.widthMm)} × {Math.round(active.image.heightMm)} mm</span>
        </label>
      </div>
    );
  }

  function propertiesPanel() {
    if (panel === "cover") return coverFields();
    if (panel === "text" && active && active.kind !== "image") return textSettings();
    if (panel === "image" && active?.kind === "image") return imageSettings();
    return pageSettings();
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
              <button type="button" title="Bold" className={active?.bold ? iconOn : icon} aria-pressed={Boolean(active?.bold)} disabled={!canEdit || !active || active.kind === "image"} onClick={() => active && updateBlock(active.id, { bold: !active.bold })}>
                <span className="font-bold">B</span>
              </button>
              <button type="button" title="Italic" className={active?.italic ? iconOn : icon} aria-pressed={Boolean(active?.italic)} disabled={!canEdit || !active || active.kind === "image"} onClick={() => active && updateBlock(active.id, { italic: !active.italic })}>
                <span className="italic">I</span>
              </button>
              <button type="button" title="Underline" className={active?.underline ? iconOn : icon} aria-pressed={Boolean(active?.underline)} disabled={!canEdit || !active || active.kind === "image"} onClick={() => active && updateBlock(active.id, { underline: !active.underline })}>
                <span className="underline">U</span>
              </button>
              <span className="mx-1 h-5 w-px bg-zinc-200" aria-hidden="true" />
              <select
                aria-label="Font family"
                title="Font family"
                disabled={!canEdit || !active || active.kind === "image"}
                value={active?.fontFamily || "helvetica"}
                onChange={(event) => active && updateBlock(active.id, { fontFamily: event.target.value as ReportFont })}
                className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-sm"
              >
                <option value="helvetica">Helvetica</option>
                <option value="times">Times</option>
                <option value="courier">Courier</option>
              </select>
              <select
                aria-label="Font size"
                title="Font size"
                disabled={!canEdit || !active || active.kind === "image"}
                value={active?.fontSizePt || (active?.kind === "heading" ? 16 : 11)}
                onChange={(event) => active && updateBlock(active.id, { fontSizePt: Number(event.target.value) })}
                className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-sm"
              >
                {[10, 11, 12, 14, 16, 18, 22].map((size) => (
                  <option key={size} value={size}>
                    {size} pt
                  </option>
                ))}
              </select>
              <span className="mx-1 h-5 w-px bg-zinc-200" aria-hidden="true" />
              {(["left", "center", "right", "justify"] as TextAlign[]).map((align) => (
                <button key={align} type="button" title={`Align ${align}`} className={active?.align === align ? iconOn : icon} aria-pressed={active?.align === align} disabled={!canEdit || !active || active.kind === "image"} onClick={() => active && updateBlock(active.id, { align })}>
                  {align === "left" ? "L" : align === "center" ? "C" : align === "right" ? "R" : "J"}
                  <span className="sr-only">{align}</span>
                </button>
              ))}
              <span className="mx-1 h-5 w-px bg-zinc-200" aria-hidden="true" />
              <button type="button" title="Bulleted list" className={active?.kind === "list" && active.listKind !== "number" ? iconOn : icon} disabled={!canEdit || !active || active.kind === "image"} onClick={() => active && updateBlock(active.id, { kind: "list", listKind: "bullet" })}>
                •
              </button>
              <button type="button" title="Numbered list" className={active?.kind === "list" && active.listKind === "number" ? iconOn : icon} disabled={!canEdit || !active || active.kind === "image"} onClick={() => active && updateBlock(active.id, { kind: "list", listKind: "number" })}>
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
                  activeBlockId={canEdit ? activeId : null}
                  selectedPage={selectedPage}
                  canEdit={canEdit}
                  onAddPage={addSelectedPage}
                  onDeletePage={deleteSelectedPage}
                  onDuplicatePage={duplicateSelectedPage}
                  onSelectBlock={(blockId, pageIndex) => {
                    setSelectedPage(pageIndex);
                    const block = report.blocks.find((item) => item.id === blockId);
                    if (blockId === "cover" || blockId === "cover-logo" || block?.kind === "coverPage") {
                      setPanel("cover");
                      setActiveId(null);
                      return;
                    }
                    setAnchorId(blockId);
                    setActiveId(blockId);
                    setPanel(block?.kind === "image" ? "image" : "text");
                  }}
                  onSelectPage={(pageIndex) => {
                    setSelectedPage(pageIndex);
                    setPanel(layout.pages[pageIndex]?.kind === "cover" ? "cover" : "page");
                    setActiveId(null);
                  }}
                  activeEditor={editorNode ? { pageIndex: firstLine?.pageIndex || 0, node: editorNode } : null}
                />
              </div>
              <aside className="hidden min-h-0 overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200 bg-white p-3 lg:block">{propertiesPanel()}</aside>
              {drawer ? (
                <div data-page-scroller="true" className="absolute inset-x-0 top-0 z-20 max-h-[70%] overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200 bg-white p-3 shadow-lg lg:hidden">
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
