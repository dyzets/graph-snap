import { describe, expect, it } from "vitest";
import { centroidDecomposition } from "../../../src/algorithms/centroid-decomposition.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { buildGraph, type EdgeSpec } from "../../support/build-graph.ts";
import { lastTable } from "../../support/tree-input.ts";

const path = (n: number) =>
  buildGraph({
    n,
    edges: Array.from({ length: n - 1 }, (_, i): EdgeSpec => [i, i + 1]),
  });

describe("centroid decomposition", () => {
  it("splits a path of 7 in halves", () => {
    const run = collect(centroidDecomposition.run(path(7), {}));
    // 3 first; then the parts of 0 and 4, whose centroids are 1 and 5; then the leaves.
    expect(run.result.sequence).toEqual([3, 1, 5, 0, 2, 4, 6]);
    expect(run.result.groups).toEqual([2, 1, 2, 0, 2, 1, 2]);
    expect(lastTable(run, "algo.table.cpar")).toEqual([
      "1",
      "3",
      "1",
      null,
      "5",
      "3",
      "5",
    ]);
    expect(run.result.summary.args).toEqual({ depth: 3, n: 7 });
  });

  it("walks from the smallest node toward the heavy side", () => {
    const run = collect(centroidDecomposition.run(path(7), {}));
    const walks = eventsOf(run, "step")
      .filter(({ msg }) => msg === "algo.centroidDecomposition.step.walk")
      .map(({ args }) => [args?.["from"], args?.["to"]]);
    // From 0 to 3 in the whole path, 0 to 1 in the left half, 4 to 5 in the right one.
    expect(walks).toEqual([
      ["0", "1"],
      ["1", "2"],
      ["2", "3"],
      ["0", "1"],
      ["4", "5"],
    ]);
  });

  it("queues the parts in the centroid's edge order", () => {
    // A star with center 0, its edges listed to 3, 1, 2.
    const star = buildGraph({
      n: 4,
      edges: [
        [0, 3],
        [1, 0],
        [0, 2],
      ],
    });
    const run = collect(centroidDecomposition.run(star, {}));
    expect(run.result.sequence).toEqual([0, 3, 1, 2]);
    expect(eventsOf(run, "reject").map(({ e }) => e)).toEqual([0, 1, 2]);
  });

  it("is one level on a single node", () => {
    const run = collect(centroidDecomposition.run(buildGraph({ n: 1 }), {}));
    expect(run.result.groups).toEqual([0]);
    expect(run.result.summary.args).toEqual({ depth: 1, n: 1 });
  });
});
