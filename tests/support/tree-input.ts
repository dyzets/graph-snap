import * as fc from "fast-check";
import type { Graph, NodeId } from "../../src/core/graph.ts";
import { eventsOf, type Run } from "./algorithm-run.ts";
import { treeArb, type TreeArbOptions } from "./trees.ts";

/** A random tree and a random node of it, such as a root. */
export const treeWithNodeArb = (
  options: TreeArbOptions = {},
): fc.Arbitrary<{ readonly graph: Graph; readonly root: NodeId }> =>
  treeArb(options).chain((graph) =>
    fc.record({
      graph: fc.constant(graph),
      root: fc.nat({ max: graph.nodes.size - 1 }),
    }),
  );

/** Whether `a` is `b` or one of its ancestors, by the oracle's parents. */
export function isAncestor(
  parent: readonly (NodeId | undefined)[],
  a: NodeId,
  b: NodeId,
): boolean {
  for (let x: NodeId | undefined = b; x !== undefined; x = parent[x]) {
    if (x === a) return true;
  }
  return false;
}

/** The last value of a table, as the panel shows it at the end. */
export const lastTable = (
  run: Run,
  name: string,
): readonly (string | number | null)[] =>
  eventsOf(run, "table").findLast((event) => event.name === name)?.values ?? [];
