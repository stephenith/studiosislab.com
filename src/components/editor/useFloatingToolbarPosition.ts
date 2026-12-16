"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { selectionToolbarAnchor } from "@/lib/selection/toolbarPosition";

export interface ToolbarPosition {
  top: number;
  left: number;
}

/**
 * Computes floating toolbar position from Fabric canvas selection.
 * Returns position relative to the viewport element (for position: absolute inside viewport).
 */
export function useFloatingToolbarPosition(
  hasSelection: boolean,
  getCanvas: () => { getActiveObject: () => any; lowerCanvasEl?: HTMLCanvasElement } | null,
  viewportRef: React.RefObject<HTMLDivElement | null>,
  zoom: number
): { position: ToolbarPosition | null; isMultipleSelection: boolean } {
  const [position, setPosition] = useState<ToolbarPosition | null>(null);
  const [isMultipleSelection, setIsMultipleSelection] = useState(false);
  const getCanvasRef = useRef(getCanvas);

  useEffect(() => {
    getCanvasRef.current = getCanvas;
  }, [getCanvas]);

  const updatePosition = useCallback(() => {
    const viewport = viewportRef?.current;
    const canvas = getCanvasRef.current();
    if (!viewport || !canvas || !hasSelection) {
      setPosition(null);
      return;
    }
    const active = canvas.getActiveObject();
    if (!active) {
      setPosition(null);
      return;
    }
    setIsMultipleSelection(active.type === "activeSelection");
    const rect = active.getBoundingRect(true);
    const canvasEl = (canvas as any).lowerCanvasEl as HTMLCanvasElement | undefined;
    if (!canvasEl) {
      setPosition(null);
      return;
    }
    const viewportRect = viewport.getBoundingClientRect();
    const canvasElRect = canvasEl.getBoundingClientRect();
    const vpt = (canvas as any).viewportTransform as number[] | undefined;
    const vpt4 = vpt?.[4] ?? 0;
    const vpt5 = vpt?.[5] ?? 0;
    const z = zoom;
    const canvasOffsetTop = canvasElRect.top - viewportRect.top + viewport.scrollTop;
    const canvasOffsetLeft = canvasElRect.left - viewportRect.left + viewport.scrollLeft;
    const anchor = selectionToolbarAnchor({
      objectLeft: rect.left,
      objectTop: rect.top,
      objectWidth: rect.width,
      zoom: z,
      viewportX: vpt4,
      viewportY: vpt5,
      canvasLeft: canvasOffsetLeft,
      canvasTop: canvasOffsetTop,
      scrollLeft: 0,
      scrollTop: 0,
      offsetTop: 0,
    });
    const left = anchor.left;
    const top = anchor.top;

    // Avoid tiny numerical jitter causing extra renders
    setPosition((prev) => {
      if (
        prev &&
        Math.abs(prev.left - left) < 0.5 &&
        Math.abs(prev.top - top) < 0.5
      ) {
        return prev;
      }
      return { left, top };
    });
  }, [hasSelection, viewportRef, zoom]);

  useEffect(() => {
    if (!hasSelection) {
      setPosition(null);
      return;
    }
    updatePosition();
    const canvas = getCanvasRef.current();
    if (!canvas) return;
    const c = canvas as any;
    const onModified = () => updatePosition();
    const onSelectionCreated = () => updatePosition();
    const onSelectionUpdated = () => updatePosition();
    const onSelectionCleared = () => updatePosition();
    c.on?.("object:modified", onModified);
    c.on?.("selection:created", onSelectionCreated);
    c.on?.("selection:updated", onSelectionUpdated);
    c.on?.("selection:cleared", onSelectionCleared);
    return () => {
      c.off?.("object:modified", onModified);
      c.off?.("selection:created", onSelectionCreated);
      c.off?.("selection:updated", onSelectionUpdated);
      c.off?.("selection:cleared", onSelectionCleared);
    };
  }, [hasSelection, zoom, updatePosition]);

  return { position, isMultipleSelection };
}
