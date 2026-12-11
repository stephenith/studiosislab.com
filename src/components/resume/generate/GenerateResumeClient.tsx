"use client";

import { useEffect, useRef, useState } from "react";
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
import { defaultSelection, mapGeneratedResume, profileSupportsDesign, selectionForGenerate, type OverflowWarning, type UnplacedFact } from "@/lib/resumeGenerate/mapGeneratedResume";
import { extractPdfTextInBrowser, pdfFallbackMessage } from "@/lib/resumeGenerate/pdfText";
import { mergePdfSuggestion, replaceImportedText } from "@/lib/resumeGenerate/pdfSuggest";
import {
  blankJob,
  createEntryId,
  emptyResumeProfile,
  type ResumeProfile,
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
  const [bodyNote, setBodyNote] = useState("");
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

  const profile = session?.profile
    ? { ...emptyResumeProfile(), ...session.profile, needsPlacement: session.profile.needsPlacement || "" }
    : emptyResumeProfile();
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
    if (!session || !templateId) return;
    if (!profileSupportsDesign(profile, templateId)) {
      setBodyNote("Add a summary, job, education, skills, or another section this design can show.");
      return;
    }
    setBodyNote("");
    const chosen = selectionForGenerate(profile, templateId, session.selection);
    const source = await loadGenerationTemplate(templateId);
    const result = mapGeneratedResume(source, templateId, profile, chosen);
    setMapped(result);
    await persist({ ...session, selection: chosen, step: "preview", updatedAt: Date.now() });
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
              <h2 className="text-lg font-semibold">Add your details</h2>
              {design ? <p className="text-xs text-zinc-500">{design.title}. {design.capacityLabel}.</p> : null}
            </div>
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
                            const merged = mergePdfSuggestion(profile, result.text);
                            void persist({
                              ...session,
                              profile: merged,
                              selection: templateId ? defaultSelection(merged, templateId) : session.selection,
                              step: "details",
                              updatedAt: Date.now(),
                            });
                            setBodyNote("");
                            setPdfNote("Matched sections are suggestions. Correct them before generating. The file stayed on this device.");
                          } else {
                            setPdfNote(pdfFallbackMessage(result.reason));
                          }
                          setPdfReading(false);
                        });
                      }}
                    />
                  </label>
                </div>
                <p className="mt-2 text-xs text-zinc-500">PDF text is read in this browser and is not uploaded. Unmatched lines stay under Needs placement. Scanned pages are not imported.</p>
                {pdfNote ? <p className="mt-2 text-sm text-zinc-700">{pdfNote}</p> : null}
              </div>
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
              {design && profile.jobs.filter((job) => job.title.trim() || job.organization.trim() || job.dates.trim() || job.bullets.some((bullet) => bullet.trim())).length > design.capacity.jobs ? (
                <p className="text-sm text-zinc-600">This design shows {design.capacity.jobs} jobs. Other jobs stay in this form. Check the ones to show. Extras are listed as not placed after you generate.</p>
              ) : null}
              {profile.jobs.map((job, jobIndex) => {
                const jobChoices = design ? profile.jobs.filter((item) => item.title.trim() || item.organization.trim() || item.dates.trim() || item.bullets.some((bullet) => bullet.trim())).length > design.capacity.jobs : false;
                const jobShown = (selection ?? defaultSelection(profile, templateId || "t101")).jobIds.includes(job.id);
                return (
                <fieldset key={job.id} className="rounded-2xl border border-zinc-200 p-4">
                  <legend className="px-1 text-xs font-semibold text-zinc-500">Job {jobIndex + 1}</legend>
                  {jobChoices ? (
                    <label className="mb-3 flex min-h-11 items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={jobShown}
                        onChange={(event) => {
                          if (!templateId) return;
                          const currentIds = (selection ?? defaultSelection(profile, templateId)).jobIds;
                          const nextIds = event.target.checked
                            ? [...currentIds.filter((id) => id !== job.id), job.id]
                            : currentIds.filter((id) => id !== job.id);
                          const base = selection ?? defaultSelection(profile, templateId);
                          void persist({
                            ...session,
                            selection: selectionForGenerate(profile, templateId, { ...base, jobIds: nextIds }),
                            updatedAt: Date.now(),
                          });
                        }}
                      />
                      Show on this design
                    </label>
                  ) : null}
                  {jobChoices && !jobShown ? <p className="mb-3 text-xs font-medium text-amber-800">Not placed on this design</p> : null}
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
                );
              })}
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
            {profile.needsPlacement ? (
              <label className="block text-sm font-medium">Needs placement
                <span className="mt-1 block text-xs font-normal text-zinc-500">These lines were extracted but not matched to a section. Move anything you want into the fields above.</span>
                <textarea className={fieldClass} rows={4} value={profile.needsPlacement} onChange={(event) => updateProfile({ ...profile, needsPlacement: event.target.value })} />
              </label>
            ) : null}
            {profile.importedText ? (
              <label className="block text-sm font-medium">Imported PDF text
                <textarea className={fieldClass} rows={6} value={profile.importedText} onChange={(event) => updateProfile(replaceImportedText(profile, event.target.value))} />
              </label>
            ) : null}
            {bodyNote ? <p className="text-sm text-amber-800" role="status">{bodyNote}</p> : null}

            <div className="flex flex-wrap gap-3">
              <button type="button" className="min-h-11 rounded-full border border-zinc-300 px-4 py-2 text-sm" onClick={() => void persist({ ...session, step: "design", updatedAt: Date.now() })}>Back</button>
              <button type="button" className="min-h-11 rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white" onClick={() => void goPreview()}>Generate</button>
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
              <button type="button" className="min-h-11 rounded-full border border-zinc-300 px-4 py-2 text-sm" onClick={() => { setMapped(null); void persist({ ...session, step: "details", updatedAt: Date.now() }); }}>Back</button>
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
