import type { Graph, GraphNode } from "../../core/graph.ts";

/**
 * At least 3:1 on --panel in both themes, and apart from the blue and orange of a run
 * (D51). Their names are i18n keys under style.colors.
 */
export const SWATCHES = [
  { name: "red", color: "#D7263D" },
  { name: "pink", color: "#D63384" },
  { name: "purple", color: "#9A4FE0" },
  { name: "cyan", color: "#1A8FB8" },
  { name: "teal", color: "#0C9488" },
  { name: "green", color: "#2F9E44" },
  { name: "gold", color: "#A87F00" },
  { name: "brown", color: "#9C6B4E" },
] as const;

export const MAX_LABEL_LENGTH = 8;

const segmenter = new Intl.Segmenter();

/** Characters as a reader counts them, not UTF-16 units: an emoji or "é" is one. */
const characters = (text: string): string[] =>
  Array.from(segmenter.segment(text), ({ segment }) => segment);

/**
 * What a typed label changes: undefined for nothing, null for back to the number. The
 * node's own number is no custom label, or it would stop following the numbering.
 */
export function labelChange(
  graph: Pick<Graph, "indexBase">,
  node: GraphNode,
  typed: string,
): string | null | undefined {
  const text = characters(typed.trim()).slice(0, MAX_LABEL_LENGTH).join("");
  const next =
    text === "" || text === String(node.id + graph.indexBase) ? null : text;
  return next === (node.label ?? null) ? undefined : next;
}

export const FULL_LABEL_SIZE = 15;
const SMALLEST = 10;
/** The width a label may take inside the circle, and the width of a character per px. */
const ROOM = 34;
const CHAR_WIDTH = 0.62;

/** The font size of a node's label, in px: smaller for long labels (D51). */
export function labelFontSize(label: string): number {
  const fit = ROOM / (CHAR_WIDTH * characters(label).length);
  return Math.max(SMALLEST, Math.min(FULL_LABEL_SIZE, Math.floor(fit * 2) / 2));
}
