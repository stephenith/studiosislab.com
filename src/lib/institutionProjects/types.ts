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

export type CoverFieldKey =
  | "institution"
  | "projectTitle"
  | "studentName"
  | "studentId"
  | "course"
  | "department"
  | "supervisor"
  | "academicYear";

/** Optional paint settings. Missing values keep the original formatting. */
export type TextPaint = {
  fontFamily?: string;
  /** Catalog variant weight. Absent on older projects, which use bold and italic. */
  fontWeight?: number;
  /** Catalog variant id, such as "400-normal". Absent on the built-in faces. */
  fontVariantId?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontSizePt?: number;
  align?: TextAlign;
  color?: string;
  letterSpacingMm?: number;
  lineSpacing?: number;
  opacity?: number;
};

export type CoverExtraRow = {
  id: string;
  after: CoverFieldKey;
  text: string;
} & TextPaint;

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
  /** Cover rows hidden by Delete. Absent means every row is shown. */
  omittedFields?: CoverFieldKey[];
  fieldStyles?: Partial<Record<CoverFieldKey, TextPaint>>;
  /** Extra lines created by duplicating a cover row. */
  extraRows?: CoverExtraRow[];
};

/** Visible fraction of a source image. Omitted means the whole image. */
export type ImageCrop = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/**
 * Page-relative position in millimetres. Omitted means the block stays in the
 * normal top-to-bottom flow. pageIndex is the page the object was moved onto.
 */
export type BlockPlacement = {
  pageIndex: number;
  xMm: number;
  yMm: number;
  /** Text wrap width, or the displayed image width after a move or resize. */
  widthMm?: number;
  /** Displayed image height. Text height follows wrapping. */
  heightMm?: number;
};

export type ReportImage = {
  src: string;
  storagePath: string | null;
  widthMm: number;
  heightMm: number;
  alt: string;
  /** Photographer or source credit. Omitted from the printed page. */
  attribution?: string;
  opacity?: number;
  crop?: ImageCrop;
};

export type ReportBlock = {
  id: string;
  kind: BlockKind;
  text: string;
  level?: 1 | 2 | 3;
  listKind?: "bullet" | "number";
  /** First visible number for a numbered list. Omitted lists start at 1. */
  listStart?: number;
  align?: TextAlign;
  fontFamily?: string;
  fontWeight?: number;
  fontVariantId?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontSizePt?: number;
  color?: string;
  letterSpacingMm?: number;
  lineSpacing?: number;
  opacity?: number;
  image?: ReportImage;
  /** Independent cover copy. Present only on coverPage blocks. */
  cover?: CoverFields;
  /** Set when the reader drags the block out of the flowing column. */
  placement?: BlockPlacement;
};

export type PageBorderStyle = "none" | "single" | "double" | "dotted";

export type PageChrome = {
  border: PageBorderStyle;
  borderThicknessMm: number;
  borderColor: string;
  borderOpacity: number;
  /** Distance from each page edge to the outer side of the border. Absent values mean 2.5 mm. */
  borderInsetMm?: PageMarginsMm;
  guides: boolean;
  guideOpacity: number;
};

/** Decorative border and writing guides. Absent on projects saved before this feature. */
export type PageChromeSettings = {
  applyToAll: boolean;
  style: PageChrome;
  overrides?: Record<string, PageChrome>;
};

export type InstitutionReport = {
  title: string;
  pageSize: "A4";
  marginsMm: PageMarginsMm;
  cover: CoverFields;
  /** When true, the original cover is kept in the file but omitted from the document and PDF. */
  coverHidden?: boolean;
  /** Omitted or true shows a page number on every page. False hides them. */
  showPageNumbers?: boolean;
  blocks: ReportBlock[];
  /** Omitted when the project has no saved border or writing-guide preference. */
  pageChrome?: PageChromeSettings;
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
