/**
 * Touch pan and pinch for the diagram, as arithmetic over two samples of the
 * touching fingers. diagram-js has no touch module since v12, so the viewer
 * feeds touch pointers through this and applies the answer to its canvas.
 */

export interface TouchPoint {
  id: number;
  x: number;
  y: number;
}

export interface GestureStep {
  dx: number;
  dy: number;
  /** The zoom factor since the previous sample. */
  scale: number;
  /** Where to zoom about: the fingers' midpoint now. */
  cx: number;
  cy: number;
}

export function gestureStep(previous: readonly TouchPoint[], next: readonly TouchPoint[]): GestureStep {
  const now = midpoint(next);
  // A finger landing or lifting is a new gesture, not a jump.
  const same = previous.length === next.length && next.every((point) => previous.some((before) => before.id === point.id));
  if (!same || next.length === 0) return { dx: 0, dy: 0, scale: 1, cx: now.x, cy: now.y };
  const then = midpoint(previous);
  const before = spread(previous);
  const after = spread(next);
  return {
    dx: now.x - then.x,
    dy: now.y - then.y,
    scale: next.length >= 2 && before > 0 ? after / before : 1,
    cx: now.x,
    cy: now.y,
  };
}

function midpoint(points: readonly TouchPoint[]): { x: number; y: number } {
  if (points.length === 0) return { x: 0, y: 0 };
  const x = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const y = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  return { x, y };
}

/** The distance between the first two fingers. */
function spread(points: readonly TouchPoint[]): number {
  const [a, b] = [...points].sort((one, other) => one.id - other.id);
  if (a === undefined || b === undefined) return 0;
  return Math.hypot(b.x - a.x, b.y - a.y);
}
