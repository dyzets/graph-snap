import type { Point } from "./place-nodes.ts";

/** One line drawn by hand, in the coordinates of the graph (D66). */
export interface Stroke {
  /** As `#RRGGBB`; null for the text color of the theme. */
  readonly color: string | null;
  /** At least one; a single point is a dot. */
  readonly points: readonly Point[];
}

/** In the order drawn. Kept beside the graph: neither links nor JSON files have it. */
export type Drawing = readonly Stroke[];

export const STROKE_WIDTH = 3;

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const along = ((p.x - a.x) * dx + (p.y - a.y) * dy) / length;
  const at = length === 0 ? 0 : Math.min(1, Math.max(0, along));
  return Math.hypot(p.x - a.x - at * dx, p.y - a.y - at * dy);
}

/**
 * Leaves out the points that hardly change the line (Ramer, Douglas and Peucker), since a
 * pointer reports far more than are needed. Not recursive: a stroke can be very long.
 */
export function simplify(
  points: readonly Point[],
  tolerance: number,
): readonly Point[] {
  if (points.length < 3) return points;
  const kept = new Set([0, points.length - 1]);
  const waiting: [number, number][] = [[0, points.length - 1]];
  for (let part = waiting.pop(); part !== undefined; part = waiting.pop()) {
    const [from, to] = part;
    const [a, b] = [points[from], points[to]];
    if (a === undefined || b === undefined) continue;
    let farthest = from;
    let distance = tolerance;
    for (let i = from + 1; i < to; i++) {
      const p = points[i];
      const d = p === undefined ? 0 : distanceToSegment(p, a, b);
      if (d > distance) [farthest, distance] = [i, d];
    }
    if (farthest === from) continue;
    kept.add(farthest);
    waiting.push([from, farthest], [farthest, to]);
  }
  return points.filter((_, i) => kept.has(i));
}

/** Whether a round eraser moved from `a` to `b` touches the stroke. */
export function touches(
  { points }: Stroke,
  a: Point,
  b: Point,
  radius: number,
): boolean {
  const reach = radius + STROKE_WIDTH / 2;
  return points.some((p, i) => {
    const before = points[i - 1] ?? p;
    return (
      distanceToSegment(p, a, b) <= reach ||
      distanceToSegment(a, before, p) <= reach ||
      distanceToSegment(b, before, p) <= reach ||
      crosses(a, b, before, p)
    );
  });
}

function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) =>
    Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}
