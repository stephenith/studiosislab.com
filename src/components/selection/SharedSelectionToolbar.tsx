"use client";

import type { ReactNode } from "react";
import { Copy, Trash2 } from "lucide-react";

const action = "inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600 disabled:opacity-40";

export function SelectionToolbarActions({
  onDuplicate,
  onDelete,
  duplicateLabel = "Duplicate",
  deleteLabel = "Delete",
  duplicateDisabled = false,
  canDelete = true,
  before,
  after,
}: {
  onDuplicate: () => void;
  onDelete: () => void;
  duplicateLabel?: string;
  deleteLabel?: string;
  duplicateDisabled?: boolean;
  canDelete?: boolean;
  before?: ReactNode;
  after?: ReactNode;
}) {
  return (
    <>
      {before}
      <button type="button" className={action} aria-label={duplicateLabel} title={duplicateLabel} disabled={duplicateDisabled} onMouseDown={(event) => event.preventDefault()} onClick={(event) => { event.stopPropagation(); onDuplicate(); }}>
        <Copy size={16} aria-hidden="true" />
      </button>
      {canDelete ? (
        <button type="button" className={action} aria-label={deleteLabel} title={deleteLabel} onMouseDown={(event) => event.preventDefault()} onClick={(event) => { event.stopPropagation(); onDelete(); }}>
          <Trash2 size={16} aria-hidden="true" />
        </button>
      ) : null}
      {after}
    </>
  );
}

/** The one floating Duplicate/Delete toolbar used by Resume and Institution Projects. */
export function SharedSelectionToolbar({
  left,
  top,
  onDuplicate,
  onDelete,
  duplicateLabel,
  deleteLabel,
  duplicateDisabled,
  before,
  after,
  note,
}: {
  left: number;
  top: number;
  onDuplicate: () => void;
  onDelete: () => void;
  duplicateLabel?: string;
  deleteLabel?: string;
  duplicateDisabled?: boolean;
  before?: ReactNode;
  after?: ReactNode;
  note?: string;
}) {
  return (
    <div className="fixed z-50" style={{ left, top, transform: "translateX(-50%)" }} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
      <div className="flex items-center gap-0.5 rounded-lg bg-white p-1 shadow-lg">
        <SelectionToolbarActions
          onDuplicate={onDuplicate}
          onDelete={onDelete}
          duplicateLabel={duplicateLabel}
          deleteLabel={deleteLabel}
          duplicateDisabled={duplicateDisabled}
          before={before}
          after={after}
        />
      </div>
      {note ? <p className="mt-1 max-w-56 rounded-md bg-white px-2 py-1 text-xs text-zinc-700 shadow">{note}</p> : null}
    </div>
  );
}
