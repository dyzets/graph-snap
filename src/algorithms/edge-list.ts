import type { NodeId } from "../core/graph.ts";
import { showNumber } from "../core/show-number.ts";

export interface ListedEdge {
  readonly u: NodeId;
  readonly v: NodeId;
  readonly cost: number;
}

/**
 * How many of the next edges are listed. The list is sent again at every step, so a whole
 * list of m edges would take m² / 2 entries: 50 million for the largest graph (D41).
 */
const LISTED = 50;

/** The first edges as `(weight, u–v)`, with a last item "…" when there are more. */
export const listEdges = (
  edges: readonly ListedEdge[],
  label: (v: NodeId) => string,
): string[] => [
  ...edges
    .slice(0, LISTED)
    .map(({ u, v, cost }) => `(${showNumber(cost)}, ${label(u)}–${label(v)})`),
  ...(edges.length > LISTED ? ["…"] : []),
];
