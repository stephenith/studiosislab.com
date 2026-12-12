import {
  generationDesign,
  type GenerationDesign,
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
  const jobs = profile.jobs.filter(jobHasContent);
  const bulletIndexesByJob: Record<string, number[]> = {};
  jobs.forEach((job) => {
    bulletIndexesByJob[job.id] = job.bullets
      .map((bullet, index) => (bullet.trim() ? index : -1))
      .filter((index) => index >= 0);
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
  _current: ResumeSelection | null
): ResumeSelection {
  return defaultSelection(profile, templateId);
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

  const experienceJobs = profile.jobs.filter(jobHasContent);
  const experienceHeading = findExperienceHeading(snapshot);
  if (experienceJobs.length && experienceHeading?.data?.id && experienceHeading.text?.trim()) {
    filled.set(String(experienceHeading.data.id), experienceHeading.text.trim());
  }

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

  if (experienceJobs.length) {
    layoutAllJobs(snapshot, design, experienceJobs);
  } else {
    const pages = splitOverflowPages(snapshot);
    if (pages.length > 1) assignGeneratedPages(snapshot, pages);
  }

  return { snapshot, unplaced, warnings };
}

function assignGeneratedPages(snapshot: FabricPage, pages: FabricPage[]) {
  snapshot.generatedPages = pages.map((item) => ({
    version: item.version,
    width: item.width,
    height: item.height,
    background: item.background || "#ffffff",
    objects: item.objects,
  }));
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

const JOB_GAP = 10;
const LINE_GAP = 4;
const TITLE_GAP = 2;
const SECTION_GAP = 16;
const PAGE_MARGIN = 48;
const PAGE_SAFE = 32;

function findExperienceHeading(snapshot: FabricPage): FabricNode | undefined {
  let found: FabricNode | undefined;
  walkFabric(snapshot.objects, (obj) => {
    if (found || obj.data?.section !== "experience") return;
    if (typeof obj.text === "string" && HEADING.test(obj.text.trim())) found = obj;
  });
  return found;
}

function contentHeight(node: FabricNode, text: string): number {
  const fontSize = Number(node.fontSize) || 12;
  const lineHeight = Number(node.lineHeight) || 1.2;
  let height = Math.max(fontSize * lineHeight, fittedTextHeight(text, node));
  const trial = { ...node, height, scaleY: 1 };
  let guard = 0;
  while (guard < 12 && textBoxCapacity(trial) < text.length) {
    height += fontSize * lineHeight;
    trial.height = height;
    guard += 1;
  }
  return height;
}

function cloneStyled(proto: FabricNode, id: string, text: string, top: number): FabricNode {
  const node = JSON.parse(JSON.stringify(proto)) as FabricNode;
  node.text = text;
  node.visible = true;
  node.top = top;
  node.left = Number(proto.left) || 0;
  node.height = contentHeight(proto, text);
  node.scaleY = 1;
  node.data = { ...(node.data || {}), id, section: "experience", fictional_sample_only: false };
  node.id = id;
  return node;
}

function experienceChrome(objects: FabricNode[]): FabricNode[] {
  return objects.filter((obj) => {
    if (obj.data?.section !== "experience" || obj.visible === false) return false;
    if (obj.type === "Rect") return true;
    return typeof obj.text === "string" && HEADING.test(obj.text.trim());
  });
}

function layoutAllJobs(snapshot: FabricPage, design: GenerationDesign, jobs: ResumeJob[]) {
  const objects = snapshot.objects || [];
  const slot = design.jobs[0];
  const titleProto = objects.find((obj) => obj.data?.id === slot?.title);
  const dateProto = objects.find((obj) => obj.data?.id === slot?.dates);
  const bulletProto = objects.find((obj) => obj.data?.id === slot?.bullets[0]);
  if (!titleProto || !dateProto || !bulletProto) return;

  const height = Number(snapshot.height) || 1123;
  const width = Number(snapshot.width) || 794;
  const safeBottom = height - PAGE_SAFE;
  const chrome = experienceChrome(objects);
  const oldBottom = Math.max(...objects.filter((obj) => obj.data?.section === "experience").map(boxBottom));
  const suffix = objects.filter((obj) => {
    if (isPageBackground(obj) || obj.visible === false) return false;
    if (obj.data?.section === "experience") return false;
    return Number(obj.top || 0) > oldBottom - 0.5;
  });
  const suffixSet = new Set(suffix);
  snapshot.objects = objects.filter((obj) => {
    if (suffixSet.has(obj)) return false;
    if (obj.data?.section !== "experience") return true;
    if (obj.type === "Rect") return true;
    return typeof obj.text === "string" && HEADING.test(obj.text.trim()) && obj.visible !== false;
  });

  const pages: FabricPage[] = [snapshot];
  const chromeBottom = chrome.length ? Math.max(...chrome.map(boxBottom)) : PAGE_MARGIN;
  let cursor = chromeBottom + 8;

  const pushPage = (continueExperience: boolean) => {
    const background = (snapshot.objects || []).find(isPageBackground) || objects.find(isPageBackground);
    const backgroundClone = background ? (JSON.parse(JSON.stringify(background)) as FabricNode) : null;
    const extras: FabricNode[] = [];
    if (backgroundClone) {
      backgroundClone.top = 0;
      backgroundClone.left = 0;
      backgroundClone.width = width;
      backgroundClone.height = height;
      extras.push(backgroundClone);
    }
    if (continueExperience && chrome.length) {
      const minTop = Math.min(...chrome.map((obj) => Number(obj.top || 0)));
      const shift = PAGE_MARGIN - minTop;
      chrome.forEach((obj, index) => {
        const copy = JSON.parse(JSON.stringify(obj)) as FabricNode;
        copy.top = Number(obj.top || 0) + shift;
        const nextId = `${String(copy.data?.id || "experience")}-page-${pages.length + 1}-${index}`;
        copy.data = { ...(copy.data || {}), id: nextId };
        copy.id = nextId;
        extras.push(copy);
      });
      cursor = Math.max(...extras.filter((obj) => !isPageBackground(obj)).map(boxBottom)) + 8;
    } else {
      cursor = PAGE_MARGIN;
    }
    pages.push({
      version: snapshot.version,
      width,
      height,
      background: "#ffffff",
      objects: extras,
    });
  };

  const placeNodes = (nodes: FabricNode[], blockHeight: number) => {
    if (cursor + blockHeight > safeBottom + 0.5 && blockHeight <= safeBottom - PAGE_MARGIN) pushPage(true);
    const page = pages[pages.length - 1];
    if (cursor + blockHeight <= safeBottom + 0.5) {
      for (const node of nodes) node.top = cursor + Number(node.top || 0);
      page.objects = [...(page.objects || []), ...nodes];
      cursor += blockHeight;
      return;
    }
    nodes.forEach((node, index) => {
      const lineHeight = boxHeight(node);
      if (cursor + lineHeight > safeBottom + 0.5) pushPage(true);
      node.top = cursor;
      const current = pages[pages.length - 1];
      current.objects = [...(current.objects || []), node];
      cursor += lineHeight + (index < nodes.length - 1 ? LINE_GAP : 0);
    });
  };

  jobs.forEach((job, jobIndex) => {
    const nodes: FabricNode[] = [];
    let top = 0;
    const title = jobLine(job);
    if (title) {
      nodes.push(cloneStyled(titleProto, `exp-${job.id}-title`, title, top));
      top = boxBottom(nodes[nodes.length - 1]);
    }
    if (job.dates.trim()) {
      top += nodes.length ? TITLE_GAP : 0;
      nodes.push(cloneStyled(dateProto, `exp-${job.id}-dates`, job.dates.trim(), top));
      top = boxBottom(nodes[nodes.length - 1]);
    }
    job.bullets.forEach((bullet, bulletIndex) => {
      const text = bulletLine(bullet);
      if (!text) return;
      top += nodes.length ? LINE_GAP : 0;
      nodes.push(cloneStyled(bulletProto, `exp-${job.id}-b${bulletIndex}`, text, top));
      top = boxBottom(nodes[nodes.length - 1]);
    });
    if (!nodes.length) return;
    const blockHeight = Math.max(...nodes.map((node) => Number(node.top || 0) + boxHeight(node)));
    placeNodes(nodes, blockHeight);
    if (jobIndex < jobs.length - 1) cursor += JOB_GAP;
  });

  let sectionGap = SECTION_GAP;
  const grouped: FabricNode[][] = [];
  for (const node of [...suffix].sort((a, b) => Number(a.top || 0) - Number(b.top || 0))) {
    const section = String(node.data?.section || "");
    const last = grouped[grouped.length - 1];
    const lastSection = last ? String(last[0]?.data?.section || "") : "";
    if (last && section && section === lastSection) last.push(node);
    else grouped.push([node]);
  }
  for (const group of grouped) {
    const minTop = Math.min(...group.map((obj) => Number(obj.top || 0)));
    const maxBottom = Math.max(...group.map(boxBottom));
    const groupHeight = maxBottom - minTop;
    const needed = sectionGap + groupHeight;
    if (cursor + needed > safeBottom + 0.5 && groupHeight <= safeBottom - PAGE_MARGIN) {
      pushPage(false);
      sectionGap = 0;
    }
    if (cursor + sectionGap + groupHeight <= safeBottom + 0.5) {
      cursor += sectionGap;
      const delta = cursor - minTop;
      for (const obj of group) obj.top = Number(obj.top || 0) + delta;
      const page = pages[pages.length - 1];
      page.objects = [...(page.objects || []), ...group];
      cursor += groupHeight + 12;
      sectionGap = 0;
      continue;
    }
    const ordered = [...group].sort((a, b) => Number(a.top || 0) - Number(b.top || 0));
    let previousBottom = minTop;
    ordered.forEach((obj) => {
      const originalTop = Number(obj.top || 0);
      const gap = Math.max(0, originalTop - previousBottom);
      const lineHeight = boxHeight(obj);
      if (cursor + sectionGap + gap + lineHeight > safeBottom + 0.5) {
        pushPage(false);
        sectionGap = 0;
        obj.top = cursor;
      } else {
        cursor += sectionGap + gap;
        obj.top = cursor;
        sectionGap = 0;
      }
      const page = pages[pages.length - 1];
      page.objects = [...(page.objects || []), obj];
      cursor += lineHeight;
      previousBottom = originalTop + lineHeight;
    });
    cursor += 12;
  }

  if (pages.length > 1) assignGeneratedPages(snapshot, pages);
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
