import type { Graph, GraphEdge, NodeId } from "../../src/core/graph.ts";

/**
 * Distances from one node, Infinity when there is no path: goes over the whole edge list
 * until nothing changes. No queue, no order of nodes and no adjacency list, to share
 * nothing with Dijkstra. Throws on a negative cycle.
 */
export function bellmanFord(
  graph: Graph,
  source: NodeId,
  weightOf: (edge: GraphEdge) => number,
): number[] {
  const distance = Array.from(graph.nodes, () => Infinity);
  distance[source] = 0;
  const lower = (from: NodeId, to: NodeId, w: number): boolean => {
    const through = (distance[from] ?? Infinity) + w;
    if (through >= (distance[to] ?? Infinity)) return false;
    distance[to] = through;
    return true;
  };

  for (let round = 0; round <= graph.nodes.size; round++) {
    let changed = false;
    for (const edge of graph.edges.values()) {
      const w = weightOf(edge);
      if (lower(edge.u, edge.v, w)) changed = true;
      if (!graph.directed && lower(edge.v, edge.u, w)) changed = true;
    }
    if (!changed) return distance;
  }
  throw new Error("negative cycle");
}
