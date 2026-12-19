import type {
  EdgeId,
  EditorState,
  Graph,
  GraphEdge,
  GraphNode,
  NodeId,
  NodePos,
} from "./graph.ts";
import { nodeLabel } from "./node-label.ts";
import { isNamed } from "./node-name.ts";

/**
 * Which old node each new one was. Numbers stay the same nodes. Names are matched first; a
 * new name then takes the place of the node it seems to rename (D64).
 */
function oldNodes(previous: Graph, next: Graph): Map<NodeId, NodeId> {
  const old = new Map<NodeId, NodeId>();
  if (!isNamed(next)) {
    for (const id of next.nodes.keys()) {
      if (previous.nodes.has(id)) old.set(id, id);
    }
    return old;
  }
  const byName = new Map(
    [...previous.nodes.values()].map((node) => [
      nodeLabel(previous, node),
      node.id,
    ]),
  );
  const taken = new Set<NodeId>();
  for (const node of next.nodes.values()) {
    const id = byName.get(nodeLabel(next, node));
    if (id === undefined) continue;
    old.set(node.id, id);
    taken.add(id);
  }
  for (const id of next.nodes.keys()) {
    if (!old.has(id) && previous.nodes.has(id) && !taken.has(id)) {
      old.set(id, id);
    }
  }
  return old;
}

/**
 * Gives a graph just read from text what the text cannot hold, taken from the state it
 * replaces (D18, D34): positions, labels and colors of nodes with the same id, and the
 * color and hidden weight of edges between the same two nodes. Parallel edges are matched
 * in order. New nodes stay unplaced. `wasNamed`: the old labels came from the text, so they
 * go with it.
 */
export function carryOver(
  previous: EditorState,
  next: Graph,
  wasNamed = false,
): EditorState {
  const old = oldNodes(previous.graph, next);
  const nodes = new Map<NodeId, GraphNode>();
  const layout = new Map<NodeId, NodePos>();
  const renumbered = new Map<NodeId, NodeId>();
  for (const { id, label } of next.nodes.values()) {
    const from = old.get(id) ?? -1;
    renumbered.set(from, id);
    const before = previous.graph.nodes.get(from);
    const kept = label ?? (wasNamed ? undefined : before?.label);
    nodes.set(id, {
      id,
      ...(kept === undefined ? {} : { label: kept }),
      ...(before?.color === undefined ? {} : { color: before.color }),
    });
    const pos = previous.layout.get(from);
    if (pos !== undefined) layout.set(id, pos);
  }

  const key = ({ u, v }: Pick<GraphEdge, "u" | "v">): string =>
    next.directed || u <= v
      ? `${String(u)} ${String(v)}`
      : `${String(v)} ${String(u)}`;
  const candidates = new Map<string, GraphEdge[]>();
  // Reversed, so pop() hands them out in edge order.
  for (const edge of [...previous.graph.edges.values()].reverse()) {
    const u = renumbered.get(edge.u);
    const v = renumbered.get(edge.v);
    if (u === undefined || v === undefined) continue;
    const list = candidates.get(key({ u, v }));
    if (list === undefined) candidates.set(key({ u, v }), [edge]);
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
