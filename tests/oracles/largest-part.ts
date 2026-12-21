import type { Graph, NodeId } from "../../src/core/graph.ts";

/**
 * The size of the largest part left when the nodes in `removed` are taken away, among the
 * nodes in `among`: each part is counted by its own BFS over the edge list.
 */
export function largestPart(
  graph: Graph,
  removed: ReadonlySet<NodeId>,
  among: ReadonlySet<NodeId> = new Set(graph.nodes.keys()),
): number {
  const seen = new Set<NodeId>();
  let largest = 0;
  for (const start of among) {
    if (removed.has(start) || seen.has(start)) continue;
    seen.add(start);
    let size = 0;
    const queue = [start];
    for (let x = queue.shift(); x !== undefined; x = queue.shift()) {
      size++;
      for (const { u, v } of graph.edges.values()) {
        const other = u === x ? v : v === x ? u : undefined;
        if (
          other !== undefined &&
          among.has(other) &&
          !removed.has(other) &&
          !seen.has(other)
        ) {
          seen.add(other);
          queue.push(other);
        }
      }
    }
    largest = Math.max(largest, size);
  }
  return largest;
}

/** The centroids of the nodes in `among` by brute force: every node is removed in turn. */
export function bruteCentroids(
  graph: Graph,
  among: ReadonlySet<NodeId> = new Set(graph.nodes.keys()),
): NodeId[] {
  return [...among]
    .filter((v) => 2 * largestPart(graph, new Set([v]), among) <= among.size)
    .sort((a, b) => a - b);
}
