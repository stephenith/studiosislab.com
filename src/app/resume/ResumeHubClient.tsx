"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";

import {
  collection,
  deleteDoc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query as fsQuery,
  serverTimestamp,
  setDoc,
  doc,
} from "firebase/firestore";
import { db } from "@/lib/firebaseData";
import { useAuth } from "@/lib/useAuth";
import { trackEvent } from "@/lib/analytics";
import {
  editorHrefForViewport,
  phoneEditorViewportMatch,
  type EditorOpenTarget,
} from "@/lib/editor/phoneEditorRoute";
import { beginGalleryEditorOpen, subscribeGalleryEditorOpen } from "@/lib/editor/galleryEditorOpen";

import NoiseBackground from "@/components/home/NoiseBackground";
import { HOME_LOGOS_LIGHT } from "@/components/home/homeLogoAssets";
import { useRuntimeResumeCatalog } from "@/lib/runtimeResumeCatalogClient";
import { RecentResumePreview } from "@/components/resume/RecentResumePreview";

const RESUME_GALLERY_HIDDEN_TEMPLATE_IDS = new Set(["t001", "t002", "t003"]);

function normalizeSearchText(input: string): string {
  return String(input || "")
    .toLowerCase()
    .replace(/[\/_\-&+]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function toCompactSearchText(input: string): string {
  return normalizeSearchText(input).replace(/\s+/g, "");
}

/** Thumbnail frame: subtle shadow + light ring (no heavy outer card). */
const THUMB_FRAME =
  "relative w-full overflow-hidden rounded-xl bg-zinc-100 aspect-[210/297] shadow-[0_4px_16px_-6px_rgba(0,0,0,0.14)] ring-1 ring-zinc-200/80 transition-shadow duration-200 group-hover:shadow-[0_8px_22px_-8px_rgba(0,0,0,0.18)]";

/** Same column breakpoints as templates; narrower max width shrinks strip tiles ~¼ vs full 7xl row. */
const RECENTS_STRIP_GRID =
  "grid w-full grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 sm:gap-y-7 lg:grid-cols-4 xl:grid-cols-5";

const TEMPLATE_GALLERY_GRID =
  "grid w-full grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";

const INITIAL_VISIBLE_TEMPLATE_COUNT = 12;
/** First two mobile rows stay eager; later gallery images stay lazy. */
const EAGER_TEMPLATE_COUNT = 4;
const TEMPLATE_THUMB_SIZES =
  "(min-width: 1280px) 224px, (min-width: 1024px) 22vw, (min-width: 640px) 30vw, calc((100vw - 3.5rem) / 2)";
const CREATE_BLANK_BUTTON_CLASS =
  "group mx-auto flex w-full max-w-xl items-center gap-3 rounded-xl border border-dashed border-zinc-300/90 bg-zinc-50/80 px-4 py-3.5 text-left shadow-none outline-none transition-colors hover:border-zinc-400 hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-400/50 focus-visible:ring-offset-2 focus-visible:ring-offset-white active:bg-zinc-100 sm:gap-4 sm:px-5 sm:py-4";

function templateNumericId(id: string): number {
  return Number(String(id).replace(/\D+/g, "")) || 0;
}

function CreateBlankButtonContent() {
  return (
    <>
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-xl font-semibold leading-none text-zinc-500 transition-colors group-hover:border-zinc-300 group-hover:text-zinc-700 sm:h-11 sm:w-11 sm:text-2xl"
        aria-hidden
      >
        +
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold leading-tight text-zinc-900 sm:text-base">
          Create blank
        </span>
        <span className="mt-0.5 block text-xs leading-snug text-zinc-500 sm:text-sm">
          Start from a clean canvas
        </span>
      </span>
    </>
  );
}

function TemplateThumbnail({
  templateId,
  templateTitle,
  templateThumb,
  loading,
  priority = false,
}: {
  templateId: string;
  templateTitle: string;
  templateThumb?: string;
  loading: "eager" | "lazy";
  priority?: boolean;
}) {
  const pngSrc = templateThumb?.endsWith(".png") ? templateThumb : `/templates/${templateId}.png`;
  const webpSrc =
    templateThumb?.endsWith(".webp") ? templateThumb : `/templates/${templateId}.webp`;
  const [src, setSrc] = useState(webpSrc || pngSrc);

  useEffect(() => {
    setSrc(webpSrc || pngSrc);
  }, [pngSrc, webpSrc]);

  return (
    <Image
      src={src}
      alt={`${templateTitle} preview`}
      fill
      sizes={TEMPLATE_THUMB_SIZES}
      className="object-cover"
      priority={priority}
      fetchPriority={priority ? "high" : "auto"}
      loading={priority ? undefined : loading}
      onError={() => {
        if (src !== pngSrc) setSrc(pngSrc);
      }}
    />
  );
}

type RecentDoc = {
  id: string;
  title?: string;
  templateId?: string;
  sourceTemplateId?: string;
  pageSize?: string;
  createdAt?: any;
  updatedAt?: any;

  thumbnail?: string;
  thumbnailRevision?: number;
  autosaveRevision?: number;
  pagesData?: any[] | null;
  canvasJson?: any;
};

export default function ResumeTemplatesPage() {
  const router = useRouter();
  const { user, authReady } = useAuth();

  const [queryText, setQueryText] = useState("");
  const [openingTemplateId, setOpeningTemplateId] = useState<string | null>(null);
  const [showDeferredTemplates, setShowDeferredTemplates] = useState(false);
  const { templates } = useRuntimeResumeCatalog();

  const [recents, setRecents] = useState<RecentDoc[]>([]);
  const [recentsLoading, setRecentsLoading] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Load recents
  useEffect(() => {
    let alive = true;
    let showSpinner = true;
    const run = async () => {
      if (!authReady || !user) {
        if (!alive) return;
        setRecents([]);
        setRecentsLoading(false);
        return;
      }
      try {
        if (!alive) return;
        if (showSpinner) setRecentsLoading(true);
        const q = fsQuery(
          collection(db, "users", user.uid, "resume_docs"),
          orderBy("updatedAt", "desc"),
          limit(4)
        );
        const snap = await getDocs(q);
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as any),
        })) as RecentDoc[];
        if (!alive) return;
        setRecents(items);
      } catch (e: any) {
        const msg = e?.message || "";
        if (e?.name === "AbortError" || msg.toLowerCase().includes("aborted")) {
          return;
        }
        console.warn("Failed to load recents:", e);
        if (!alive) return;
        setRecents([]);
      } finally {
        showSpinner = false;
        if (!alive) return;
        setRecentsLoading(false);
      }
    };

    void run();
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void run();
    };
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("focus", refreshIfVisible);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("focus", refreshIfVisible);
    };
  }, [authReady, user]);

  const filteredTemplates = useMemo(() => {
    const q = normalizeSearchText(queryText);
    const compactQ = toCompactSearchText(q);
    const seen = new Set<string>();

    return templates
      .filter((t) => {
        if (RESUME_GALLERY_HIDDEN_TEMPLATE_IDS.has(t.id) || seen.has(t.id)) return false;
        seen.add(t.id);
        if (!q) return true;
        const title = normalizeSearchText(t.title);
        const compactTitle = toCompactSearchText(t.title);
        return title.includes(q) || (compactQ.length > 0 && compactTitle.includes(compactQ));
      })
      .sort(
        (a, b) =>
          templateNumericId(b.id) - templateNumericId(a.id) || a.id.localeCompare(b.id)
      );
  }, [queryText, templates]);

  const templatesToRender = useMemo(
    () =>
      showDeferredTemplates
        ? filteredTemplates
        : filteredTemplates.slice(0, INITIAL_VISIBLE_TEMPLATE_COUNT),
    [filteredTemplates, showDeferredTemplates]
  );

  useEffect(() => {
    setShowDeferredTemplates(false);
    const id = window.requestAnimationFrame(() => {
      setShowDeferredTemplates(true);
    });
    return () => window.cancelAnimationFrame(id);
  }, [filteredTemplates]);

  const formatUpdated = (ts: any) => {
    try {
      const d: Date | null =
        ts?.toDate?.() instanceof Date
          ? ts.toDate()
          : ts instanceof Date
          ? ts
          : null;
      if (!d) return "";
      return d.toLocaleString(undefined, { day: "2-digit", month: "short" });
    } catch {
      return "";
    }
  };

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-menu-root="1"]')) return;
      setOpenMenuId(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const updateRecentTitle = useCallback(
    (id: string, title: string) => {
      setRecents((prev) =>
        prev.map((r) => (r.id === id ? { ...r, title } : r))
      );
    },
    []
  );

  const clearTemplateSearch = useCallback(() => {
    setQueryText("");
  }, []);

  const openEditor = useCallback(
    (target: EditorOpenTarget) => {
      if (!authReady) return;
      if (target.docId && !user) return;
      router.push(editorHrefForViewport(target, phoneEditorViewportMatch()));
    },
    [authReady, router, user]
  );

  const openTemplate = useCallback(
    (templateId: string, track = false) => {
      if (!authReady || openingTemplateId) return;
      setOpeningTemplateId(templateId);
      beginGalleryEditorOpen();
      if (track) {
        trackEvent("template_open", {
          template_id: templateId,
          surface: "resume_hub",
        });
      }
      openEditor({ templateId });
    },
    [authReady, openEditor, openingTemplateId]
  );

  useEffect(() => {
    return subscribeGalleryEditorOpen((open) => {
      if (!open) setOpeningTemplateId(null);
    });
  }, []);

  return (
    <main className="relative min-h-dvh w-full bg-white px-5 pb-20 pt-10 text-zinc-900 sm:pt-12">
      <NoiseBackground />
      <header className="relative z-10 flex items-center px-1 pb-4 sm:px-2 sm:pb-5">
        <Link href="/" className="relative block h-11 w-[min(100%,280px)] shrink-0">
          <Image
            src={HOME_LOGOS_LIGHT.header}
            alt="StudiosisLab — home"
            fill
            className="object-contain object-left"
            sizes="280px"
            priority
          />
        </Link>
      </header>

      <div className="relative z-10 mx-auto w-full max-w-7xl">
        <header className="px-1 pt-2 sm:px-2 sm:pt-4">
          <h1 className="font-heading text-2xl font-medium tracking-tight text-zinc-900 sm:text-3xl">
            Resume Templates
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600">
            {"Select > Edit > Download"}
          </p>
        </header>

        <form
          className="mx-auto mt-6 flex w-full max-w-xl items-center rounded-full border border-zinc-200 bg-white shadow-sm focus-within:border-zinc-300 focus-within:ring-2 focus-within:ring-violet-500/15"
          onSubmit={(event) => {
            event.preventDefault();
            setQueryText(queryText);
          }}
        >
          <label className="sr-only" htmlFor="resume-title-search">
            Search resume by title
          </label>
          <input
            id="resume-title-search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search resume by title"
            className="min-h-11 w-full rounded-full bg-transparent px-4 py-2.5 text-sm text-zinc-900 outline-none placeholder:text-zinc-400"
          />
          <button
            type="submit"
            aria-label="Search"
            className="mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 active:bg-zinc-200"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
          </button>
        </form>

        <section className="mt-6 w-full" aria-label="Create blank resume">
          {authReady ? (
            <button
              type="button"
              onClick={() => {
                trackEvent("resume_create_blank", { surface: user ? "resume_hub" : "resume_hub_guest" });
                openEditor({ blank: true });
              }}
              className={CREATE_BLANK_BUTTON_CLASS}
            >
              <CreateBlankButtonContent />
            </button>
          ) : (
            <div className={`${CREATE_BLANK_BUTTON_CLASS} invisible pointer-events-none`} aria-hidden="true">
              <CreateBlankButtonContent />
            </div>
          )}
        </section>

        {!!user && (
          <div className="mt-12 flex items-center justify-between gap-3 sm:mt-14">
            <h2 className="text-lg font-semibold tracking-tight">Recent resumes</h2>
            <button
              type="button"
              onClick={() => router.push("/resume/recents")}
              className="shrink-0 text-sm font-medium text-zinc-700 underline-offset-4 transition-colors hover:text-zinc-900 hover:underline"
            >
              View all
            </button>
          </div>
        )}

        {!!user && (
          <section
            className={`${RECENTS_STRIP_GRID} mx-auto mt-8 max-w-[60rem] sm:mt-10`}
            aria-label="Recent resumes"
          >
            {recentsLoading ? (
              <div className="flex flex-col gap-1.5">
                <div className={`${THUMB_FRAME} animate-pulse bg-zinc-100`} />
                <div className="h-3.5 w-28 max-w-full rounded bg-zinc-100" />
                <div className="h-3 w-16 max-w-full rounded bg-zinc-100" />
                <div className="text-[11px] text-zinc-500">Loading recent…</div>
              </div>
            ) : (
                recents.map((r) => {
                  return (
                    <div
                      key={r.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => openEditor({ docId: r.id, templateId: r.sourceTemplateId || r.templateId })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          openEditor({ docId: r.id, templateId: r.sourceTemplateId || r.templateId });
                        }
                      }}
                      className="group flex w-full cursor-pointer flex-col gap-1.5 border-0 bg-transparent p-0 text-left outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-zinc-400/50 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                    >
                      <div className={THUMB_FRAME}>
                          <div
                            className="absolute right-2 top-2 z-10"
                            data-menu-root="1"
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setOpenMenuId((prev) =>
                                  prev === r.id ? null : r.id
                                );
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200 bg-white text-lg leading-none text-zinc-700 shadow-sm hover:bg-zinc-50"
                              aria-label="Open menu"
                            >
                              ⋯
                            </button>
                            {openMenuId === r.id && (
                              <div className="absolute right-0 top-9 w-40 rounded-lg border border-zinc-200 bg-white py-1 text-sm shadow-lg">
                                <button
                                  type="button"
                                  onClick={async (e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const current = r.title?.toString().trim() || "Untitled Resume";
                                    const next = window.prompt("Rename resume", current);
                                    if (!next || !next.trim()) return;
                                    if (!user) return;
                                    await setDoc(
                                      doc(db, "users", user.uid, "resume_docs", r.id),
                                      { title: next.trim(), updatedAt: serverTimestamp() },
                                      { merge: true }
                                    );
                                    updateRecentTitle(r.id, next.trim());
                                    setOpenMenuId(null);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-zinc-50"
                                >
                                  Rename
                                </button>
                                <button
                                  type="button"
                                  onClick={async (e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    if (!user) return;
                                    const srcRef = doc(
                                      db,
                                      "users",
                                      user.uid,
                                      "resume_docs",
                                      r.id
                                    );
                                    const srcSnap = await getDoc(srcRef);
                                    if (!srcSnap.exists()) return;
                                    const srcData = srcSnap.data() as any;
                                    const baseTitle = (
                                      srcData?.title ||
                                      r.title ||
                                      "Untitled Resume"
                                    )
                                      .toString()
                                      .trim();
                                    const newTitle = `Copy - ${baseTitle}`;
                                    const tpl = String(
                                      srcData?.sourceTemplateId ||
                                        srcData?.templateId ||
                                        r.sourceTemplateId ||
                                        r.templateId ||
                                        "blank"
                                    );
                                    const newId =
                                      typeof crypto !== "undefined" && crypto.randomUUID
                                        ? crypto.randomUUID()
                                        : String(Date.now());
                                    const payload: any = {
                                      ...srcData,
                                      title: newTitle,
                                      templateId: tpl,
                                      sourceTemplateId: tpl,
                                      createdAt: serverTimestamp(),
                                      updatedAt: serverTimestamp(),
                                    };
                                    await setDoc(
                                      doc(db, "users", user.uid, "resume_docs", newId),
                                      payload,
                                      { merge: false }
                                    );
                                    setRecents((prev) => {
                                      const local = {
                                        id: newId,
                                        ...payload,
                                        createdAt: new Date(),
                                        updatedAt: new Date(),
                                      };
                                      return [local, ...prev.filter((x) => x.id !== newId)].slice(0, 4);
                                    });
                                    setOpenMenuId(null);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-zinc-50"
                                >
                                  Duplicate
                                </button>
                                <button
                                  type="button"
                                  onClick={async (e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    if (!user) return;
                                    await deleteDoc(
                                      doc(db, "users", user.uid, "resume_docs", r.id)
                                    );
                                    setRecents((prev) =>
                                      prev.filter((x) => x.id !== r.id)
                                    );
                                    setOpenMenuId(null);
                                  }}
                                  className="w-full px-3 py-2 text-left text-red-600 hover:bg-red-50"
                                >
                                  Delete
                                </button>
                              </div>
                            )}
                          </div>
                          <RecentResumePreview doc={r} />
                      </div>

                      <div className="min-w-0 pt-0.5">
                        <div className="text-xs font-semibold leading-tight text-zinc-900 truncate sm:text-sm">
                          {r.title?.toString()?.trim() ? r.title : "Untitled Resume"}
                        </div>
                        <div className="mt-0.5 text-[10px] text-zinc-500 sm:text-[11px]">
                          Recent • {formatUpdated(r.updatedAt) || "—"}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
          </section>
        )}

        <section className="mt-10 sm:mt-12" aria-label="Resume templates">
          {filteredTemplates.length === 0 ? (
            <div className="mx-auto flex max-w-md flex-col items-center rounded-2xl border border-zinc-200/90 bg-zinc-50/80 px-6 py-10 text-center shadow-sm">
              <h3 className="font-heading text-lg font-semibold tracking-tight text-zinc-900">
                No templates found
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                No resume title matches that search.
              </p>
              <button
                type="button"
                onClick={clearTemplateSearch}
                className="mt-6 rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800"
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className={`${TEMPLATE_GALLERY_GRID}`}>
              {templatesToRender.map((template, index) => {
                const isAnyTemplateOpening = openingTemplateId !== null;
                const isLcpPreview = index === 0;
                const loadingMode: "eager" | "lazy" =
                  isLcpPreview || index < EAGER_TEMPLATE_COUNT ? "eager" : "lazy";

                return (
                  <button
                    key={template.id}
                    type="button"
                    disabled={!authReady || isAnyTemplateOpening}
                    onClick={() => openTemplate(template.id, true)}
                    className={`group flex w-full flex-col gap-2 border-0 bg-transparent p-0 text-left shadow-none outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/50 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed ${
                      isAnyTemplateOpening ? "cursor-wait opacity-80" : ""
                    }`}
                  >
                    <div className={THUMB_FRAME}>
                      <TemplateThumbnail
                        templateId={template.id}
                        templateTitle={template.title}
                        templateThumb={template.thumb}
                        loading={loadingMode}
                        priority={isLcpPreview}
                      />
                    </div>
                    <div className="min-w-0 pt-0.5">
                      <div className="text-sm font-semibold leading-tight text-zinc-900">{template.title}</div>
                      <div className="mt-0.5 text-xs text-zinc-500">{template.category}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <footer className="mt-20 text-center text-sm text-zinc-500">
          designed and powered by Studiosis
        </footer>
      </div>
    </main>
  );
}
