import {
  DEFAULT_MARGINS_MM,
  emptyCover,
  newBlockId,
  type InstitutionReport,
  type ReportBlock,
} from "./types";

export type InstitutionTemplate = {
  id: string;
  version: 1;
  title: string;
  category: string;
  description: string;
  create: () => InstitutionReport;
};

function heading(text: string, level: 1 | 2 = 1): ReportBlock {
  return { id: newBlockId(), kind: "heading", text, level };
}

function paragraph(text: string): ReportBlock {
  return { id: newBlockId(), kind: "paragraph", text, align: "left", fontSizePt: 11 };
}

function report(title: string, blocks: ReportBlock[]): InstitutionReport {
  return {
    title,
    pageSize: "A4",
    marginsMm: { ...DEFAULT_MARGINS_MM },
    cover: { ...emptyCover(), projectTitle: title },
    blocks,
  };
}

export const INSTITUTION_TEMPLATES: InstitutionTemplate[] = [
  {
    id: "college-project",
    version: 1,
    title: "College Project Report",
    category: "College",
    description: "Cover, objectives, method, results, and references.",
    create: () =>
      report("College Project Report", [
        heading("1. Introduction"),
        paragraph("State the problem, who it affects, and what this project examines."),
        heading("2. Objectives"),
        paragraph("List the questions the project will answer."),
        heading("3. Method"),
        paragraph("Describe the materials, steps, and limits of the work."),
        heading("4. Results"),
        paragraph("Summarise what was observed. Add charts or photographs as images."),
        heading("5. Conclusion"),
        paragraph("State the finding and what remains unresolved."),
        heading("6. References"),
        paragraph("List the books, papers, and websites consulted."),
      ]),
  },
  {
    id: "academic-assignment",
    version: 1,
    title: "Academic Assignment",
    category: "Assignment",
    description: "A short assignment with a question, argument, and sources.",
    create: () =>
      report("Academic Assignment", [
        heading("Question"),
        paragraph("Write the assignment question in your own words."),
        heading("Argument"),
        paragraph("State the answer before the explanation."),
        heading("Discussion"),
        paragraph("Develop the argument with examples from the course."),
        heading("Sources"),
        paragraph("Name the readings used for this assignment."),
      ]),
  },
  {
    id: "laboratory-record",
    version: 1,
    title: "Laboratory Record",
    category: "Laboratory",
    description: "Aim, apparatus, procedure, observations, and result.",
    create: () =>
      report("Laboratory Record", [
        heading("Aim"),
        paragraph("State what the experiment measures."),
        heading("Apparatus"),
        paragraph("List the equipment and materials."),
        heading("Procedure"),
        paragraph("Record the steps in the order they were performed."),
        heading("Observations"),
        paragraph("Enter readings and notes. Insert a photograph if the course allows it."),
        heading("Result"),
        paragraph("State the calculated result and its unit."),
      ]),
  },
  {
    id: "research-report",
    version: 1,
    title: "Research Report",
    category: "Research",
    description: "Abstract, review, method, findings, and references.",
    create: () =>
      report("Research Report", [
        heading("Abstract"),
        paragraph("Summarise the question, method, and finding in one paragraph."),
        heading("Background"),
        paragraph("Explain the prior work a reader needs."),
        heading("Method"),
        paragraph("Describe who or what was studied and how."),
        heading("Findings"),
        paragraph("Report the evidence before interpreting it."),
        heading("References"),
        paragraph("List sources in the format required by the department."),
      ]),
  },
  {
    id: "internship-report",
    version: 1,
    title: "Internship Report",
    category: "Internship",
    description: "Organisation, duties, learning, and conclusion.",
    create: () =>
      report("Internship Report", [
        heading("Organisation"),
        paragraph("Name the organisation and the team. Do not include private customer data."),
        heading("Duties"),
        paragraph("Describe the work assigned during the internship."),
        heading("Learning"),
        paragraph("Explain a skill or process learned on the placement."),
        heading("Conclusion"),
        paragraph("Close with what the internship changed in the plan of study."),
      ]),
  },
  {
    id: "blank",
    version: 1,
    title: "Blank Project",
    category: "Blank",
    description: "One empty page.",
    create: () => ({
      title: "Untitled project",
      pageSize: "A4",
      marginsMm: { ...DEFAULT_MARGINS_MM },
      cover: emptyCover(),
      coverHidden: true,
      blocks: [
        {
          id: newBlockId(),
          kind: "heading",
          text: "New project",
          level: 1,
          align: "left",
          bold: true,
          fontSizePt: 22,
        },
      ],
    }),
  },
];

export type InstitutionListing = {
  id: string;
  name: string;
  sample: boolean;
  note: string;
  templateIds: string[];
};

/** Approved schools are added here. The first listing is a sample, not an official college. */
export const INSTITUTION_LISTINGS: InstitutionListing[] = [
  {
    id: "sample-institution",
    name: "Sample institution",
    sample: true,
    note: "A sample listing for trying the workspace. It is not an official school or college.",
    templateIds: ["college-project", "academic-assignment", "laboratory-record", "research-report", "internship-report"],
  },
];

export function templateById(id: string | null | undefined): InstitutionTemplate {
  return INSTITUTION_TEMPLATES.find((template) => template.id === id) || INSTITUTION_TEMPLATES[INSTITUTION_TEMPLATES.length - 1];
}

export function listingById(id: string | null | undefined): InstitutionListing {
  return INSTITUTION_LISTINGS.find((listing) => listing.id === id) || INSTITUTION_LISTINGS[0];
}

export function templatesForListing(id: string | null | undefined): InstitutionTemplate[] {
  const listing = listingById(id);
  return listing.templateIds
    .map((templateId) => INSTITUTION_TEMPLATES.find((template) => template.id === templateId))
    .filter((template): template is InstitutionTemplate => Boolean(template));
}

export function createReportFromTemplate(id: string | null | undefined): InstitutionReport {
  return structuredClone(templateById(id).create());
}
