export type ToolbarAnchor = { left: number; top: number };

/**
 * Screen position of the selection toolbar, centered on the object and offset
 * above it. Resume and Institution Projects both use this measurement.
 */
export function selectionToolbarAnchor(input: {
  objectLeft: number;
  objectTop: number;
  objectWidth: number;
  zoom: number;
  viewportX: number;
  viewportY: number;
  canvasLeft: number;
  canvasTop: number;
  scrollLeft: number;
  scrollTop: number;
  offsetTop?: number;
}): ToolbarAnchor {
  const centerX = input.objectLeft + input.objectWidth / 2;
  return {
    left: input.canvasLeft + centerX * input.zoom + input.viewportX + input.scrollLeft,
    top: input.canvasTop + input.objectTop * input.zoom + input.viewportY + input.scrollTop - (input.offsetTop ?? 50),
  };
}
