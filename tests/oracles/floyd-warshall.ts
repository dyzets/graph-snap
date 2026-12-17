import type { Graph, GraphEdge, NodeId } from "../../src/core/graph.ts";

/**
 * Shortest distances between all pairs of nodes, Infinity when there is no path. Works on a
 * matrix alone, with no source, queue or adjacency list, to share nothing with BFS.
 * Weights must not form a negative cycle.
 */
export function floydWarshall(
  graph: Graph,
  weightOf: (edge: GraphEdge) => number,
): (from: NodeId, to: NodeId) => number {
  const n = graph.nodes.size;
  const matrix = new Float64Array(n * n).fill(Infinity);
  const at = (i: number, j: number): number => matrix[i * n + j] ?? Infinity;
  const lower = (i: number, j: number, value: number): void => {
    if (value < at(i, j)) matrix[i * n + j] = value;
  };

  for (let i = 0; i < n; i++) lower(i, i, 0);
  for (const edge of graph.edges.values()) {
    lower(edge.u, edge.v, weightOf(edge));
    if (!graph.directed) lower(edge.v, edge.u, weightOf(edge));
  }
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) lower(i, j, at(i, k) + at(k, j));
    }
  }
  return at;
}
