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
const MAX_SCALE = 4;

/** Distance between grid dots at normal size. */
const GRID_STEP = 22;

/** Shows every node. Small graphs stay at their normal size, which is 1 outside presentation. */
export function fitViewport(
  layout: Layout,
  { width, height }: Size,
  normal = 1,
): Viewport {
  if (layout.size === 0) return { center: { x: 0, y: 0 }, scale: normal };
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { x, y } of layout.values()) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const scale = Math.min(
    normal,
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

/** The graph point shown at a canvas pixel. */
export function toGraphPoint(
  { center, scale }: Viewport,
  { width, height }: Size,
  pixel: Point,
): Point {
  return {
    x: center.x + (pixel.x - width / 2) / scale,
    y: center.y + (pixel.y - height / 2) / scale,
  };
}

/** The canvas pixel where a graph point is shown. */
export function toPixel(
  { center, scale }: Viewport,
  { width, height }: Size,
  point: Point,
): Point {
  return {
    x: width / 2 + (point.x - center.x) * scale,
    y: height / 2 + (point.y - center.y) * scale,
  };
}

/** Zooms so that the graph point under `pixel` stays there. */
export function zoomAt(
  viewport: Viewport,
  size: Size,
  pixel: Point,
  factor: number,
): Viewport {
  const scale = Math.min(
    MAX_SCALE,
    Math.max(MIN_SCALE, viewport.scale * factor),
  );
  const fixed = toGraphPoint(viewport, size, pixel);
  const moved = toGraphPoint({ ...viewport, scale }, size, pixel);
  return {
    center: {
      x: viewport.center.x + fixed.x - moved.x,
      y: viewport.center.y + fixed.y - moved.y,
    },
    scale,
  };
}

/** Moves the drawing by a distance in pixels. */
export function panBy({ center, scale }: Viewport, by: Point): Viewport {
  return {
    center: { x: center.x - by.x / scale, y: center.y - by.y / scale },
    scale,
  };
}

/** The dot grid moves and zooms with the graph, but its dots never get too dense. */
export function gridBackground(
  { center, scale }: Viewport,
  { width, height }: Size,
): { readonly backgroundSize: string; readonly backgroundPosition: string } {
  let step = GRID_STEP * scale;
  while (step < GRID_STEP * 0.75) step *= 2;
  while (step > GRID_STEP * 1.5) step /= 2;
  // Each dot is in the middle of its tile.
  const x = width / 2 - center.x * scale - step / 2;
  const y = height / 2 - center.y * scale - step / 2;
  return {
    backgroundSize: `${String(step)}px ${String(step)}px`,
    backgroundPosition: `${String(x)}px ${String(y)}px`,
  };
}
