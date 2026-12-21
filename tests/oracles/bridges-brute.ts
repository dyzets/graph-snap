import type { EdgeId, Graph, NodeId } from "../../src/core/graph.ts";

/** Components among the nodes not in `gone`, without the edges in `cut`, by union–find. */
function components(
  graph: Graph,
  gone: ReadonlySet<NodeId>,
  cut: ReadonlySet<EdgeId>,
): number {
  const parent = new Map<NodeId, NodeId>();
  const find = (x: NodeId): NodeId => {
    while (parent.get(x) !== x) x = parent.get(x) ?? x;
    return x;
  };
  let count = 0;
  for (const v of graph.nodes.keys()) {
    if (gone.has(v)) continue;
    parent.set(v, v);
    count++;
  }
  for (const { id, u, v } of graph.edges.values()) {
    if (cut.has(id) || gone.has(u) || gone.has(v)) continue;
    const a = find(u);
    const b = find(v);
    if (a !== b) {
      parent.set(a, b);
      count--;
    }
  }
  return count;
}

/**
 * Bridges and cut vertices by their definitions, with no DFS: removing a bridge, or a cut
 * vertex with its edges, raises the number of components (spec 8.2).
 */
export function bruteBridges(graph: Graph): {
  readonly bridges: EdgeId[];
  readonly cutVertices: NodeId[];
} {
  const none = new Set<never>();
  const base = components(graph, none, none);
  return {
    bridges: [...graph.edges.keys()].filter(
      (e) => components(graph, none, new Set([e])) > base,
    ),
    cutVertices: [...graph.nodes.keys()].filter(
      // One component fewer is the removed node itself, when it was alone.
      (v) => components(graph, new Set([v]), none) > base,
    ),
  };
}
