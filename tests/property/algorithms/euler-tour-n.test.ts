import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { eulerTourN } from "../../../src/algorithms/euler-tour-n.ts";
import type { Graph, NodeId } from "../../../src/core/graph.ts";
import { treeParents } from "../../oracles/tree-parents.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import {
  isAncestor,
  lastTable,
  treeWithNodeArb,
} from "../../support/tree-input.ts";
import { TREE_SHAPES } from "../../support/trees.ts";

/** The checks of spec 8.2, with subtrees from the BFS oracle's parents. */
function check(graph: Graph, root: NodeId): void {
  const run = collect(eulerTourN.run(graph, { root }));
  const order = run.result.sequence ?? [];
  const n = graph.nodes.size;
  const { parent } = treeParents(graph, root);

  expect([...order].sort((a, b) => a - b)).toEqual([...graph.nodes.keys()]);
  const tin = lastTable(run, "algo.table.tin");
  const tout = lastTable(run, "algo.table.tout");
  for (let v = 0; v < n; v++) {
    // Places count from 1 (D71).
    expect(order[Number(tin[v]) - 1]).toBe(v);
    const subtree = [...graph.nodes.keys()].filter((w) =>
      isAncestor(parent, v, w),
    );
    const places = order
      .slice(Number(tin[v]) - 1, Number(tout[v]))
      .sort((a, b) => a - b);
    expect(places).toEqual(subtree);
  }

  const labels = new Map(
    eventsOf(run, "setLabel").map(({ v, text }) => [v, text]),
  );
  for (let v = 0; v < n; v++) {
    expect(labels.get(v)).toBe(`${String(tin[v])}/${String(tout[v])}`);
  }
  expect(
    eventsOf(run, "finish")
      .map(({ v }) => v)
      .sort((a, b) => a - b),
  ).toEqual([...graph.nodes.keys()]);
}

describe("euler tour (n)", () => {
  it("passes the oracle checks on random trees", async () => {
    await fc.assert(
      fc.property(treeWithNodeArb(), ({ graph, root }) => {
        check(graph, root);
      }),
    );
  });

  it.each(TREE_SHAPES)("passes them on a %s from every root", (_, graph) => {
    for (const root of graph.nodes.keys()) check(graph, root);
  });
});
