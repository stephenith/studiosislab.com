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
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  scaleY?: number;
  fontSize?: number;
  lineHeight?: number;
  id?: string;
  objects?: FabricNode[];
  data?: {
    id?: string;
    role?: string;
    kind?: string;
    section?: string;
    component?: string;
    fictional_sample_only?: boolean;
  };
};

type FabricPage = {
  version?: string;
  width?: number;
  height?: number;
  background?: string;
  objects?: FabricNode[];
  generatedPages?: FabricPage[];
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

export function profileSupportsDesign(profile: ResumeProfile, templateId: GenerationTemplateId): boolean {
  const design = generationDesign(templateId);
  if (design.summary && profile.summary.trim()) return true;
  if (design.capacity.jobs > 0 && profile.jobs.some(jobHasContent)) return true;
  if (design.education.length > 0 && profile.education.some((item) => item.line.trim())) return true;
  if (design.skills && profile.skills.trim()) return true;
  if (design.capacity.projects > 0 && profile.projects.some((item) => item.title.trim() || item.description.trim())) return true;
  if (design.capacity.certifications > 0 && profile.certifications.some((item) => item.line.trim())) return true;
  if (design.languages && profile.languages.trim()) return true;
  return false;
}

export function selectionForGenerate(
  profile: ResumeProfile,
  templateId: GenerationTemplateId,
  current: ResumeSelection | null
): ResumeSelection {
  const fresh = defaultSelection(profile, templateId);
  if (!current) return fresh;
  const known = new Set(profile.jobs.filter(jobHasContent).map((job) => job.id));
  const valid = current.jobIds.filter((id) => known.has(id));
  if (valid.length === 0) return fresh;
  const design = generationDesign(templateId);
  const bulletIndexesByJob: Record<string, number[]> = {};
  valid.forEach((id, index) => {
    const job = profile.jobs.find((item) => item.id === id);
    if (!job) return;
    const limit = design.jobs[index]?.bullets.length ?? design.capacity.bulletsPerJob;
    bulletIndexesByJob[id] = job.bullets
      .map((bullet, bulletIndex) => (bullet.trim() ? bulletIndex : -1))
      .filter((bulletIndex) => bulletIndex >= 0)
      .slice(0, limit);
  });
  return { ...fresh, jobIds: valid, bulletIndexesByJob };
}

export function mapGeneratedResume(
  source: unknown,
  templateId: GenerationTemplateId,
  profile: ResumeProfile,
  selection: ResumeSelection
): MappedResume {
  const design = generationDesign(templateId);
  const snapshot = JSON.parse(JSON.stringify(source ?? { objects: [] })) as FabricPage;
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
  jobs.unplaced.forEach((job) => unplaced.push({ kind: "job", id: job.id, label: `Not placed: ${jobLine(job) || "Job"}` }));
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

  placeAllEducation(
    snapshot,
    byId,
    filled,
    design.education[0],
    profile.education.map((item) => item.line.trim()).filter(Boolean)
  );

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

  const pages = splitOverflowPages(snapshot);
  if (pages.length > 1) {
    snapshot.generatedPages = pages.map((item) => ({
      version: item.version,
      width: item.width,
      height: item.height,
      background: item.background || "#ffffff",
      objects: item.objects,
    }));
  }

  return { snapshot, unplaced, warnings };
}

function placeAllEducation(
  snapshot: FabricPage,
  byId: Map<string, FabricNode>,
  filled: Map<string, string>,
  slotId: string | undefined,
  lines: string[]
) {
  if (!slotId || !lines.length) return;
  const prototype = byId.get(slotId);
  if (!prototype || !Array.isArray(snapshot.objects)) return;
  const originalHeight = boxHeight(prototype);
  const originalBottom = Number(prototype.top || 0) + originalHeight;
  fitTextBox(prototype, lines[0]);
  filled.set(slotId, lines[0]);
  prototype.text = lines[0];
  prototype.visible = true;

  const clones: FabricNode[] = [];
  let cursor = Number(prototype.top || 0) + boxHeight(prototype);
  lines.slice(1).forEach((line, index) => {
    const clone = JSON.parse(JSON.stringify(prototype)) as FabricNode;
    const id = `${slotId}__${index + 2}`;
    clone.data = { ...(clone.data || {}), id, section: "education", fictional_sample_only: false };
    clone.id = id;
    clone.text = line;
    clone.visible = true;
    fitTextBox(clone, line);
    clone.top = cursor + 6;
    cursor = Number(clone.top) + boxHeight(clone);
    clones.push(clone);
    byId.set(id, clone);
    filled.set(id, line);
  });

  const shift = Math.max(0, cursor - originalBottom);
  if (shift > 0) {
    const anchor = Number(prototype.top || 0);
    for (const obj of snapshot.objects) {
      if (obj === prototype || clones.includes(obj) || isPageBackground(obj)) continue;
      if (Number(obj.top || 0) > anchor + 0.5) obj.top = Number(obj.top || 0) + shift;
    }
  }

  const index = snapshot.objects.indexOf(prototype);
  if (clones.length && index >= 0) snapshot.objects.splice(index + 1, 0, ...clones);
}

function fitTextBox(node: FabricNode, text: string) {
  const minimum = boxHeight(node);
  node.height = Math.max(minimum, fittedTextHeight(text, node));
  let guard = 0;
  while (guard < 8 && textBoxCapacity(node) < text.length) {
    node.height = boxHeight(node) + (Number(node.fontSize) || 12);
    guard += 1;
  }
}

function fittedTextHeight(text: string, box: FabricNode): number {
  const fontSize = Number(box.fontSize) || 12;
  const lineHeight = Number(box.lineHeight) || 1.2;
  const width = Number(box.width) || 0;
  if (width <= 0) return boxHeight(box);
  const charsPerLine = Math.max(1, Math.floor(width / (fontSize * 0.55)));
  const lines = Math.max(1, Math.ceil(text.trim().length / charsPerLine));
  return Math.ceil(lines * fontSize * lineHeight);
}

function boxHeight(node: FabricNode): number {
  return Math.max(0, Number(node.height) || 0) * (Number(node.scaleY) || 1);
}

function boxBottom(node: FabricNode): number {
  return Number(node.top || 0) + boxHeight(node);
}

function isPageBackground(obj: FabricNode): boolean {
  const role = String(obj.data?.role || "");
  const kind = String(obj.data?.kind || "");
  return role === "pageBackground" || kind === "page-bg" || obj.data?.id === "page-root";
}

function splitOverflowPages(page: FabricPage): FabricPage[] {
  const height = Number(page.height) || 1123;
  const width = Number(page.width) || 794;
  const safeBottom = height - 32;
  const pages: FabricPage[] = [page];
  for (let guard = 0; guard < 8; guard += 1) {
    const current = pages[pages.length - 1];
    const objects = current.objects || [];
    const overflow = objects.filter((obj) => obj.visible !== false && !isPageBackground(obj) && boxBottom(obj) > safeBottom + 0.5);
    if (!overflow.length) break;
    const cutoff = Math.min(...overflow.map((obj) => Number(obj.top || 0)));
    const moving = objects.filter((obj) => !isPageBackground(obj) && Number(obj.top || 0) >= cutoff - 0.5);
    const minTop = Math.min(...moving.map((obj) => Number(obj.top || 0)));
    const delta = minTop - 48;
    if (!moving.length || delta <= 0.5) break;
    for (const obj of moving) obj.top = Number(obj.top || 0) - delta;
    current.objects = objects.filter((obj) => !moving.includes(obj));
    const background = objects.find(isPageBackground);
    const backgroundClone = background ? (JSON.parse(JSON.stringify(background)) as FabricNode) : null;
    if (backgroundClone) {
      backgroundClone.top = 0;
      backgroundClone.left = 0;
      backgroundClone.width = width;
      backgroundClone.height = height;
    }
    pages.push({
      version: page.version,
      width,
      height,
      background: "#ffffff",
      objects: backgroundClone ? [backgroundClone, ...moving] : [...moving],
    });
  }
  return pages;
}

export function generatedPagesOf(snapshot: unknown): FabricPage[] {
  const record = snapshot as FabricPage | null;
  if (Array.isArray(record?.generatedPages) && record.generatedPages.length) return record.generatedPages;
  return snapshot ? [snapshot as FabricPage] : [];
}

export function snapshotText(snapshot: unknown): string {
  const parts: string[] = [];
  for (const page of generatedPagesOf(snapshot)) {
    walkFabric(page?.objects, (obj) => {
      if (typeof obj.text === "string" && obj.visible !== false && obj.text.trim()) parts.push(obj.text);
    });
  }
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
