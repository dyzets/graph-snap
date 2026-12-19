import type { EdgeId, NodeId } from "../../core/graph.ts";
import type { PlayerState } from "../../player/state.ts";

export type EdgeMark = "examined" | "selected" | "rejected";

/** One mark per edge. What is being looked at now comes before what was decided earlier. */
export const edgeMark = (
  { examinedEdges, edges }: PlayerState,
  id: EdgeId,
): EdgeMark | undefined => (examinedEdges.has(id) ? "examined" : edges.get(id));

/**
 * The component of a node once it is complete. The sets of Kruskal change until the end and
 * never finish a node, so they are not colored.
 */
export const componentOf = (
  { finished, groups }: PlayerState,
  id: NodeId,
): number | undefined => (finished.has(id) ? groups.get(id) : undefined);

/** CSS classes; a finished node can be looked at again, and then shows both. */
export function nodeMarks(state: PlayerState, id: NodeId): string {
  const { examinedNodes, finished, labels } = state;
  const component = componentOf(state, id);
  const marks = [
    ...(finished.has(id)
      ? ["run-finished"]
      : labels.has(id)
        ? ["run-reached"]
        : []),
    // The color itself comes with the style of the node (componentStyle).
    ...(component === undefined ? [] : ["component"]),
    ...(examinedNodes.has(id) ? ["run-current"] : []),
  ];
  return marks.join(" ");
}
