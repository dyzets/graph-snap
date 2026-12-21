import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { bridges } from "../../../src/algorithms/bridges.ts";
import type { Graph } from "../../../src/core/graph.ts";
import { INITIAL_STATE, reduce } from "../../../src/player/state.ts";
import { bruteBridges } from "../../oracles/bridges-brute.ts";
import { collect } from "../../support/algorithm-run.ts";
import { graphArb } from "../../support/arbitraries.ts";
import { TREE_SHAPES } from "../../support/trees.ts";

function check(graph: Graph): void {
  const run = collect(bridges.run(graph, {}));
  const expected = bruteBridges(graph);
  expect(run.result.bridges).toEqual(expected.bridges);
  expect(run.result.cutVertices).toEqual(expected.cutVertices);

  // At the end, bridges are exactly the chosen edges and cut vertices the finished nodes.
  const last = run.events.reduce(reduce, INITIAL_STATE);
  const chosen = [...last.edges]
    .filter(([, status]) => status === "selected")
    .map(([e]) => e);
  expect(new Set(chosen)).toEqual(new Set(expected.bridges));
  expect(last.finished).toEqual(new Set(expected.cutVertices));
}

describe("bridges and cut vertices", () => {
  it("match removing each edge and each node in turn", async () => {
    await fc.assert(
      fc.property(
        graphArb({ directed: false, maxNodes: 12, maxEdges: 18 }).filter(
          (graph) => graph.nodes.size > 0,
        ),
        (graph) => {
          check(graph);
        },
      ),
    );
  });

  it.each(TREE_SHAPES)("on a %s, every edge is a bridge", (_, graph) => {
    check(graph);
    const { result } = collect(bridges.run(graph, {}));
    expect(result.bridges).toHaveLength(graph.edges.size);
  });
});
