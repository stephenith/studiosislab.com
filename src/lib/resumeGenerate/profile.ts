export type ResumeJob = {
  id: string;
  title: string;
  organization: string;
  dates: string;
  bullets: string[];
};

export type ResumeEducation = { id: string; line: string };
export type ResumeProject = { id: string; title: string; description: string };
export type ResumeCertification = { id: string; line: string };

export type ResumeProfile = {
  fullName: string;
  headline: string;
  contact: string;
  summary: string;
  jobs: ResumeJob[];
  education: ResumeEducation[];
  skills: string;
  projects: ResumeProject[];
  certifications: ResumeCertification[];
  languages: string;
  /** Full PDF text kept for the visitor to review. Never sent to analytics. */
  importedText: string;
  /** Extracted lines that were not confidently matched to a section. */
  needsPlacement: string;
};

export type ResumeSelection = {
  jobIds: string[];
  bulletIndexesByJob: Record<string, number[]>;
  educationIds: string[];
  projectIds: string[];
  certificationIds: string[];
};

export function emptyResumeProfile(): ResumeProfile {
  return {
    fullName: "",
    headline: "",
    contact: "",
    summary: "",
    jobs: [],
    education: [],
    skills: "",
    projects: [],
    certifications: [],
    languages: "",
    importedText: "",
    needsPlacement: "",
  };
}

export function createEntryId(prefix: string): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.randomUUID) return `${prefix}_${cryptoApi.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  return `${prefix}_${Math.random().toString(36).slice(2, 14)}`;
}

export function blankJob(): ResumeJob {
  return { id: createEntryId("job"), title: "", organization: "", dates: "", bullets: [""] };
}

export function jobHasContent(job: ResumeJob): boolean {
  return Boolean(
    job.title.trim() || job.organization.trim() || job.dates.trim() || job.bullets.some((bullet) => bullet.trim())
  );
}
