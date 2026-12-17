import type { Graph, GraphNode } from "./graph.ts";

/** The label on the canvas: the user's own, or the number in the chosen numbering (3.2). */
export function nodeLabel(
  { indexBase }: Pick<Graph, "indexBase">,
  { id, label }: GraphNode,
): string {
  return label ?? String(id + indexBase);
}
