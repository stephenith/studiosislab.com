export type ProjectRole = "owner" | "editor" | "viewer";

export type TextAlign = "left" | "center" | "right" | "justify";

export type ReportFont = "helvetica" | "times" | "courier";

export type FontStyleName = "normal" | "bold" | "italic" | "bolditalic";

export type BlockKind = "heading" | "paragraph" | "list" | "image" | "pageBreak" | "coverPage";

export type PageMarginsMm = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type CoverFields = {
  institution: string;
  projectTitle: string;
  studentName: string;
  studentId: string;
  course: string;
  department: string;
  supervisor: string;
  academicYear: string;
  logoSrc: string | null;
  logoStoragePath: string | null;
};

export type ReportImage = {
  src: string;
  storagePath: string | null;
  widthMm: number;
  heightMm: number;
  alt: string;
};

export type ReportBlock = {
  id: string;
  kind: BlockKind;
  text: string;
  level?: 1 | 2;
  listKind?: "bullet" | "number";
  /** First visible number for a numbered list. Omitted lists start at 1. */
  listStart?: number;
  align?: TextAlign;
  fontFamily?: ReportFont;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontSizePt?: number;
  image?: ReportImage;
  /** Independent cover copy. Present only on coverPage blocks. */
  cover?: CoverFields;
};

export type InstitutionReport = {
  title: string;
  pageSize: "A4";
  marginsMm: PageMarginsMm;
  cover: CoverFields;
  /** When true, the original cover is kept in the file but omitted from the document and PDF. */
  coverHidden?: boolean;
  blocks: ReportBlock[];
};

export const A4_MM = { width: 210, height: 297 } as const;

export const DEFAULT_MARGINS_MM: PageMarginsMm = {
  top: 20,
  right: 20,
  bottom: 20,
  left: 20,
};

export function emptyCover(): CoverFields {
  return {
    institution: "",
    projectTitle: "",
    studentName: "",
    studentId: "",
    course: "",
    department: "",
    supervisor: "",
    academicYear: "",
    logoSrc: null,
    logoStoragePath: null,
  };
}

export function newBlockId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `block-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function paragraphBlock(text = ""): ReportBlock {
  return {
    id: newBlockId(),
    kind: "paragraph",
    text,
    align: "left",
    fontSizePt: 11,
  };
}
