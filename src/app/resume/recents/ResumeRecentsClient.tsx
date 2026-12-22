"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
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
import { getLoginRedirectUrl } from "@/lib/safeNextPath";
import { editorHrefForViewport, phoneEditorViewportMatch } from "@/lib/editor/phoneEditorRoute";

import NoiseBackground from "@/components/home/NoiseBackground";
import { RecentResumePreview } from "@/components/resume/RecentResumePreview";

const THUMB_FRAME =
  "relative w-full overflow-hidden rounded-xl bg-zinc-100 aspect-[210/297] shadow-[0_4px_16px_-6px_rgba(0,0,0,0.14)] ring-1 ring-zinc-200/80 transition-shadow duration-200 group-hover:shadow-[0_8px_22px_-8px_rgba(0,0,0,0.18)]";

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

type RecentsListStatus = "loading" | "ready" | "error";

function readUserUid(user: { uid?: string } | null): string {
  return typeof user?.uid === "string" ? user.uid.trim() : "";
}

export default function ResumeRecentsPage() {
  const router = useRouter();
  const { user, authReady } = useAuth();
  const uid = readUserUid(user);

  const [recents, setRecents] = useState<RecentDoc[]>([]);
  const [listStatus, setListStatus] = useState<RecentsListStatus>("loading");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const listStatusRef = useRef(listStatus);
  listStatusRef.current = listStatus;

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      router.replace(getLoginRedirectUrl());
    }
  }, [authReady, user, router]);

  const loadRecents = useCallback(
    async (showLoading: boolean) => {
      if (!authReady || !uid) return;
      const requestId = ++requestSeqRef.current;
      const requestUid = uid;
      if (showLoading) setListStatus("loading");
      try {
        const q = fsQuery(
          collection(db, "users", requestUid, "resume_docs"),
          orderBy("updatedAt", "desc"),
          limit(20)
        );
        const snap = await getDocs(q);
        if (requestSeqRef.current !== requestId) return;
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as any),
        })) as RecentDoc[];
        setRecents(items);
        setListStatus("ready");
      } catch (e: any) {
        if (requestSeqRef.current !== requestId) return;
        console.warn("Failed to load recents:", e);
        setListStatus("error");
      }
    },
    [authReady, uid]
  );

  useEffect(() => {
    if (!authReady || !uid) {
      requestSeqRef.current += 1;
      if (authReady && user && !uid) setListStatus("error");
      return;
    }

    setRecents([]);
    setListStatus("loading");
    void loadRecents(true);

    const refreshIfVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (listStatusRef.current !== "ready") return;
      void loadRecents(false);
    };
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("focus", refreshIfVisible);
    return () => {
      requestSeqRef.current += 1;
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("focus", refreshIfVisible);
    };
  }, [authReady, uid, user, loadRecents]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-menu-root="1"]')) return;
      setOpenMenuId(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const updateRecentTitle = useCallback((id: string, title: string) => {
    setRecents((prev) =>
      prev.map((r) => (r.id === id ? { ...r, title } : r))
    );
  }, []);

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

  if (!authReady) {
    return (
      <main className="min-h-screen flex items-center justify-center text-zinc-700">
        Loading…
      </main>
    );
  }

  if (!user) return null;

  return (
    <main className="relative min-h-dvh w-full bg-white px-5 pb-20 pt-5 text-zinc-900">
      <NoiseBackground />
      <div className="relative z-10 mx-auto w-full max-w-7xl">
        <header className="text-center">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
            Recent resumes
          </h1>
          <p className="mt-3 text-sm text-zinc-600 sm:text-base">
            Your saved resumes, most recent first.
          </p>
        </header>

        <section className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {/* Create blank */}
          <button
            type="button"
            onClick={() => {
              trackEvent("resume_create_blank", { surface: "resume_recents" });
              router.push(editorHrefForViewport({ blank: true }, phoneEditorViewportMatch()));
            }}
            className="group flex w-full flex-col gap-2 border-0 bg-transparent p-0 text-left shadow-none outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/50 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
          >
            <div
              className={`${THUMB_FRAME} flex items-center justify-center border border-dashed border-zinc-300/90 bg-zinc-50/80 text-3xl font-semibold text-zinc-400 transition-colors group-hover:border-zinc-400 group-hover:text-zinc-600 sm:text-4xl`}
            >
              +
            </div>
            <div className="min-w-0 pt-0.5">
              <div className="text-sm font-semibold leading-tight text-zinc-900">Create blank</div>
              <div className="mt-0.5 text-xs text-zinc-500">Start from a clean canvas.</div>
            </div>
          </button>

          {listStatus === "loading" ? (
            <div className="flex flex-col gap-2">
              <div className={`${THUMB_FRAME} animate-pulse bg-zinc-100`} />
              <div className="h-4 w-32 max-w-full rounded bg-zinc-100" />
              <div className="h-3 w-20 max-w-full rounded bg-zinc-100" />
              <div className="text-xs text-zinc-500">Loading recent…</div>
            </div>
          ) : listStatus === "error" ? (
            <div className="flex flex-col justify-center gap-3 rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-5">
              <div className="text-sm font-semibold leading-tight text-zinc-900">
                Could not load saved resumes
              </div>
              <div className="text-xs text-zinc-500">
                The list could not be read. Your saved resumes were not changed.
              </div>
              <button
                type="button"
                onClick={() => {
                  void loadRecents(true);
                }}
                className="inline-flex min-h-11 w-fit items-center rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800"
              >
                Retry
              </button>
            </div>
          ) : recents.length === 0 ? (
            <div className="flex flex-col justify-center gap-2 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 px-4 py-5">
              <div className="text-sm font-semibold leading-tight text-zinc-900">
                No saved resumes yet
              </div>
              <div className="text-xs text-zinc-500">
                Create a blank resume or open a template to start.
              </div>
            </div>
          ) : (
            recents.map((r) => {
              return (
                <div
                  key={r.id}
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    router.push(
                      editorHrefForViewport(
                        { docId: r.id, templateId: r.sourceTemplateId || r.templateId },
                        phoneEditorViewportMatch()
                      )
                    )
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      router.push(
                        editorHrefForViewport(
                          { docId: r.id, templateId: r.sourceTemplateId || r.templateId },
                          phoneEditorViewportMatch()
                        )
                      );
                    }
                  }}
                  className="group flex w-full cursor-pointer flex-col gap-2 border-0 bg-transparent p-0 text-left outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-zinc-400/50 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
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
                                const current =
                                  r.title?.toString().trim() ||
                                  "Untitled Resume";
                                const next = window.prompt(
                                  "Rename resume",
                                  current
                                );
                                if (!next || !next.trim()) return;
                                if (!user) return;
                                await setDoc(
                                  doc(
                                    db,
                                    "users",
                                    user.uid,
                                    "resume_docs",
                                    r.id
                                  ),
                                  {
                                    title: next.trim(),
                                    updatedAt: serverTimestamp(),
                                  },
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
                                  typeof crypto !== "undefined" &&
                                  crypto.randomUUID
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
                                  doc(
                                    db,
                                    "users",
                                    user.uid,
                                    "resume_docs",
                                    newId
                                  ),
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
                                  return [
                                    local,
                                    ...prev.filter((x) => x.id !== newId),
                                  ].slice(0, 20);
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
                                  doc(
                                    db,
                                    "users",
                                    user.uid,
                                    "resume_docs",
                                    r.id
                                  )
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
                    <div className="text-sm font-semibold leading-tight text-zinc-900 truncate">
                      {r.title?.toString()?.trim() ? r.title : "Untitled Resume"}
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-500">
                      Recent • {formatUpdated(r.updatedAt) || "—"}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </section>

        <footer className="mt-20 text-center text-sm text-zinc-500">
          designed and powered by Studiosis
        </footer>
      </div>
    </main>
  );
}
