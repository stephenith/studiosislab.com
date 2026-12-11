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
    .replace(/\b\d{4}\b|\bpresent\b|\bcurrent\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|[–—\-|/.,]/gi, "")
    .trim();
  return words.length < 3;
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

function isTitleLine(line: string): boolean {
  return !isBullet(line) && !isMostlyDate(line) && !isContactLine(line) && !headingOf(line);
}

function isJobStart(line: string, next: string | undefined): boolean {
  if (isBullet(line)) return true;
  if (isMostlyDate(line)) return true;
  if (/\s(?:—|–|-| at )\s/i.test(line) && !isContactLine(line)) {
    if (!next || isMostlyDate(next) || isBullet(next) || /\s(?:—|–|-| at )\s/i.test(next)) return true;
  }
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

function splitHeader(lines: string[]): { header: string[]; rest: string[] } {
  let index = 0;
  for (; index < lines.length; index += 1) {
    if (index > 0 && isJobStart(lines[index], lines[index + 1])) break;
  }
  return { header: lines.slice(0, index), rest: lines.slice(index) };
}

function linesOf(text: string): string[] {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function parseJobs(experience: string[], needs: string[]): ResumeProfile["jobs"] {
  const jobs: ResumeProfile["jobs"] = [];
  let block: string[] = [];
  const flush = () => {
    if (!block.length) return;
    const content = block;
    block = [];
    const first = content.find((line) => isTitleLine(line));
    if (!first) {
      needs.push(...content);
      return;
    }
    let titleSource = first;
    let dates = content.find((line) => line !== first && isMostlyDate(line) && !isBullet(line)) || "";
    if (!dates && titleSource.includes("|")) {
      const parts = titleSource.split("|");
      const right = parts.pop()?.trim() || "";
      if (looksLikeDate(right)) {
        dates = right;
        titleSource = parts.join("|").trim();
      }
    }
    const split = splitTitle(titleSource);
    const bullets = content
      .filter((line) => line !== first && line !== dates)
      .map((line) => line.replace(/^[•\-–]\s*/, "").trim())
      .filter(Boolean);
    jobs.push({
      id: createEntryId("job"),
      title: split.title,
      organization: split.organization,
      dates,
      bullets: bullets.length ? bullets : [""],
    });
  };
  for (const line of experience) {
    if (isTitleLine(line) && block.some((item) => isTitleLine(item))) flush();
    block.push(line);
  }
  flush();
  return jobs;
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

export function suggestProfileFromText(text: string): Suggestion {
  const lines = linesOf(text);
  const headingIndexes = lines
    .map((line, index) => (headingOf(line) ? index : -1))
    .filter((index) => index >= 0);
  const needs: string[] = [];
  const sections = new Map<SectionKey, string[]>();
  const take = (key: SectionKey) => {
    if (!sections.has(key)) sections.set(key, []);
    return sections.get(key) || [];
  };

  let headerLines: string[] = [];
  if (!headingIndexes.length) {
    const split = splitHeader(lines);
    headerLines = split.header;
    needs.push(...split.rest);
  } else {
    const first = headingIndexes[0];
    const last = headingIndexes[headingIndexes.length - 1];
    const split = splitHeader(lines.slice(0, first));
    headerLines = split.header;
    const afterLast = lines.slice(last + 1);
    const reversed = split.rest.length >= 2 && afterLast.length === 0;
    if (!reversed) {
      needs.push(...split.rest);
      headingIndexes.forEach((start, index) => {
        const key = headingOf(lines[start]);
        if (!key) return;
        const end = index + 1 < headingIndexes.length ? headingIndexes[index + 1] : lines.length;
        take(key).push(...lines.slice(start + 1, end).filter((line) => !headingOf(line)));
      });
    } else {
      const firstKey = headingOf(lines[first]);
      if (firstKey) take(firstKey).push(...split.rest);
      for (let index = 0; index < headingIndexes.length - 1; index += 1) {
        const key = headingOf(lines[headingIndexes[index + 1]]);
        if (!key) continue;
        take(key).push(...lines.slice(headingIndexes[index] + 1, headingIndexes[index + 1]).filter((line) => !headingOf(line)));
      }
      needs.push(...afterLast);
    }
  }

  const header = headerFields(headerLines);
  needs.push(...header.unused);

  const skillLines = (sections.get("skills") || []).filter((line) => line.length <= 120);
  needs.push(...(sections.get("skills") || []).filter((line) => line.length > 120));

  return {
    fullName: header.fullName,
    headline: header.headline,
    contact: header.contact,
    summary: (sections.get("summary") || []).join(" "),
    jobs: parseJobs(sections.get("experience") || [], needs),
    education: (sections.get("education") || []).map((line) => ({ id: createEntryId("edu"), line })),
    skills: skillLines.join(", "),
    projects: (sections.get("projects") || []).map((line) => ({ id: createEntryId("proj"), title: line, description: "" })),
    certifications: (sections.get("certifications") || []).map((line) => ({ id: createEntryId("cert"), line })),
    languages: (sections.get("languages") || []).join(", "),
    needsPlacement: needs.join("\n"),
  };
}

export function mergePdfSuggestion(current: ResumeProfile, extracted: string): ResumeProfile {
  const suggestion = suggestProfileFromText(extracted);
  const hasJobs = current.jobs.some((job) => job.title.trim() || job.organization.trim() || job.dates.trim() || job.bullets.some((bullet) => bullet.trim()));
  return {
    ...current,
    importedText: extracted,
    fullName: current.fullName.trim() ? current.fullName : suggestion.fullName,
    headline: current.headline.trim() ? current.headline : suggestion.headline,
    contact: current.contact.trim() ? current.contact : suggestion.contact,
    summary: current.summary.trim() ? current.summary : suggestion.summary,
    skills: current.skills.trim() ? current.skills : suggestion.skills,
    languages: current.languages.trim() ? current.languages : suggestion.languages,
    needsPlacement: (current.needsPlacement || "").trim() ? current.needsPlacement : suggestion.needsPlacement,
    jobs: hasJobs ? current.jobs : suggestion.jobs,
    education: current.education.some((item) => item.line.trim()) ? current.education : suggestion.education,
    projects: current.projects.some((item) => item.title.trim() || item.description.trim()) ? current.projects : suggestion.projects,
    certifications: current.certifications.some((item) => item.line.trim()) ? current.certifications : suggestion.certifications,
  };
}

/** Keep an edit to the raw extract from changing structured fields. */
export function replaceImportedText(current: ResumeProfile, text: string): ResumeProfile {
  return { ...current, importedText: text };
}
