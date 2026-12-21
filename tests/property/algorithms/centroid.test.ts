import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { centroid } from "../../../src/algorithms/centroid.ts";
import type { Graph } from "../../../src/core/graph.ts";
import { bruteCentroids, largestPart } from "../../oracles/largest-part.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { lastTable } from "../../support/tree-input.ts";
import { TREE_SHAPES, treeArb } from "../../support/trees.ts";

function check(graph: Graph): void {
  const run = collect(centroid.run(graph, {}));
  const expected = bruteCentroids(graph);
  expect(run.result.sequence).toEqual(expected);
  expect(expected.length === 1 || expected.length === 2).toBe(true);
  expect(eventsOf(run, "finish").map(({ v }) => v)).toEqual(expected);
  // maxPart[] holds the largest part for every node, not only the centroids.
  const maxPart = lastTable(run, "algo.table.maxPart");
  for (const v of graph.nodes.keys()) {
    expect(maxPart[v]).toBe(largestPart(graph, new Set([v])));
  }
  // Two centroids are joined by an edge, which is chosen.
  expect(eventsOf(run, "select")).toHaveLength(expected.length - 1);
}

describe("centroid", () => {
  it("finds the same nodes as removing each node in turn", async () => {
    await fc.assert(
      fc.property(treeArb({ maxNodes: 16 }), (graph) => {
        check(graph);
      }),
    );
  });

  it.each(TREE_SHAPES)("agrees on a %s", (_, graph) => {
    check(graph);
  });
});
