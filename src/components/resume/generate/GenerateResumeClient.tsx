"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { trackEvent } from "@/lib/analytics";
import { useAuth } from "@/lib/useAuth";
import { editorHrefForViewport, phoneEditorViewportMatch } from "@/lib/editor/phoneEditorRoute";
import {
  GENERATION_TEMPLATE_IDS,
  generationDesign,
  isGenerationTemplateId,
  loadGenerationTemplate,
  type GenerationTemplateId,
} from "@/lib/resumeGenerate/designs";
import { localDictationAvailable, startLocalDictation } from "@/lib/resumeGenerate/dictation";
import { createGeneratedDraftId, writeGeneratedEditorDrafts } from "@/lib/resumeGenerate/drafts";
import { defaultSelection, mapGeneratedResume, type OverflowWarning, type UnplacedFact } from "@/lib/resumeGenerate/mapGeneratedResume";
import { extractPdfTextInBrowser, pdfFallbackMessage } from "@/lib/resumeGenerate/pdfText";
import { mergePdfSuggestion } from "@/lib/resumeGenerate/pdfSuggest";
import {
  blankJob,
  createEntryId,
  emptyResumeProfile,
  jobHasContent,
  type ResumeProfile,
  type ResumeSelection,
} from "@/lib/resumeGenerate/profile";
import {
  activeGenerateSessionId,
  emptyGenerateSession,
  readGenerateSession,
  saveGenerateSession,
  type GenerateStep,
  type StoredGenerateSession,
} from "@/lib/resumeGenerate/profileStore";
import ResumeGeneratePreview from "@/components/resume/generate/ResumeGeneratePreview";

const fieldClass =
  "mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20";

export default function GenerateResumeClient() {
  const router = useRouter();
  const { user } = useAuth();
  const [session, setSession] = useState<StoredGenerateSession | null>(null);
  const [dictationReady, setDictationReady] = useState(false);
  const [dictationTarget, setDictationTarget] = useState<string | null>(null);
  const [dictationNote, setDictationNote] = useState("");
  const [pdfNote, setPdfNote] = useState("");
  const [pdfReading, setPdfReading] = useState(false);
  const [editError, setEditError] = useState("");
  const [opening, setOpening] = useState(false);
  const [mapped, setMapped] = useState<{ snapshot: unknown; warnings: OverflowWarning[]; unplaced: UnplacedFact[] } | null>(null);
  const stopDictation = useRef<(() => void) | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const existingId = activeGenerateSessionId();
      if (existingId) {
        const stored = await readGenerateSession(existingId).catch(() => null);
        if (!cancelled && stored) {
          setSession(stored);
          return;
        }
      }
      const created = emptyGenerateSession(createEntryId("profile"));
      if (!cancelled) setSession(created);
    };
    void run();
    void localDictationAvailable().then((ready) => {
      if (!cancelled) setDictationReady(ready);
    });
    return () => {
      cancelled = true;
      stopDictation.current?.();
    };
  }, []);

  const persist = async (next: StoredGenerateSession) => {
    setSession(next);
    await saveGenerateSession(next).catch(() => {});
  };

  const profile = session?.profile || emptyResumeProfile();
  const templateId = session?.templateId && isGenerationTemplateId(session.templateId) ? session.templateId : null;

  useEffect(() => {
    if (!session || session.step !== "preview" || !templateId || !session.selection || mapped) return;
    let cancelled = false;
    const selectionForPreview = session.selection;
    void loadGenerationTemplate(templateId).then((source) => {
      if (cancelled) return;
      setMapped(mapGeneratedResume(source, templateId, session.profile, selectionForPreview));
    });
    return () => {
      cancelled = true;
    };
  }, [mapped, session, templateId]);
  const design = templateId ? generationDesign(templateId) : null;
  const selection = session?.selection;

  const updateProfile = (nextProfile: ResumeProfile, step: GenerateStep = session?.step || "details") => {
    if (!session) return;
    void persist({ ...session, profile: nextProfile, step, updatedAt: Date.now() });
  };

  const chosenJobs = useMemo(() => profile.jobs.filter(jobHasContent), [profile.jobs]);

  const toggleId = (ids: string[], id: string, limit: number) => {
    if (ids.includes(id)) return ids.filter((item) => item !== id);
    if (ids.length >= limit) return ids;
    return [...ids, id];
  };

  const startDictation = (target: string, apply: (text: string) => void) => {
    stopDictation.current?.();
    setDictationNote("");
    const handle = startLocalDictation("en-US", {
      onFinal: apply,
      onEnd: () => setDictationTarget(null),
      onError: () => {
        setDictationTarget(null);
        setDictationNote("Dictation stopped. You can keep typing.");
      },
    });
    if (!handle) {
      setDictationNote("Dictation is not available on this device. You can keep typing.");
      return;
    }
    stopDictation.current = handle.stop;
    setDictationTarget(target);
  };

  const dictateButton = (target: string, apply: (text: string) => void) => {
    if (!dictationReady) return null;
    const active = dictationTarget === target;
    return (
      <button
        type="button"
        className="text-xs font-medium text-violet-700 underline-offset-2 hover:underline"
        onClick={() => {
          if (active) {
            stopDictation.current?.();
            setDictationTarget(null);
            return;
          }
          startDictation(target, apply);
        }}
      >
        {active ? "Stop dictation" : "Dictate"}
      </button>
    );
  };

  const goPreview = async () => {
    if (!session || !templateId || !selection) return;
    const source = await loadGenerationTemplate(templateId);
    const result = mapGeneratedResume(source, templateId, profile, selection);
    setMapped(result);
    await persist({ ...session, step: "preview", updatedAt: Date.now() });
  };

  const openEditor = async () => {
    if (!session || !templateId || !selection || opening) return;
    setOpening(true);
    setEditError("");
    try {
      const source = await loadGenerationTemplate(templateId);
      const result = mapGeneratedResume(source, templateId, profile, selection);
      const draftId = createGeneratedDraftId();
      const title = profile.fullName.trim() || "Untitled Resume";
      await writeGeneratedEditorDrafts({
        uid: user?.uid || null,
        draftId,
        snapshot: result.snapshot,
        title,
      });
      trackEvent("resume_generate_edit", { template_id: templateId, surface: "resume_generate" });
      router.push(editorHrefForViewport({ generatedDraftId: draftId }, phoneEditorViewportMatch()));
    } catch {
      setEditError("This browser could not store the resume. Nothing was uploaded.");
      setOpening(false);
    }
  };

  if (!session) {
    return <main className="min-h-dvh bg-white px-5 py-16 text-sm text-zinc-600">Loading your resume details…</main>;
  }

  return (
    <main className="min-h-dvh bg-white px-5 py-8 text-zinc-900 sm:px-8">
      <div className="mx-auto w-full max-w-3xl">
        <Link href="/resume" className="text-sm font-medium text-zinc-600 hover:text-zinc-900">
          Back to templates
        </Link>
        <h1 className="mt-4 font-heading text-3xl font-medium tracking-tight">Generate a resume</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Use your own details. Sign-in is optional and only saves a resume to an account. This page keeps your details in this browser.
        </p>

        {session.step === "design" ? (
          <section className="mt-8 space-y-4">
            <h2 className="text-lg font-semibold">Choose a design</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {GENERATION_TEMPLATE_IDS.map((id) => {
                const item = generationDesign(id);
                const selected = templateId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => void persist({ ...session, templateId: id, selection: defaultSelection(profile, id), updatedAt: Date.now() })}
                    className={`rounded-2xl border p-3 text-left ${selected ? "border-violet-600 ring-2 ring-violet-600/20" : "border-zinc-200"}`}
                  >
                    <img src={`/templates/${id}.png`} alt="" className="aspect-[210/297] w-full rounded-lg bg-zinc-100 object-cover" />
                    <span className="mt-3 block text-sm font-semibold">{item.title}</span>
                    <span className="mt-1 block text-xs leading-snug text-zinc-500">{item.capacityLabel}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={!templateId}
              className="rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
              onClick={() => {
                if (!templateId) return;
                trackEvent("resume_generate_start", { template_id: templateId, surface: "resume_generate" });
                void persist({ ...session, step: "details", selection: selection || defaultSelection(profile, templateId), updatedAt: Date.now() });
              }}
            >
              Continue
            </button>
          </section>
        ) : null}

        {session.step === "details" || session.step === "review" ? (
          <section className="mt-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">{session.step === "review" ? "Review and choose what fits" : "Add your details"}</h2>
              {design ? <p className="text-xs text-zinc-500">{design.title}. {design.capacityLabel}.</p> : null}
            </div>
            {session.step === "details" ? (
              <div className="rounded-2xl border border-zinc-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Import a PDF</h3>
                  <label className="cursor-pointer rounded-full border border-zinc-300 px-3 py-1.5 text-xs font-medium">
                    {pdfReading ? "Reading…" : "Choose PDF"}
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="sr-only"
                      disabled={pdfReading}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (!file) return;
                        setPdfReading(true);
                        void extractPdfTextInBrowser(file).then((result) => {
                          trackEvent("resume_generate_pdf", { outcome: result.outcome, surface: "resume_generate" });
                          if (result.outcome === "text") {
                            updateProfile(mergePdfSuggestion(profile, result.text));
                            setPdfNote("These sections are suggestions from the PDF text. Correct them before continuing. The file stayed on this device.");
                          } else {
                            setPdfNote(pdfFallbackMessage(result.reason));
                          }
                          setPdfReading(false);
                        });
                      }}
                    />
                  </label>
                </div>
                <p className="mt-2 text-xs text-zinc-500">PDF text is read in this browser. It is not a reliable section parser, and scanned pages are not imported.</p>
                {pdfNote ? <p className="mt-2 text-sm text-zinc-700">{pdfNote}</p> : null}
              </div>
            ) : null}
            {dictationNote ? <p className="text-sm text-zinc-700">{dictationNote}</p> : null}
            {!dictationReady ? <p className="text-xs text-zinc-500">Dictation is unavailable here. Typing works on its own.</p> : null}

            <label className="block text-sm font-medium">
              Name
              <input className={fieldClass} value={profile.fullName} onChange={(event) => updateProfile({ ...profile, fullName: event.target.value })} />
            </label>
            <label className="block text-sm font-medium">
              Target role
              <input className={fieldClass} value={profile.headline} onChange={(event) => updateProfile({ ...profile, headline: event.target.value })} />
            </label>
            <div>
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium" htmlFor="contact">Contact</label>
                {dictateButton("contact", (text) => updateProfile({ ...profile, contact: `${profile.contact} ${text}`.trim() }))}
              </div>
              <textarea id="contact" className={fieldClass} rows={2} value={profile.contact} onChange={(event) => updateProfile({ ...profile, contact: event.target.value })} />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium" htmlFor="summary">Summary</label>
                {dictateButton("summary", (text) => updateProfile({ ...profile, summary: `${profile.summary} ${text}`.trim() }))}
              </div>
              <textarea id="summary" className={fieldClass} rows={4} value={profile.summary} onChange={(event) => updateProfile({ ...profile, summary: event.target.value })} />
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Jobs</h3>
                <button type="button" className="text-xs font-medium text-violet-700" onClick={() => updateProfile({ ...profile, jobs: [...profile.jobs, blankJob()] })}>Add job</button>
              </div>
              {profile.jobs.map((job, jobIndex) => (
                <fieldset key={job.id} className="rounded-2xl border border-zinc-200 p-4">
                  <legend className="px-1 text-xs font-semibold text-zinc-500">Job {jobIndex + 1}</legend>
                  <label className="block text-sm">Title<input className={fieldClass} value={job.title} onChange={(event) => updateProfile({ ...profile, jobs: profile.jobs.map((item) => item.id === job.id ? { ...item, title: event.target.value } : item) })} /></label>
                  <label className="mt-3 block text-sm">Organization<input className={fieldClass} value={job.organization} onChange={(event) => updateProfile({ ...profile, jobs: profile.jobs.map((item) => item.id === job.id ? { ...item, organization: event.target.value } : item) })} /></label>
                  <label className="mt-3 block text-sm">Dates<input className={fieldClass} value={job.dates} onChange={(event) => updateProfile({ ...profile, jobs: profile.jobs.map((item) => item.id === job.id ? { ...item, dates: event.target.value } : item) })} /></label>
                  <div className="mt-3 space-y-2">
                    {job.bullets.map((bullet, bulletIndex) => (
                      <label key={`${job.id}-${bulletIndex}`} className="block text-sm">Bullet {bulletIndex + 1}
                        <textarea className={fieldClass} rows={2} value={bullet} onChange={(event) => updateProfile({ ...profile, jobs: profile.jobs.map((item) => item.id === job.id ? { ...item, bullets: item.bullets.map((value, index) => index === bulletIndex ? event.target.value : value) } : item) })} />
                      </label>
                    ))}
                    <button type="button" className="text-xs font-medium text-violet-700" onClick={() => updateProfile({ ...profile, jobs: profile.jobs.map((item) => item.id === job.id ? { ...item, bullets: [...item.bullets, ""] } : item) })}>Add bullet</button>
                  </div>
                </fieldset>
              ))}
            </div>

            <ListEditor
              title="Education"
              rows={profile.education.map((item) => ({ id: item.id, value: item.line }))}
              onChange={(rows) => updateProfile({ ...profile, education: rows.map((row) => ({ id: row.id, line: row.value })) })}
            />
            <label className="block text-sm font-medium">Skills
              <textarea className={fieldClass} rows={3} value={profile.skills} onChange={(event) => updateProfile({ ...profile, skills: event.target.value })} />
            </label>
            <ListEditor
              title="Projects"
              rows={profile.projects.map((item) => ({ id: item.id, value: item.title, extra: item.description }))}
              extraLabel="Details"
              onChange={(rows) => updateProfile({ ...profile, projects: rows.map((row) => ({ id: row.id, title: row.value, description: row.extra || "" })) })}
            />
            <ListEditor
              title="Certifications"
              rows={profile.certifications.map((item) => ({ id: item.id, value: item.line }))}
              onChange={(rows) => updateProfile({ ...profile, certifications: rows.map((row) => ({ id: row.id, line: row.value })) })}
            />
            <label className="block text-sm font-medium">Languages
              <input className={fieldClass} value={profile.languages} onChange={(event) => updateProfile({ ...profile, languages: event.target.value })} />
            </label>
            {profile.importedText ? (
              <label className="block text-sm font-medium">Imported PDF text
                <textarea className={fieldClass} rows={6} value={profile.importedText} onChange={(event) => updateProfile({ ...profile, importedText: event.target.value })} />
              </label>
            ) : null}

            {session.step === "review" && design && selection ? (
              <div className="rounded-2xl border border-zinc-200 p-4">
                <h3 className="text-sm font-semibold">What appears on this design</h3>
                <p className="mt-1 text-xs text-zinc-500">Unchecked details stay in this profile. This design does not reflow.</p>
                <div className="mt-3 space-y-2">
                  {chosenJobs.map((job) => {
                    const checked = selection.jobIds.includes(job.id);
                    const atLimit = !checked && selection.jobIds.length >= design.capacity.jobs;
                    const jobSlot = design.jobs[selection.jobIds.indexOf(job.id)] || design.jobs[selection.jobIds.length];
                    const bulletLimit = jobSlot?.bullets.length || 0;
                    return (
                      <div key={job.id}>
                        <label className="flex items-start gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={atLimit}
                            onChange={() => {
                              const jobIds = toggleId(selection.jobIds, job.id, design.capacity.jobs);
                              void persist({ ...session, selection: { ...selection, jobIds }, updatedAt: Date.now() });
                            }}
                          />
                          <span>{[job.title, job.organization].filter(Boolean).join(" — ") || "Untitled job"}{atLimit ? " — uncheck another job to use this one" : ""}</span>
                        </label>
                        {checked ? job.bullets.map((bullet, index) => {
                          if (!bullet.trim()) return null;
                          const selectedBullets = selection.bulletIndexesByJob[job.id] || [];
                          const bulletChecked = selectedBullets.includes(index);
                          const bulletFull = !bulletChecked && selectedBullets.length >= bulletLimit;
                          return (
                            <label key={`${job.id}-b-${index}`} className="ml-6 mt-1 flex items-start gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={bulletChecked}
                                disabled={bulletFull}
                                onChange={() => {
                                  const next = toggleId(selectedBullets.map(String), String(index), bulletLimit).map(Number);
                                  void persist({
                                    ...session,
                                    selection: { ...selection, bulletIndexesByJob: { ...selection.bulletIndexesByJob, [job.id]: next } },
                                    updatedAt: Date.now(),
                                  });
                                }}
                              />
                              <span>{bullet}{bulletFull ? " — this job has no open bullet space" : ""}</span>
                            </label>
                          );
                        }) : null}
                      </div>
                    );
                  })}
                </div>
                <ChoiceList
                  title="Education"
                  items={profile.education.filter((item) => item.line.trim()).map((item) => ({ id: item.id, label: item.line }))}
                  selected={selection.educationIds}
                  limit={design.capacity.education}
                  onChange={(educationIds) => void persist({ ...session, selection: { ...selection, educationIds }, updatedAt: Date.now() })}
                />
                <ChoiceList
                  title="Projects"
                  items={profile.projects.filter((item) => item.title.trim() || item.description.trim()).map((item) => ({ id: item.id, label: item.title || item.description }))}
                  selected={selection.projectIds}
                  limit={design.capacity.projects}
                  onChange={(projectIds) => void persist({ ...session, selection: { ...selection, projectIds }, updatedAt: Date.now() })}
                />
                <ChoiceList
                  title="Certifications"
                  items={profile.certifications.filter((item) => item.line.trim()).map((item) => ({ id: item.id, label: item.line }))}
                  selected={selection.certificationIds}
                  limit={design.capacity.certifications}
                  onChange={(certificationIds) => void persist({ ...session, selection: { ...selection, certificationIds }, updatedAt: Date.now() })}
                />
              </div>
            ) : null}

            <div className="flex flex-wrap gap-3">
              <button type="button" className="rounded-full border border-zinc-300 px-4 py-2 text-sm" onClick={() => void persist({ ...session, step: session.step === "review" ? "details" : "design", updatedAt: Date.now() })}>Back</button>
              {session.step === "details" ? (
                <button
                  type="button"
                  className="rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white"
                  onClick={() => {
                    if (!templateId) return;
                    const fresh = defaultSelection(profile, templateId);
                    const hasChoice = Boolean(
                      selection &&
                        (selection.jobIds.length ||
                          selection.educationIds.length ||
                          selection.projectIds.length ||
                          selection.certificationIds.length)
                    );
                    void persist({ ...session, step: "review", selection: hasChoice && selection ? selection : fresh, updatedAt: Date.now() });
                  }}
                >
                  Review
                </button>
              ) : (
                <button type="button" className="rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white" onClick={() => void goPreview()}>Preview</button>
              )}
            </div>
          </section>
        ) : null}

        {session.step === "preview" && mapped ? (
          <section className="mt-8">
            <h2 className="text-lg font-semibold">Preview</h2>
            <p className="mt-2 text-sm text-zinc-600">The preview clips text that does not fit the fixed boxes. The editor keeps the full text. This design does not reflow.</p>
            {mapped.warnings.length ? (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-amber-800">
                {mapped.warnings.map((warning) => (
                  <li key={warning.fieldId}>{warning.label} is longer than this box can show ({warning.textLength} characters, about {warning.capacity} fit).</li>
                ))}
              </ul>
            ) : null}
            {mapped.unplaced.length ? (
              <div className="mt-3 text-sm text-zinc-700">
                <p>These confirmed details stay in your profile and are not on this design:</p>
                <ul className="mt-1 list-disc pl-5">
                  {mapped.unplaced.map((fact) => <li key={`${fact.kind}-${fact.id}`}>{fact.label}</li>)}
                </ul>
              </div>
            ) : null}
            <div className="mt-4">
              <ResumeGeneratePreview snapshot={mapped.snapshot} />
            </div>
            {editError ? <p className="mt-3 text-sm text-red-700">{editError}</p> : null}
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" className="rounded-full border border-zinc-300 px-4 py-2 text-sm" onClick={() => void persist({ ...session, step: "review", updatedAt: Date.now() })}>Back</button>
              <button type="button" disabled={opening} className="rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50" onClick={() => void openEditor()}>
                {opening ? "Opening editor…" : "Edit this resume"}
              </button>
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}

function ListEditor({
  title,
  rows,
  extraLabel,
  onChange,
}: {
  title: string;
  rows: Array<{ id: string; value: string; extra?: string }>;
  extraLabel?: string;
  onChange: (rows: Array<{ id: string; value: string; extra?: string }>) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        <button type="button" className="text-xs font-medium text-violet-700" onClick={() => onChange([...rows, { id: createEntryId("row"), value: "", extra: extraLabel ? "" : undefined }])}>Add</button>
      </div>
      <div className="mt-2 space-y-2">
        {rows.map((row) => (
          <div key={row.id}>
            <input className={fieldClass} value={row.value} onChange={(event) => onChange(rows.map((item) => item.id === row.id ? { ...item, value: event.target.value } : item))} />
            {extraLabel ? (
              <textarea className={fieldClass} rows={2} value={row.extra || ""} placeholder={extraLabel} onChange={(event) => onChange(rows.map((item) => item.id === row.id ? { ...item, extra: event.target.value } : item))} />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function ChoiceList({
  title,
  items,
  selected,
  limit,
  onChange,
}: {
  title: string;
  items: Array<{ id: string; label: string }>;
  selected: string[];
  limit: number;
  onChange: (ids: string[]) => void;
}) {
  if (!items.length) return null;
  return (
    <div className="mt-4">
      <h4 className="text-sm font-medium">{title}{limit === 0 ? " — this design has no space for these" : ""}</h4>
      {items.map((item) => {
        const checked = selected.includes(item.id);
        const disabled = limit === 0 || (!checked && selected.length >= limit);
        return (
          <label key={item.id} className="mt-1 flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={checked && limit > 0}
              disabled={disabled}
              onChange={() => {
                if (checked) onChange(selected.filter((id) => id !== item.id));
                else if (selected.length < limit) onChange([...selected, item.id]);
              }}
            />
            <span>{item.label}{disabled && !checked ? " — stays in your profile" : ""}</span>
          </label>
        );
      })}
    </div>
  );
}
