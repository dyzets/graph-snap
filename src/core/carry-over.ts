import type {
  EdgeId,
  EditorState,
  Graph,
  GraphEdge,
  GraphNode,
  NodeId,
  NodePos,
} from "./graph.ts";

/**
 * Gives a graph just read from text what the text cannot hold, taken from the state it
 * replaces (D18, D34): positions, labels and colors of nodes with the same id, and the
 * color and hidden weight of edges between the same two nodes. Parallel edges are matched
 * in order. New nodes stay unplaced.
 */
export function carryOver(previous: EditorState, next: Graph): EditorState {
  const nodes = new Map<NodeId, GraphNode>();
  const layout = new Map<NodeId, NodePos>();
  for (const id of next.nodes.keys()) {
    nodes.set(id, previous.graph.nodes.get(id) ?? { id });
    const pos = previous.layout.get(id);
    if (pos !== undefined) layout.set(id, pos);
  }

  const key = ({ u, v }: GraphEdge): string =>
    next.directed || u <= v
      ? `${String(u)} ${String(v)}`
      : `${String(v)} ${String(u)}`;
  const candidates = new Map<string, GraphEdge[]>();
  // Reversed, so pop() hands them out in edge order.
  for (const edge of [...previous.graph.edges.values()].reverse()) {
    const list = candidates.get(key(edge));
    if (list === undefined) candidates.set(key(edge), [edge]);
    else list.push(edge);
  }

  // A weight counts as hidden only if it already was: deleting the weight column in the
  // text really deletes the weights.
  const bothUnweighted = !next.weighted && !previous.graph.weighted;
  const edges = new Map<EdgeId, GraphEdge>();
  for (const [id, edge] of next.edges) {
    const old = candidates.get(key(edge))?.pop();
    edges.set(id, {
      ...edge,
      ...(old?.color === undefined ? {} : { color: old.color }),
      ...(bothUnweighted && old?.w !== undefined ? { w: old.w } : {}),
    });
  }

  return { graph: { ...next, nodes, edges }, layout };
}
