/**
 * Selection session contract for StudiosisLab editors.
 *
 * A host provides a surface, selectable text and image objects, and callbacks.
 * The session owns the selection frame, handles, hit testing, drag, text-width
 * resize, proportional image scale, crop Apply/Cancel, and the Duplicate/Delete
 * toolbar. The host owns its document, permissions, history, and export.
 *
 * Resume adopts an existing Fabric canvas. Institution Projects mounts one
 * session on the active page. Future editors call `mountSelectionSession`
 * instead of copying selection controls.
 */

export type SelectionCrop = { x: number; y: number; width: number; height: number };

export type SelectionText = {
  value: string;
  /** Font size in the session's coordinate unit. */
  fontSize: number;
  fontFamily: string;
  fontWeight: number | string;
  fontStyle: "normal" | "italic";
  underline?: boolean;
  align?: "left" | "center" | "right" | "justify";
  fill?: string;
  lineHeight?: number;
  opacity?: number;
  /** Extra space between characters, in the session's coordinate unit. Ignored when align is justify. */
  letterSpacingMm?: number;
  /** Drawn by the editor. The stored text stays plain. */
  list?: { kind: "bullet" | "number"; start: number; indentMm: number };
};

export type SelectionItem = {
  id: string;
  kind: "text" | "image";
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: boolean;
  text?: SelectionText;
  image?: { src: string; alt?: string; crop?: SelectionCrop; opacity?: number };
};

export type SelectionTransform = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type SelectionCropFrame = {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Top of the image frame the crop started from, in page millimetres. */
  previousTop: number;
  /** Height of that frame, in page millimetres. */
  previousHeight: number;
};

export type SelectionCropEdit = { id: string; crop: SelectionCrop; frame?: SelectionCropFrame };

export type SelectionToolbarChrome = {
  left: number;
  top: number;
  kind: "text" | "image";
  id: string;
  /** Set for an Institution Projects group of two or more canvas objects. */
  ids?: string[];
};

export type SelectionSessionOptions = {
  /** Resume passes the canvas it already uses. */
  canvas?: import("fabric").Canvas;
  /** Institution Projects passes a single canvas element for the active page. */
  element?: HTMLCanvasElement;
  width?: number;
  height?: number;
  canEdit: boolean;
  /** Resume text keeps its rotation handle. Project text does not. */
  allowTextRotation: boolean;
  items?: SelectionItem[];
  onSelect?: (id: string | null) => void;
  /** Institution Projects group selection. Resume does not pass this. */
  onSelectIds?: (ids: string[] | null) => void;
  /** A click that missed every session object. Return true when the host handled it. */
  onMiss?: (point: { x: number; y: number }) => boolean;
  onTransform?: (edit: SelectionTransform) => void;
  onCropApply?: (edit: SelectionCropEdit) => void;
  onText?: (edit: { id: string; text: string }) => void;
  onDuplicate?: (id: string) => void;
  onDelete?: (id: string) => void;
  onChrome?: (chrome: SelectionToolbarChrome | null) => void;
  onCropping?: (active: boolean) => void;
  /** Resume document hooks. The session registers these listeners. */
  onSelectionCreated?: () => void;
  onSelectionUpdated?: () => void;
  onSelectionCleared?: () => void;
  onModified?: (event: { target?: unknown }) => void;
  onRotating?: () => void;
  getPageSize?: () => { w: number; h: number };
  setApplying?: (value: boolean) => void;
  cropStateRef?: { current: import("./cropController").CropSessionState | null };
};

export type SelectionSession = {
  update(items: SelectionItem[]): void;
  beginCrop(): { ok: true } | { ok: false; error: string };
  readCrop():
    | { ok: true; image: { set: (patch: Record<string, unknown>) => void; setCoords?: () => void }; patch: Record<string, unknown> }
    | { ok: false; error: string };
  /** Project documents store crop as source fractions and the crop rectangle’s page frame. */
  applyFractionCrop(): { ok: true } | { ok: false; error: string };
  endCrop(restoreSelection: boolean): void;
  cancelCrop(): void;
  resize(width: number, height: number): void;
  /** Restore a group selection after Undo. No-op until every id is on the canvas. */
  selectIds(ids: string[]): void;
  destroy(): void;
};
