import type { Graph } from "../core/graph.ts";
import type { I18nKey } from "../core/i18n-key.ts";
import type { AnyAlgorithm } from "./types.ts";

/** Why the algorithm cannot run on this graph, with a hint, or undefined (spec 4.2). */
export function runProblem(
  graph: Graph,
  { requires: { directed, nonNegative = false } }: AnyAlgorithm,
): I18nKey | undefined {
  if (graph.nodes.size === 0) return "algo.problem.noNodes";
  if (directed !== undefined && directed !== graph.directed) {
    return directed
      ? "algo.problem.needsDirected"
      : "algo.problem.needsUndirected";
  }
  // Hidden weights do not count (D20).
  if (nonNegative && graph.weighted) {
    for (const { w = 1 } of graph.edges.values()) {
      if (w < 0) return "algo.problem.negative";
    }
  }
  return undefined;
}
