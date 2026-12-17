import type { Graph, NodeId } from "../../src/core/graph.ts";

/**
 * For each node the smallest node of its strongly connected component: two nodes share one
 * when each can reach the other. Uses Warshall's closure over all pairs, with no search.
 */
export function strongComponents(graph: Graph): NodeId[] {
  const nodes = [...graph.nodes.keys()];
  const reaches = nodes.map((u) => nodes.map((v) => u === v));
  for (const { u, v } of graph.edges.values()) {
    const row = reaches[u];
    if (row !== undefined) row[v] = true;
  }
  for (const k of nodes) {
    for (const row of reaches) {
      if (row[k] !== true) continue;
      for (const v of nodes)
        row[v] = row[v] === true || reaches[k]?.[v] === true;
    }
  }
  return nodes.map(
    (u) =>
      nodes.find((v) => reaches[u]?.[v] === true && reaches[v]?.[u] === true) ??
      u,
  );
}
