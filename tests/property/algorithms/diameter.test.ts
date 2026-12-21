import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { diameter } from "../../../src/algorithms/diameter.ts";
import type { Graph } from "../../../src/core/graph.ts";
import { floydWarshall } from "../../oracles/floyd-warshall.ts";
import { collect } from "../../support/algorithm-run.ts";
import { TREE_SHAPES, treeArb } from "../../support/trees.ts";

/** Non-negative weights, whole and real, zero included (D75). */
const weight = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 1000 }) },
  {
    weight: 1,
    arbitrary: fc.double({ min: 0, max: 1e6, noNaN: true }),
  },
);
const weightOf = (graph: Graph) => (e: { readonly w?: number }) =>
  graph.weighted ? (e.w ?? 1) : 1;

function check(graph: Graph): void {
  const { result } = collect(diameter.run(graph, {}));
  const distance = floydWarshall(graph, weightOf(graph));
  let longest = 0;
  for (const u of graph.nodes.keys()) {
    for (const v of graph.nodes.keys()) {
      longest = Math.max(longest, distance(u, v));
    }
  }
  const total = result.total ?? NaN;
  expect(Math.abs(total - longest)).toBeLessThanOrEqual(
    1e-9 * Math.max(1, longest),
  );

  // The path is a simple path whose weight is the total.
  const path = result.path ?? [];
  const seen = new Set<number>();
  let weightSum = 0;
  let at: number | undefined;
  for (const e of path) {
    const edge = graph.edges.get(e);
    expect(edge).toBeDefined();
    if (edge === undefined) return;
    if (at === undefined) {
      // Start from the end of the first edge that the second edge does not share.
      const next = graph.edges.get(path[1] ?? -1);
      at =
        next === undefined || next.u === edge.u || next.v === edge.u
          ? edge.v
          : edge.u;
      seen.add(at);
    }
    expect([edge.u, edge.v]).toContain(at);
    at = edge.u === at ? edge.v : edge.u;
    expect(seen.has(at)).toBe(false);
    seen.add(at);
    weightSum += weightOf(graph)(edge);
  }
  expect(Math.abs(weightSum - total)).toBeLessThanOrEqual(
    1e-9 * Math.max(1, total),
  );
}

describe("tree diameter", () => {
  it("is the longest Floyd–Warshall distance, along a real path", async () => {
    await fc.assert(
      fc.property(treeArb({ maxNodes: 16, weight }), (graph) => {
        check(graph);
      }),
    );
  });

  it.each(TREE_SHAPES)("agrees on a %s", (_, graph) => {
    check(graph);
  });
});
