export const GENERATION_TEMPLATE_IDS = ["t101", "t103", "t105"] as const;

export type GenerationTemplateId = (typeof GENERATION_TEMPLATE_IDS)[number];

export type JobSlot = {
  title: string;
  dates: string;
  bullets: string[];
};

export type DesignCapacity = {
  jobs: number;
  bulletsPerJob: number;
  education: number;
  projects: number;
  certifications: number;
  skills: boolean;
  languages: boolean;
};

export type GenerationDesign = {
  id: GenerationTemplateId;
  title: string;
  capacity: DesignCapacity;
  capacityLabel: string;
  name: string;
  headline: string;
  contact: string;
  summary: string;
  jobs: JobSlot[];
  education: string[];
  skills?: string;
  projects: Array<{ title: string; description: string }>;
  certifications: string[];
  languages?: string;
};

const TWO_JOBS: JobSlot[] = [
  {
    title: "block-experience-2-t2",
    dates: "block-experience-2-t3",
    bullets: [
      "block-experience-2-t4",
      "block-experience-2-t5",
      "block-experience-2-t6",
      "block-experience-2-t7",
    ],
  },
  {
    title: "block-experience-2-t8",
    dates: "block-experience-2-t9",
    bullets: [
      "block-experience-2-t10",
      "block-experience-2-t11",
      "block-experience-2-t12",
      "block-experience-2-t13",
    ],
  },
];

export const GENERATION_DESIGNS: Record<GenerationTemplateId, GenerationDesign> = {
  t101: {
    id: "t101",
    title: "Marketing Manager Resume",
    capacity: {
      jobs: 2,
      bulletsPerJob: 4,
      education: 1,
      projects: 0,
      certifications: 2,
      skills: true,
      languages: true,
    },
    capacityLabel: "2 jobs, 4 bullets each, all education entries, skills, 2 certifications, languages",
    name: "block-header-0-t1",
    headline: "block-header-0-t2",
    contact: "block-header-0-t3",
    summary: "block-summary-1-t2",
    jobs: TWO_JOBS,
    education: ["block-education-3-t2"],
    skills: "block-skills-4-t2",
    projects: [],
    certifications: ["block-certifications-5-t2", "block-certifications-5-t3"],
    languages: "block-languages-6-t2",
  },
  t103: {
    id: "t103",
    title: "Graphic Designer Resume",
    capacity: {
      jobs: 2,
      bulletsPerJob: 4,
      education: 1,
      projects: 2,
      certifications: 0,
      skills: true,
      languages: true,
    },
    capacityLabel: "2 jobs, 4 bullets each, 2 projects, all education entries, skills, languages",
    name: "block-header-0-t0",
    headline: "block-header-0-t1",
    contact: "block-header-0-t2",
    summary: "block-summary-1-t2",
    jobs: TWO_JOBS,
    education: ["block-education-5-t2"],
    skills: "block-skills-4-t2",
    projects: [
      { title: "block-projects-3-t2", description: "block-projects-3-t3" },
      { title: "block-projects-3-t4", description: "block-projects-3-t5" },
    ],
    certifications: [],
    languages: "block-languages-6-t2",
  },
  t105: {
    id: "t105",
    title: "Office Manager Resume",
    capacity: {
      jobs: 2,
      bulletsPerJob: 4,
      education: 1,
      projects: 2,
      certifications: 2,
      skills: true,
      languages: false,
    },
    capacityLabel: "2 jobs, 4 bullets on the first and 3 on the second, 2 projects, all education entries, skills, 2 certifications",
    name: "block-header-0-t0",
    headline: "block-header-0-t1",
    contact: "block-header-0-t3",
    summary: "block-summary-1-t2",
    jobs: [
      TWO_JOBS[0],
      {
        title: "block-experience-2-t8",
        dates: "block-experience-2-t9",
        bullets: ["block-experience-2-t10", "block-experience-2-t11", "block-experience-2-t12"],
      },
    ],
    education: ["block-education-5-t2"],
    skills: "block-skills-4-t2",
    projects: [
      { title: "block-projects-3-t2", description: "block-projects-3-t3" },
      { title: "block-projects-3-t4", description: "block-projects-3-t5" },
    ],
    certifications: ["block-certifications-6-t2", "block-certifications-6-t3"],
    languages: undefined,
  },
};

export function isGenerationTemplateId(value: string | null | undefined): value is GenerationTemplateId {
  return GENERATION_TEMPLATE_IDS.includes(String(value || "") as GenerationTemplateId);
}

export function generationDesign(id: GenerationTemplateId): GenerationDesign {
  return GENERATION_DESIGNS[id];
}

export async function loadGenerationTemplate(id: GenerationTemplateId): Promise<unknown> {
  if (id === "t101") return (await import("@/data/template-json/t101.json")).default;
  if (id === "t103") return (await import("@/data/template-json/t103.json")).default;
  return (await import("@/data/template-json/t105.json")).default;
}
