import type { Drawing, Stroke } from "../core/drawing.ts";
import type { Point } from "../core/place-nodes.ts";
import type { KeyValueStorage } from "./graph-storage.ts";

// Apart from the graph, whose format links and files share: they never hold a drawing (D66).
export const DRAWING_KEY = "graph-snap:drawing";

const COLOR = /^#[0-9a-f]{6}$/i;

/** Returns false when the browser refuses: storage full, or blocked. */
export function saveDrawing(
  storage: KeyValueStorage,
  drawing: Drawing,
): boolean {
  const round = (x: number) => Math.round(x * 10) / 10;
  const strokes = drawing.map(({ color, points }) => [
    color,
    points.flatMap(({ x, y }) => [round(x), round(y)]),
  ]);
  try {
    storage.setItem(DRAWING_KEY, JSON.stringify({ v: 1, strokes }));
    return true;
  } catch {
    return false;
  }
}

/** A stroke that cannot be read is left out: a drawing is not worth a message. */
export function loadDrawing(storage: KeyValueStorage): Drawing {
  try {
    const value: unknown = JSON.parse(storage.getItem(DRAWING_KEY) ?? "null");
    if (typeof value !== "object" || value === null) return [];
    if (!("v" in value) || value.v !== 1 || !("strokes" in value)) return [];
    return listOf(value.strokes).flatMap(readStroke);
  } catch {
    return [];
  }
}

const listOf = (value: unknown): readonly unknown[] =>
  Array.isArray(value) ? value : [];

function readStroke(value: unknown): Stroke[] {
  const [color = null, list] = listOf(value);
  const numbers = listOf(list);
  if (color !== null && !(typeof color === "string" && COLOR.test(color))) {
    return [];
  }
  const points: Point[] = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    const [x, y] = [numbers[i], numbers[i + 1]];
    if (typeof x !== "number" || typeof y !== "number") return [];
    points.push({ x, y });
  }
  return points.length === 0 ? [] : [{ color, points }];
}
