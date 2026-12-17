import type { Graph, GraphEdge, NodeId } from "../../src/core/graph.ts";

// Two ways to the weight of a minimum spanning forest. Neither builds a tree edge by edge
// as Kruskal and Prim do, and neither uses a DSU or a queue.

type WeightOf = (edge: GraphEdge) => number;

/** The nodes that can be reached from `start`. */
function reachable(edges: readonly GraphEdge[], start: NodeId): Set<NodeId> {
  const seen = new Set([start]);
  for (let before = 0; before < seen.size;) {
    before = seen.size;
    for (const { u, v } of edges) {
      if (seen.has(u)) seen.add(v);
      if (seen.has(v)) seen.add(u);
    }
  }
  return seen;
}

/** Number of connected components. */
export function componentCount({ nodes, edges }: Graph): number {
  const left = new Set(nodes.keys());
  let count = 0;
  for (const start of nodes.keys()) {
    if (!left.has(start)) continue;
    count++;
    for (const v of reachable([...edges.values()], start)) left.delete(v);
  }
  return count;
}

/**
 * Reverse-delete: starts from the whole graph and removes edges, heaviest first, as long
 * as the ends of the edge stay connected without it.
 */
export function reverseDelete(graph: Graph, weightOf: WeightOf): GraphEdge[] {
  let kept = [...graph.edges.values()];
  const heaviestFirst = [...kept].sort((a, b) => weightOf(b) - weightOf(a));
  for (const edge of heaviestFirst) {
    const others = kept.filter((other) => other !== edge);
    if (reachable(others, edge.u).has(edge.v)) kept = others;
  }
  return kept;
}

/** Tries every choice of edges. Only for small graphs: 2^m choices. */
export function bruteForceTotal(graph: Graph, weightOf: WeightOf): number {
  const edges = [...graph.edges.values()];
  const size = graph.nodes.size - componentCount(graph);
  let best = Infinity;
  for (let choice = 0; choice < 2 ** edges.length; choice++) {
    const chosen = edges.filter((_, i) => (choice >> i) % 2 === 1);
    if (chosen.length !== size) continue;
    const total = chosen.reduce((sum, edge) => sum + weightOf(edge), 0);
    if (total >= best) continue;
    // As many edges as a spanning forest has, and as few parts: it is one.
    const part = { ...graph, edges: new Map(chosen.map((e) => [e.id, e])) };
    if (componentCount(part) === graph.nodes.size - size) best = total;
  }
  return best;
}
