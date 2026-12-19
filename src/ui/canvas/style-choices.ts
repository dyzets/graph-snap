import type { Graph, GraphNode } from "../../core/graph.ts";
import { DEFAULT_APPEARANCE } from "../../share/appearance.ts";
import { characters, MAX_NAME_LENGTH } from "../../core/node-name.ts";
import { contrast } from "./component-colors.ts";

/**
 * Black or white, whichever can be read better on a node of this color. One of the two
 * always has at least 4.5:1, which the softer --text would not (D60).
 */
export const labelColorOn = (fill: string): string =>
  contrast(fill, "#000000") >= contrast(fill, "#ffffff")
    ? "#000000"
    : "#ffffff";

/**
 * What a typed label changes: undefined for nothing, null for back to the number. The
 * node's own number is no custom label, or it would stop following the numbering.
 */
export function labelChange(
  graph: Pick<Graph, "indexBase">,
  node: GraphNode,
  typed: string,
): string | null | undefined {
  const text = characters(typed.trim()).slice(0, MAX_NAME_LENGTH).join("");
  const next =
    text === "" || text === String(node.id + graph.indexBase) ? null : text;
  return next === (node.label ?? null) ? undefined : next;
}

/** Between a label and the border, both sides together. */
const LABEL_PADDING = 8;
/** A label that would have to be smaller than this widens its node instead (D64). */
const COMFORTABLE = 12;

/** Roughly, in font sizes; East Asian characters and emoji are wider than Latin ones. */
function labelWidth(label: string): number {
  // Most labels are numbers, and counting characters is slow for thousands of nodes.
  if (/^[\x20-\x7e]*$/.test(label)) return label.length * 0.62;
  return characters(label).reduce(
    (sum, c) => sum + ((c.codePointAt(0) ?? 0) > 0x2e7f ? 1.05 : 0.62),
    0,
  );
}

export interface LabelFit {
  /** In px. */
  readonly fontSize: number;
  /** How far the node reaches past a circle on each side; 0 for a circle. */
  readonly extra: number;
}

/** Long labels are drawn smaller (D51), and longer ones in a wider node (D64). */
export function fitLabel(
  label: string,
  { nodeSize, labelSize } = DEFAULT_APPEARANCE,
): LabelFit {
  const room = nodeSize - LABEL_PADDING;
  const width = labelWidth(label);
  const fit = Math.floor((room / width) * 2) / 2;
  const comfortable = Math.min(labelSize, COMFORTABLE);
  return fit >= comfortable
    ? { fontSize: Math.min(labelSize, fit), extra: 0 }
    : { fontSize: comfortable, extra: (width * comfortable - room) / 2 };
}
