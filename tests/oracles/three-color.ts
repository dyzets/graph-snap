import type { Graph, NodeId } from "../../src/core/graph.ts";

/**
 * Whether a directed graph has a cycle: a depth-first search that meets a gray node, one it
 * has entered but not left. Recursive, for small graphs.
 */
export function hasCycle(graph: Graph): boolean {
  const color = new Map<NodeId, "gray" | "black">();
  const meetsGray = (u: NodeId): boolean => {
    color.set(u, "gray");
    for (const edge of graph.edges.values()) {
      if (edge.u !== u) continue;
      const other = color.get(edge.v);
      if (other === "gray") return true;
      if (other === undefined && meetsGray(edge.v)) return true;
    }
    color.set(u, "black");
    return false;
  };
  return [...graph.nodes.keys()].some((v) => !color.has(v) && meetsGray(v));
}
