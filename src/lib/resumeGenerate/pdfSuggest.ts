import { createEntryId, type ResumeProfile } from "@/lib/resumeGenerate/profile";

type SectionKey = "summary" | "experience" | "education" | "skills" | "certifications" | "languages" | "projects";

const HEADING_LABELS: Array<{ key: SectionKey; label: string }> = [
  { key: "summary", label: "summary" },
  { key: "summary", label: "professional summary" },
  { key: "summary", label: "profile" },
  { key: "summary", label: "objective" },
  { key: "experience", label: "experience" },
  { key: "experience", label: "work experience" },
  { key: "experience", label: "professional experience" },
  { key: "experience", label: "employment" },
  { key: "experience", label: "employment history" },
  { key: "experience", label: "work history" },
  { key: "experience", label: "career history" },
  { key: "education", label: "education" },
  { key: "education", label: "academic background" },
  { key: "skills", label: "skills" },
  { key: "skills", label: "technical skills" },
  { key: "skills", label: "core competencies" },
  { key: "skills", label: "core skills" },
  { key: "skills", label: "key skills" },
  { key: "certifications", label: "certifications" },
  { key: "certifications", label: "certificates" },
  { key: "certifications", label: "licenses" },
  { key: "certifications", label: "licences" },
  { key: "languages", label: "languages" },
  { key: "projects", label: "projects" },
];

function isLetterSpaced(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 4) return false;
  const singles = tokens.filter((token) => /^[A-Za-z]$/.test(token));
  return singles.length / tokens.length >= 0.8;
}

function collapseLetterSpacing(line: string): string {
  const trimmed = line.trim();
  if (!isLetterSpaced(trimmed) || /@|\d/.test(trimmed)) return trimmed;
  return trimmed
    .split(/\s{2,}/)
    .map((part) => {
      const tokens = part.trim().split(/\s+/).filter(Boolean);
      if (tokens.length > 1 && tokens.every((token) => /^[A-Za-z]$/.test(token))) return tokens.join("");
      return part.trim();
    })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function headingOf(line: string): SectionKey | "" {
  const collapsed = collapseLetterSpacing(line).replace(/[:.]+$/g, "").trim().toLowerCase();
  const direct = HEADING_LABELS.find((item) => item.label === collapsed);
  if (direct) return direct.key;
  if (!isLetterSpaced(line)) return "";
  const compact = line.toLowerCase().replace(/[^a-z]/g, "");
  const spaced = HEADING_LABELS.find((item) => item.label.replace(/\s+/g, "") === compact);
  return spaced?.key || "";
}

function looksLikeDate(line: string): boolean {
  return /(\b\d{4}\b|\bpresent\b|\bcurrent\b|\bjan|\bfeb|\bmar|\bapr|\bmay|\bjun|\bjul|\baug|\bsep|\boct|\bnov|\bdec)/i.test(line);
}

function isMostlyDate(line: string): boolean {
  if (!looksLikeDate(line)) return false;
  const words = line
    .replace(/\b(?:0?[1-9]|1[0-2])\s*[\/.\-]\s*(?:19|20)\d{2}\b/gi, " ")
    .replace(/\b(?:19|20)\d{2}\b|\bpresent\b|\bcurrent\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|[–—\-|/.,]/gi, " ")
    .trim();
  return words.split(/\s+/).filter(Boolean).length <= 2 && words.length < 12;
}

function isContactLine(line: string): boolean {
  const value = line.trim();
  if (!value) return false;
  if (value.includes("@")) return true;
  if (/linkedin\.com|\blinkedin\b/i.test(value)) return true;
  const digits = value.replace(/\D/g, "");
  if (digits.length >= 10 && digits.length <= 15) return true;
  return /^[A-Za-z .'-]+,\s*[A-Z]{2}(?:\s+\d{5}(?:-\d{4})?)?$/.test(value);
}

function isBullet(line: string): boolean {
  return /^[•\-–]\s+\S/.test(line.trim());
}

function isSkillLabel(line: string): boolean {
  if (isContactLine(line) || headingOf(line) || isMostlyDate(line)) return false;
  return /^[^:]{2,40}:\s+\S/.test(line.trim());
}

function isCredential(line: string): boolean {
  if (isMostlyDate(line) || isContactLine(line) || headingOf(line) || isSkillLabel(line)) return false;
  return /\b(bachelor|masters?|diploma|degree|university|college|polytechnic|high school|ph\.?d|b\.a\.?|b\.s\.?|m\.a\.?|m\.s\.?|b\.sc|m\.sc)\b/i.test(line);
}

function isSentence(line: string): boolean {
  if (isBullet(line)) return true;
  if (isSkillLabel(line) || headingOf(line) || isMostlyDate(line) || isContactLine(line)) return false;
  if (/\b(?:ltd|llc|inc|corp)\.$/i.test(line) && line.split(/\s+/).filter(Boolean).length <= 8) return false;
  const words = line.split(/\s+/).filter(Boolean);
  if (words.length >= 10) return true;
  return /[.!?]$/.test(line) && words.length >= 5;
}

function isShortFact(line: string): boolean {
  if (!line || isBullet(line) || isMostlyDate(line) || isContactLine(line) || headingOf(line) || isSkillLabel(line) || isSentence(line)) return false;
  const words = line.split(/\s+/).filter(Boolean);
  return words.length >= 1 && words.length <= 8 && line.length <= 80;
}

function isRoleTitle(line: string): boolean {
  if (!isShortFact(line) || isCredential(line)) return false;
  if (/\s(?:—|–|-| at )\s/i.test(line)) return true;
  if (line.includes("/") && line.split(/\s+/).filter(Boolean).length <= 6) return true;
  return /\b(manager|designer|illustrator|artist|analyst|engineer|editor|keeper|producer|coordinator|assistant|developer|director|specialist|intern|consultant|architect|writer|officer|associate|lead)\b/i.test(line);
}

function isEmployerLine(line: string): boolean {
  return isShortFact(line) && !isRoleTitle(line) && !isCredential(line);
}

function isDescription(line: string): boolean {
  return isSentence(line) || isBullet(line);
}

function isShortSkill(line: string): boolean {
  if (!isShortFact(line) || isCredential(line) || isRoleTitle(line)) return false;
  return line.split(/\s+/).filter(Boolean).length <= 4;
}

function sectionAccepts(key: SectionKey, line: string): boolean {
  if (key === "summary") return isSentence(line) && !isCredential(line);
  if (key === "skills") return isSkillLabel(line) || isShortSkill(line);
  if (key === "education") return isCredential(line) || (isShortFact(line) && !isRoleTitle(line));
  if (key === "projects" || key === "certifications" || key === "languages") return isShortFact(line) || isSentence(line);
  return false;
}

function looksLikeName(line: string): boolean {
  if (isContactLine(line) || isBullet(line) || isMostlyDate(line) || headingOf(line)) return false;
  if (line.length > 60 || /[.!?]/.test(line)) return false;
  const words = line.split(/\s+/).filter(Boolean);
  return words.length >= 1 && words.length <= 6;
}

function looksLikeRole(line: string): boolean {
  if (isContactLine(line) || isBullet(line) || isMostlyDate(line) || headingOf(line)) return false;
  if (line.length > 80 || /[.!?]/.test(line)) return false;
  const words = line.split(/\s+/).filter(Boolean);
  if (words.length < 1 || words.length > 8) return false;
  if (/^(i|we|my|our|the|a|an)\b/i.test(line) && words.length > 2) return false;
  return true;
}

export function dedupeTokens(value: string): string {
  const seen = new Set<string>();
  return value
    .split(/\s+/)
    .filter((token) => {
      const key = token.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(" ");
}

function splitTitle(line: string): { title: string; organization: string } {
  const parts = line.split(/\s+(?:—|–|-| at )\s+/i);
  if (parts.length >= 2) {
    return { title: parts[0].trim(), organization: parts.slice(1).join(" ").trim() };
  }
  return { title: line.trim(), organization: "" };
}

function headerFields(header: string[]): { fullName: string; headline: string; contact: string; unused: string[] } {
  const contacts = header.filter((line) => isContactLine(line));
  const contact = dedupeTokens(contacts.join(" · "));
  const rest = header.filter((line) => !isContactLine(line));
  const fullName = rest.find((line) => looksLikeName(line)) || "";
  const headline = rest.find((line) => line !== fullName && looksLikeRole(line)) || "";
  const unused = rest.filter((line) => line !== fullName && line !== headline);
  return { fullName, headline, contact, unused };
}

function linesOf(text: string): string[] {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function joinWrappedLines(lines: string[]): string[] {
  const joined: string[] = [];
  for (const line of lines) {
    const prev = joined[joined.length - 1];
    const wrap = Boolean(prev)
      && !headingOf(prev)
      && !headingOf(line)
      && !isSkillLabel(line)
      && !isRoleTitle(line)
      && !isMostlyDate(line)
      && !isMostlyDate(prev)
      && !isCredential(line)
      && !isCredential(prev)
      && !isRoleTitle(prev)
      && !isBullet(line)
      && !isContactLine(line)
      && !/[.!?]$/.test(prev)
      && (/^[a-z]/.test(line) || (prev.length > 48 && !isSkillLabel(prev)));
    if (wrap) joined[joined.length - 1] = `${prev} ${line}`;
    else joined.push(line);
  }
  return joined;
}

function stripBullet(line: string): string {
  return line.replace(/^[•\-–]\s*/, "").trim();
}

type JobDraft = { title: string; organization: string; dates: string; bullets: string[]; start: number };

function parseJobClusters(rows: string[]): { jobs: JobDraft[]; used: Set<number> } {
  const used = new Set<number>();
  const jobs: JobDraft[] = [];
  rows.forEach((line, index) => {
    if (!isRoleTitle(line) || used.has(index)) return;
    let source = line;
    let dates = "";
    if (source.includes("|")) {
      const parts = source.split("|");
      const right = parts[parts.length - 1]?.trim() || "";
      if (isMostlyDate(right)) {
        dates = right;
        source = parts.slice(0, -1).join("|").trim();
      }
    }
    const split = splitTitle(source);
    let organization = split.organization;
    let cursor = index + 1;
    if (!organization && cursor < rows.length && isEmployerLine(rows[cursor]) && !used.has(cursor)) {
      organization = rows[cursor];
      used.add(cursor);
      cursor += 1;
    }
    const before: string[] = [];
    for (let back = index - 1; back >= 0; back -= 1) {
      if (used.has(back) || headingOf(rows[back]) || isRoleTitle(rows[back]) || isMostlyDate(rows[back]) || isSkillLabel(rows[back]) || isCredential(rows[back])) break;
      if (!isDescription(rows[back])) break;
      before.unshift(rows[back]);
      used.add(back);
    }
    const after: string[] = [];
    while (cursor < rows.length && !used.has(cursor)) {
      const current = rows[cursor];
      if (headingOf(current) || isRoleTitle(current) || isSkillLabel(current) || isCredential(current)) break;
      if (isMostlyDate(current)) {
        const next = rows[cursor + 1];
        if (next && isMostlyDate(next)) break;
        if (!dates) {
          dates = current;
          used.add(cursor);
          cursor += 1;
          if (before.length || after.length) break;
          continue;
        }
        break;
      }
      if (isDescription(current)) {
        after.push(current);
        used.add(cursor);
        cursor += 1;
        continue;
      }
      break;
    }
    used.add(index);
    const bullets = [...before, ...after].map(stripBullet).filter(Boolean);
    jobs.push({ title: split.title, organization, dates, bullets, start: index });
  });
  let index = 0;
  while (index < rows.length) {
    if (used.has(index) || !isMostlyDate(rows[index])) {
      index += 1;
      continue;
    }
    const runStart = index;
    while (index < rows.length && !used.has(index) && isMostlyDate(rows[index])) index += 1;
    const run = rows.slice(runStart, index);
    const dateless = jobs.filter((job) => !job.dates && job.start < runStart);
    if (dateless.length === run.length) {
      dateless.forEach((job, offset) => {
        job.dates = run[offset] || job.dates;
      });
      for (let mark = runStart; mark < index; mark += 1) used.add(mark);
    }
  }
  return { jobs, used };
}

type Suggestion = Pick<
  ResumeProfile,
  | "fullName"
  | "headline"
  | "contact"
  | "summary"
  | "jobs"
  | "education"
  | "skills"
  | "projects"
  | "certifications"
  | "languages"
  | "needsPlacement"
>;

function neighborHeading(lines: string[], index: number, direction: -1 | 1): SectionKey | "" {
  for (let cursor = index + direction; cursor >= 0 && cursor < lines.length; cursor += direction) {
    const key = headingOf(lines[cursor]);
    if (key) return key;
  }
  return "";
}

export function suggestProfileFromText(text: string): Suggestion {
  const lines = joinWrappedLines(linesOf(text));
  const consumed = new Set<number>();
  const headerLines: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (headingOf(line)) break;
    const nonContact = headerLines.filter((item) => !isContactLine(item)).length;
    const takeHeader = isContactLine(line)
      || (nonContact === 0 && looksLikeName(line))
      || (nonContact === 1 && looksLikeRole(line) && !isSentence(line) && !isSkillLabel(line) && !isCredential(line));
    if (!takeHeader) break;
    headerLines.push(line);
    consumed.add(index);
  }

  const skillLines: string[] = [];
  lines.forEach((line, index) => {
    if (consumed.has(index) || !isSkillLabel(line)) return;
    skillLines.push(line);
    consumed.add(index);
  });

  const educationLines: string[] = [];
  lines.forEach((line, index) => {
    if (consumed.has(index) || !isCredential(line)) return;
    educationLines.push(line);
    consumed.add(index);
  });

  const rows = lines.filter((_, index) => !consumed.has(index));
  const rowOrigin = lines.map((_, index) => index).filter((index) => !consumed.has(index));
  const parsed = parseJobClusters(rows);
  parsed.used.forEach((rowIndex) => {
    const origin = rowOrigin[rowIndex];
    if (origin !== undefined) consumed.add(origin);
  });

  const sections = new Map<SectionKey, string[]>();
  const take = (key: SectionKey) => {
    if (!sections.has(key)) sections.set(key, []);
    return sections.get(key) || [];
  };
  skillLines.forEach((line) => take("skills").push(line));
  educationLines.forEach((line) => take("education").push(line));

  const needs: string[] = [];
  const extraContacts: string[] = [];
  lines.forEach((line, index) => {
    if (consumed.has(index) || headingOf(line)) return;
    if (isContactLine(line)) {
      extraContacts.push(line);
      return;
    }
    const prev = neighborHeading(lines, index, -1);
    const next = neighborHeading(lines, index, 1);
    const key = (prev && sectionAccepts(prev, line) ? prev : "") || (next && sectionAccepts(next, line) ? next : "");
    if (!key || key === "experience") {
      needs.push(line);
      return;
    }
    if (key === "skills" && !isSkillLabel(line) && line.length > 120) {
      needs.push(line);
      return;
    }
    take(key).push(line);
  });

  const header = headerFields(headerLines);
  needs.push(...header.unused);
  const contact = dedupeTokens([header.contact, ...extraContacts].filter(Boolean).join(" · "));

  return {
    fullName: header.fullName,
    headline: header.headline,
    contact,
    summary: (sections.get("summary") || []).join(" "),
    jobs: parsed.jobs.map((job) => ({
      id: createEntryId("job"),
      title: job.title,
      organization: job.organization,
      dates: job.dates,
      bullets: job.bullets.length ? job.bullets : [""],
    })),
    education: (sections.get("education") || []).map((line) => ({ id: createEntryId("edu"), line })),
    skills: (sections.get("skills") || []).join(", "),
    projects: (sections.get("projects") || []).map((line) => ({ id: createEntryId("proj"), title: line, description: "" })),
    certifications: (sections.get("certifications") || []).map((line) => ({ id: createEntryId("cert"), line })),
    languages: (sections.get("languages") || []).join(", "),
    needsPlacement: needs.join("\n"),
  };
}

export function mergePdfSuggestion(current: ResumeProfile, extracted: string): ResumeProfile {
  const suggestion = suggestProfileFromText(extracted);
  // A later file import replaces the previous import. Typed details are kept only before the first import.
  const replaceImport = Boolean((current.importedText || "").trim());
  const hasJobs = current.jobs.some((job) => job.title.trim() || job.organization.trim() || job.dates.trim() || job.bullets.some((bullet) => bullet.trim()));
  const keep = (filled: boolean) => filled && !replaceImport;
  return {
    ...current,
    importedText: extracted,
    fullName: keep(Boolean(current.fullName.trim())) ? current.fullName : suggestion.fullName,
    headline: keep(Boolean(current.headline.trim())) ? current.headline : suggestion.headline,
    contact: keep(Boolean(current.contact.trim())) ? current.contact : suggestion.contact,
    summary: keep(Boolean(current.summary.trim())) ? current.summary : suggestion.summary,
    skills: keep(Boolean(current.skills.trim())) ? current.skills : suggestion.skills,
    languages: keep(Boolean(current.languages.trim())) ? current.languages : suggestion.languages,
    needsPlacement: keep(Boolean((current.needsPlacement || "").trim())) ? current.needsPlacement : suggestion.needsPlacement,
    jobs: keep(hasJobs) ? current.jobs : suggestion.jobs,
    education: keep(current.education.some((item) => item.line.trim())) ? current.education : suggestion.education,
    projects: keep(current.projects.some((item) => item.title.trim() || item.description.trim())) ? current.projects : suggestion.projects,
    certifications: keep(current.certifications.some((item) => item.line.trim())) ? current.certifications : suggestion.certifications,
  };
}

/** Keep an edit to the raw extract from changing structured fields. */
export function replaceImportedText(current: ResumeProfile, text: string): ResumeProfile {
  return { ...current, importedText: text };
}
