"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "firebase/auth";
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
import { RecentResumePreview } from "@/components/resume/RecentResumePreview";

const THUMB_FRAME =
  "relative w-full overflow-hidden rounded-xl bg-zinc-100 aspect-[210/297] shadow-[0_4px_16px_-6px_rgba(0,0,0,0.14)] ring-1 ring-zinc-200/80 transition-shadow duration-200 group-hover:shadow-[0_8px_22px_-8px_rgba(0,0,0,0.18)]";

const RECENTS_STRIP_GRID =
  "grid w-full grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 sm:gap-y-7 lg:grid-cols-4 xl:grid-cols-5";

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

function formatUpdated(ts: any) {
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
}

export default function ResumeHubRecents({
  user,
  onOpenRecent,
}: {
  user: User;
  onOpenRecent: (target: { docId: string; templateId?: string }) => void;
}) {
  const router = useRouter();
  const [recents, setRecents] = useState<RecentDoc[]>([]);
  const [recentsLoading, setRecentsLoading] = useState(true);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let showSpinner = true;
    const run = async () => {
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
  }, [user]);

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
    setRecents((prev) => prev.map((r) => (r.id === id ? { ...r, title } : r)));
  }, []);

  return (
    <>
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
                onClick={() =>
                  onOpenRecent({
                    docId: r.id,
                    templateId: r.sourceTemplateId || r.templateId,
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    onOpenRecent({
                      docId: r.id,
                      templateId: r.sourceTemplateId || r.templateId,
                    });
                  }
                }}
                className="group flex w-full cursor-pointer flex-col gap-1.5 border-0 bg-transparent p-0 text-left outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-zinc-400/50 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
              >
                <div className={THUMB_FRAME}>
                  <div className="absolute right-2 top-2 z-10" data-menu-root="1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setOpenMenuId((prev) => (prev === r.id ? null : r.id));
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
                            const srcRef = doc(db, "users", user.uid, "resume_docs", r.id);
                            const srcSnap = await getDoc(srcRef);
                            if (!srcSnap.exists()) return;
                            const srcData = srcSnap.data() as any;
                            const baseTitle = (srcData?.title || r.title || "Untitled Resume")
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
                            await setDoc(doc(db, "users", user.uid, "resume_docs", newId), payload, {
                              merge: false,
                            });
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
                            await deleteDoc(doc(db, "users", user.uid, "resume_docs", r.id));
                            setRecents((prev) => prev.filter((x) => x.id !== r.id));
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
    </>
  );
}
