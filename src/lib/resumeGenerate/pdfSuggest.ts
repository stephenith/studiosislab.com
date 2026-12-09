import { createEntryId, type ResumeProfile } from "@/lib/resumeGenerate/profile";

const HEADING =
  /^(summary|professional summary|profile|experience|work experience|employment|education|skills|technical skills|certifications|licenses|languages|projects)\b/i;

function isHeading(line: string): boolean {
  return HEADING.test(line.trim());
}

function headingKey(line: string): string {
  const value = line.trim().toLowerCase();
  if (value.startsWith("summary") || value.startsWith("professional summary") || value.startsWith("profile")) return "summary";
  if (value.startsWith("experience") || value.startsWith("work") || value.startsWith("employment")) return "experience";
  if (value.startsWith("education")) return "education";
  if (value.startsWith("skill")) return "skills";
  if (value.startsWith("certification") || value.startsWith("license")) return "certifications";
  if (value.startsWith("language")) return "languages";
  if (value.startsWith("project")) return "projects";
  return "";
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

function splitTitle(line: string): { title: string; organization: string } {
  const parts = line.split(/\s+(?:—|–|-| at )\s+/i);
  if (parts.length >= 2) {
    return { title: parts[0].trim(), organization: parts.slice(1).join(" ").trim() };
  }
  return { title: line.trim(), organization: "" };
}

export function suggestProfileFromText(text: string): Pick<
  ResumeProfile,
  "fullName" | "headline" | "contact" | "summary" | "jobs" | "education" | "skills" | "projects" | "certifications" | "languages"
> {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const sections = new Map<string, string[]>();
  let current = "preamble";
  sections.set(current, []);
  for (const line of lines) {
    const key = headingKey(line);
    if (key && isHeading(line)) {
      current = key;
      if (!sections.has(current)) sections.set(current, []);
      continue;
    }
    sections.get(current)?.push(line);
  }

  const preamble = sections.get("preamble") || [];
  const contactLine = preamble.find((line) => /@/.test(line) || /\d{3}/.test(line)) || "";
  const name = preamble.find((line) => line !== contactLine) || "";
  const headline = preamble.find((line) => line !== contactLine && line !== name) || "";

  const jobs: ResumeProfile["jobs"] = [];
  const experience = sections.get("experience") || [];
  let block: string[] = [];
  const flush = () => {
    if (!block.length || jobs.length >= 8) {
      block = [];
      return;
    }
    const content = block;
    const first = content.find((line) => !/^[•\-–]/.test(line) && !isMostlyDate(line));
    if (!first) {
      block = [];
      return;
    }
    let titleSource = first;
    let dates = content.find((line) => line !== first && isMostlyDate(line) && !/^[•\-–]/.test(line)) || "";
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
    block = [];
  };
  for (const line of experience) {
    if (!block.length) {
      block.push(line);
      continue;
    }
    const startsJob = !/^[•\-–]/.test(line) && !isMostlyDate(line) && block.some((item) => /^[•\-–]/.test(item) || looksLikeDate(item));
    if (startsJob) flush();
    block.push(line);
  }
  flush();

  return {
    fullName: name,
    headline,
    contact: contactLine,
    summary: (sections.get("summary") || []).join(" "),
    jobs,
    education: (sections.get("education") || []).slice(0, 8).map((line) => ({ id: createEntryId("edu"), line })),
    skills: (sections.get("skills") || []).join(", "),
    projects: (sections.get("projects") || []).slice(0, 6).map((line) => ({
      id: createEntryId("proj"),
      title: line,
      description: "",
    })),
    certifications: (sections.get("certifications") || []).slice(0, 8).map((line) => ({ id: createEntryId("cert"), line })),
    languages: (sections.get("languages") || []).join(", "),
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
    jobs: hasJobs ? current.jobs : suggestion.jobs,
    education: current.education.some((item) => item.line.trim()) ? current.education : suggestion.education,
    projects: current.projects.some((item) => item.title.trim() || item.description.trim()) ? current.projects : suggestion.projects,
    certifications: current.certifications.some((item) => item.line.trim()) ? current.certifications : suggestion.certifications,
  };
}
