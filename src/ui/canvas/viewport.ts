import type { Layout } from "../../core/graph.ts";
import type { Point } from "../../core/place-nodes.ts";

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** The graph point shown in the middle of the canvas, and pixels per graph unit. */
export interface Viewport {
  readonly center: Point;
  readonly scale: number;
}

/** Room around the outermost node centers for circles, self-loops and weights. */
const MARGIN = 80;
const MIN_SCALE = 0.05;

/** Shows every node. Small graphs stay at their normal size. */
export function fitViewport(layout: Layout, { width, height }: Size): Viewport {
  if (layout.size === 0) return { center: { x: 0, y: 0 }, scale: 1 };
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { x, y } of layout.values()) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const scale = Math.min(
    1,
    width / (right - left + 2 * MARGIN),
    height / (bottom - top + 2 * MARGIN),
  );
  return {
    center: { x: (left + right) / 2, y: (top + bottom) / 2 },
    scale: Math.max(MIN_SCALE, scale),
  };
}

/** The SVG transform from graph coordinates to canvas pixels. */
export function viewportTransform(
  { center, scale }: Viewport,
  { width, height }: Size,
): string {
  return `translate(${String(width / 2)} ${String(height / 2)}) scale(${String(scale)}) translate(${String(-center.x)} ${String(-center.y)})`;
}
