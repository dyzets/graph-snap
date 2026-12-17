import type { EdgeId, NodeId } from "../../core/graph.ts";
import type { PlayerState } from "../../player/state.ts";

export type EdgeMark = "examined" | "selected" | "rejected";

/** One mark per edge. What is being looked at now comes before what was decided earlier. */
export const edgeMark = (
  { examinedEdges, edges }: PlayerState,
  id: EdgeId,
): EdgeMark | undefined => (examinedEdges.has(id) ? "examined" : edges.get(id));

/** CSS classes; a finished node can be looked at again, and then shows both. */
export function nodeMarks(
  { examinedNodes, finished, labels }: PlayerState,
  id: NodeId,
): string {
  const marks = [
    ...(finished.has(id)
      ? ["run-finished"]
      : labels.has(id)
        ? ["run-reached"]
        : []),
    ...(examinedNodes.has(id) ? ["run-current"] : []),
  ];
  return marks.join(" ");
}
