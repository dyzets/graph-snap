import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { lca } from "../../../src/algorithms/lca.ts";
import type { Graph, NodeId } from "../../../src/core/graph.ts";
import { nodeLabel } from "../../../src/core/node-label.ts";
import { treeParents } from "../../oracles/tree-parents.ts";
import { naiveLca, treePath } from "../../oracles/tree-path.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { treeArb, TREE_SHAPES } from "../../support/trees.ts";

const inputArb = treeArb({ maxNodes: 20 }).chain((graph) => {
  const node = fc.nat({ max: graph.nodes.size - 1 });
  return fc.record({ graph: fc.constant(graph), root: node, u: node, v: node });
});

function check(graph: Graph, root: NodeId, u: NodeId, v: NodeId): void {
  const run = collect(lca.run(graph, { root, u, v }));
  const answer = naiveLca(graph, root, u, v);
  expect(run.result.summary.args?.["x"]).toBe(
    nodeLabel(graph, graph.nodes.get(answer) ?? { id: answer }),
  );
  expect(run.result.path).toEqual(treePath(graph, u, v));
  expect(run.result.dist).toEqual(treeParents(graph, root).depth);
  // The answer is the last node the query steps visit.
  expect(eventsOf(run, "visit").at(-1)?.v).toBe(answer);
}

describe("lca on random trees", () => {
  it("finds the same node as walking parents, and the tree path", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, root, u, v }) => {
        check(graph, root, u, v);
      }),
    );
  });

  it.each(TREE_SHAPES)("agrees on a %s for every root and pair", (_, graph) => {
    for (const root of graph.nodes.keys()) {
      for (const u of graph.nodes.keys()) {
        for (const v of graph.nodes.keys()) check(graph, root, u, v);
      }
    }
  });
});
