import {
  generationDesign,
  type GenerationTemplateId,
} from "@/lib/resumeGenerate/designs";
import {
  jobHasContent,
  type ResumeJob,
  type ResumeProfile,
  type ResumeSelection,
} from "@/lib/resumeGenerate/profile";

export type UnplacedFact = {
  kind: "job" | "bullet" | "education" | "project" | "certification" | "skills" | "languages";
  id: string;
  label: string;
};

export type OverflowWarning = {
  fieldId: string;
  label: string;
  textLength: number;
  capacity: number;
};

export type MappedResume = {
  snapshot: unknown;
  unplaced: UnplacedFact[];
  warnings: OverflowWarning[];
};

type FabricNode = {
  type?: string;
  text?: string;
  visible?: boolean;
  width?: number;
  height?: number;
  fontSize?: number;
  lineHeight?: number;
  objects?: FabricNode[];
  data?: {
    id?: string;
    section?: string;
    component?: string;
    fictional_sample_only?: boolean;
  };
};

const HEADING =
  /^(?:\d{1,2}\s+)?(SUMMARY|EXPERIENCE|EDUCATION|SKILLS|PROJECTS|CERTIFICATIONS|LANGUAGES)\b/i;

export function textBoxCapacity(box: {
  width?: number;
  height?: number;
  fontSize?: number;
  lineHeight?: number;
}): number {
  const width = Number(box.width) || 0;
  const height = Number(box.height) || 0;
  const fontSize = Number(box.fontSize) || 12;
  const lineHeight = Number(box.lineHeight) || 1.2;
  if (width <= 0 || height <= 0) return 0;
  const linePx = fontSize * lineHeight;
  const lines = Math.max(1, Math.floor((height + fontSize * 0.2) / linePx));
  const charPx = fontSize * 0.55;
  return Math.max(1, Math.floor((width / charPx) * lines));
}

function walkFabric(node: unknown, fn: (obj: FabricNode) => void) {
  if (Array.isArray(node)) {
    for (const item of node) walkFabric(item, fn);
    return;
  }
  if (!node || typeof node !== "object") return;
  const record = node as FabricNode;
  if (typeof record.type === "string") fn(record);
  if (Array.isArray(record.objects)) walkFabric(record.objects, fn);
}

function jobLine(job: ResumeJob): string {
  const title = job.title.trim();
  const organization = job.organization.trim();
  if (title && organization) return `${title} — ${organization}`;
  return title || organization;
}

function bulletLine(value: string): string {
  const text = value.trim();
  if (!text) return "";
  return /^[•\-–]/.test(text) ? text : `• ${text}`;
}

function takeSelected<T extends { id: string }>(items: T[], selectedIds: string[], limit: number): { placed: T[]; unplaced: T[] } {
  const chosen = selectedIds
    .map((id) => items.find((item) => item.id === id))
    .filter((item): item is T => Boolean(item));
  const placed = chosen.slice(0, Math.max(0, limit));
  const beyond = chosen.slice(Math.max(0, limit));
  const omitted = items.filter((item) => !chosen.some((picked) => picked.id === item.id));
  return { placed, unplaced: [...beyond, ...omitted] };
}

export function defaultSelection(profile: ResumeProfile, templateId: GenerationTemplateId): ResumeSelection {
  const design = generationDesign(templateId);
  const jobs = profile.jobs.filter(jobHasContent).slice(0, design.capacity.jobs);
  const bulletIndexesByJob: Record<string, number[]> = {};
  jobs.forEach((job, jobIndex) => {
    const limit = design.jobs[jobIndex]?.bullets.length ?? design.capacity.bulletsPerJob;
    bulletIndexesByJob[job.id] = job.bullets
      .map((bullet, index) => (bullet.trim() ? index : -1))
      .filter((index) => index >= 0)
      .slice(0, limit);
  });
  return {
    jobIds: jobs.map((job) => job.id),
    bulletIndexesByJob,
    educationIds: profile.education.filter((item) => item.line.trim()).slice(0, design.capacity.education).map((item) => item.id),
    projectIds: profile.projects
      .filter((item) => item.title.trim() || item.description.trim())
      .slice(0, design.capacity.projects)
      .map((item) => item.id),
    certificationIds: profile.certifications
      .filter((item) => item.line.trim())
      .slice(0, design.capacity.certifications)
      .map((item) => item.id),
  };
}

export function mapGeneratedResume(
  source: unknown,
  templateId: GenerationTemplateId,
  profile: ResumeProfile,
  selection: ResumeSelection
): MappedResume {
  const design = generationDesign(templateId);
  const snapshot = JSON.parse(JSON.stringify(source ?? { objects: [] })) as { objects?: FabricNode[] };
  const byId = new Map<string, FabricNode>();
  walkFabric(snapshot.objects, (obj) => {
    const id = String(obj.data?.id || "");
    if (id) byId.set(id, obj);
  });

  const filled = new Map<string, string>();
  const warnings: OverflowWarning[] = [];
  const unplaced: UnplacedFact[] = [];

  const place = (fieldId: string | undefined, text: string, label: string) => {
    const value = text.trim();
    if (!fieldId || !value) return;
    const node = byId.get(fieldId);
    if (!node) return;
    filled.set(fieldId, value);
    const capacity = textBoxCapacity(node);
    if (capacity > 0 && value.length > capacity) {
      warnings.push({ fieldId, label, textLength: value.length, capacity });
    }
  };

  place(design.name, profile.fullName, "Name");
  place(design.headline, profile.headline, "Target role");
  place(design.contact, profile.contact, "Contact");
  place(design.summary, profile.summary, "Summary");

  const jobs = takeSelected(profile.jobs.filter(jobHasContent), selection.jobIds, design.capacity.jobs);
  jobs.unplaced.forEach((job) => unplaced.push({ kind: "job", id: job.id, label: jobLine(job) || "Job" }));
  jobs.placed.forEach((job, index) => {
    const slot = design.jobs[index];
    if (!slot) return;
    place(slot.title, jobLine(job), `Job ${index + 1}`);
    place(slot.dates, job.dates, `Job ${index + 1} dates`);
    const indexes = selection.bulletIndexesByJob[job.id] || [];
    job.bullets.forEach((bullet, bulletIndex) => {
      if (!bullet.trim() || indexes.includes(bulletIndex)) return;
      unplaced.push({ kind: "bullet", id: `${job.id}:${bulletIndex}`, label: bullet.trim() });
    });
    const chosen = indexes
      .map((bulletIndex) => job.bullets[bulletIndex])
      .filter((bullet): bullet is string => Boolean(bullet && bullet.trim()));
    const slotCount = slot.bullets.length;
    const kept = chosen.slice(0, slotCount);
    const extra = chosen.slice(slotCount);
    extra.forEach((bullet, extraIndex) => {
      unplaced.push({
        kind: "bullet",
        id: `${job.id}:${indexes[kept.length + extraIndex] ?? extraIndex}`,
        label: bullet.trim(),
      });
    });
    kept.forEach((bullet, bulletIndex) => {
      const fieldId = slot.bullets[bulletIndex];
      if (!fieldId) {
        unplaced.push({ kind: "bullet", id: `${job.id}:${indexes[bulletIndex] ?? bulletIndex}`, label: bullet.trim() });
        return;
      }
      place(fieldId, bulletLine(bullet), `Job ${index + 1} bullet ${bulletIndex + 1}`);
    });
  });

  const education = takeSelected(
    profile.education.filter((item) => item.line.trim()),
    selection.educationIds,
    design.capacity.education
  );
  education.unplaced.forEach((item) => unplaced.push({ kind: "education", id: item.id, label: item.line.trim() }));
  education.placed.forEach((item, index) => place(design.education[index], item.line, `Education ${index + 1}`));

  const projects = takeSelected(
    profile.projects.filter((item) => item.title.trim() || item.description.trim()),
    selection.projectIds,
    design.capacity.projects
  );
  projects.unplaced.forEach((item) => unplaced.push({ kind: "project", id: item.id, label: item.title.trim() || item.description.trim() }));
  projects.placed.forEach((item, index) => {
    const slot = design.projects[index];
    if (!slot) return;
    place(slot.title, item.title, `Project ${index + 1}`);
    place(slot.description, item.description, `Project ${index + 1} details`);
  });
  if (design.capacity.projects === 0) {
    profile.projects
      .filter((item) => item.title.trim() || item.description.trim())
      .forEach((item) => {
        if (!unplaced.some((fact) => fact.kind === "project" && fact.id === item.id)) {
          unplaced.push({ kind: "project", id: item.id, label: item.title.trim() || item.description.trim() });
        }
      });
  }

  const certifications = takeSelected(
    profile.certifications.filter((item) => item.line.trim()),
    selection.certificationIds,
    design.capacity.certifications
  );
  certifications.unplaced.forEach((item) => unplaced.push({ kind: "certification", id: item.id, label: item.line.trim() }));
  certifications.placed.forEach((item, index) => place(design.certifications[index], item.line, `Certification ${index + 1}`));
  if (design.capacity.certifications === 0) {
    profile.certifications
      .filter((item) => item.line.trim())
      .forEach((item) => {
        if (!unplaced.some((fact) => fact.kind === "certification" && fact.id === item.id)) {
          unplaced.push({ kind: "certification", id: item.id, label: item.line.trim() });
        }
      });
  }

  if (design.skills && design.skills) place(design.skills, profile.skills, "Skills");
  if (!design.capacity.skills && profile.skills.trim()) {
    unplaced.push({ kind: "skills", id: "skills", label: profile.skills.trim() });
  }
  if (design.languages) place(design.languages, profile.languages, "Languages");
  if (!design.capacity.languages && profile.languages.trim()) {
    unplaced.push({ kind: "languages", id: "languages", label: profile.languages.trim() });
  }

  const usedSections = new Set<string>();
  for (const fieldId of filled.keys()) {
    const section = byId.get(fieldId)?.data?.section;
    if (section) usedSections.add(section);
  }

  const originals = new Map<FabricNode, string>();
  walkFabric(snapshot.objects, (obj) => {
    if (typeof obj.text === "string") originals.set(obj, obj.text);
  });

  walkFabric(snapshot.objects, (obj) => {
    const section = String(obj.data?.section || "");
    const id = String(obj.data?.id || "");
    const isText = typeof obj.text === "string";
    const wasSample = obj.data?.fictional_sample_only === true;
    const heading = isText && HEADING.test(String(originals.get(obj) || "").trim());
    if (obj.data) obj.data.fictional_sample_only = false;
    if (!section) {
      if (isText && wasSample) obj.text = "";
      return;
    }
    if (!usedSections.has(section)) {
      obj.visible = false;
      if (isText) obj.text = "";
      return;
    }
    if (!isText || heading) return;
    if (filled.has(id)) {
      obj.text = filled.get(id);
      obj.visible = true;
      return;
    }
    obj.text = "";
    obj.visible = false;
  });

  return { snapshot, unplaced, warnings };
}

export function snapshotText(snapshot: unknown): string {
  const parts: string[] = [];
  const root = snapshot as { objects?: unknown };
  walkFabric(root?.objects, (obj) => {
    if (typeof obj.text === "string" && obj.visible !== false && obj.text.trim()) parts.push(obj.text);
  });
  return parts.join("\n");
}

export function sectionHidden(snapshot: unknown, section: string): boolean {
  let hidden = true;
  let found = false;
  const root = snapshot as { objects?: unknown };
  walkFabric(root?.objects, (obj) => {
    if (obj.data?.section !== section) return;
    found = true;
    if (obj.visible !== false) hidden = false;
    if (typeof obj.text === "string" && obj.text.trim()) hidden = false;
  });
  return found && hidden;
}
