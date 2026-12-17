import type { EdgeId, Graph, NodeId } from "../core/graph.ts";

export interface Neighbor {
  readonly e: EdgeId;
  readonly to: NodeId;
}

/**
 * The edges that leave each node, by NodeId, in the order of the input (spec 4.2). In an
 * undirected graph an edge leaves both its ends; a self-loop is listed once.
 */
export function adjacency(graph: Graph): readonly (readonly Neighbor[])[] {
  const lists: Neighbor[][] = Array.from(graph.nodes, () => []);
  for (const { id: e, u, v } of graph.edges.values()) {
    lists[u]?.push({ e, to: v });
    if (!graph.directed && u !== v) lists[v]?.push({ e, to: u });
  }
  return lists;
}
