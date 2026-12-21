import type { Graph } from "../core/graph.ts";
import type { I18nKey } from "../core/i18n-key.ts";
import type { AnyAlgorithm } from "./types.ts";

/** Why the algorithm cannot run on this graph, with a hint, or undefined (spec 4.2, D70). */
export function runProblem(
  graph: Graph,
  { requires: { directed, nonNegative = false, tree } }: AnyAlgorithm,
): I18nKey | undefined {
  if (graph.nodes.size === 0) return "algo.problem.noNodes";
  // A tree is undirected, so a tree algorithm on a directed graph gets the same hint.
  const mustBeDirected = tree === true ? false : directed;
  if (mustBeDirected !== undefined && mustBeDirected !== graph.directed) {
    return mustBeDirected
      ? "algo.problem.needsDirected"
      : "algo.problem.needsUndirected";
  }
  if (tree === true) {
    if (!isConnected(graph)) return "algo.problem.treeDisconnected";
    // Connected with more than n − 1 edges: a cycle, a self-loop or a multi-edge.
    if (graph.edges.size > graph.nodes.size - 1)
      return "algo.problem.treeCycle";
  }
  // Hidden weights do not count (D20).
  if (nonNegative && graph.weighted) {
    for (const { w = 1 } of graph.edges.values()) {
      if (w < 0) return "algo.problem.negative";
    }
  }
  return undefined;
}

/** Edge directions are ignored; with union–find, so that no list of neighbors is built. */
function isConnected(graph: Graph): boolean {
  const parent = Array.from(graph.nodes.keys());
  const find = (v: number): number => {
    let root = v;
    while (parent[root] !== root) root = parent[root] ?? root;
    while (parent[v] !== root) {
      const next = parent[v] ?? root;
      parent[v] = root;
      v = next;
    }
    return root;
  };
  let parts = graph.nodes.size;
  for (const { u, v } of graph.edges.values()) {
    const a = find(u);
    const b = find(v);
    if (a !== b) {
      parent[a] = b;
      parts--;
    }
  }
  return parts === 1;
}
