import { describe, expect, it } from "vitest";
import { centroid } from "../../../src/algorithms/centroid.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { buildGraph, type EdgeSpec } from "../../support/build-graph.ts";
import { lastTable } from "../../support/tree-input.ts";

const path = (n: number) =>
  buildGraph({
    n,
    edges: Array.from({ length: n - 1 }, (_, i): EdgeSpec => [i, i + 1]),
  });

describe("centroid", () => {
  it("is the middle of an odd path", () => {
    const run = collect(centroid.run(path(5), {}));
    expect(lastTable(run, "algo.table.size")).toEqual([5, 4, 3, 2, 1]);
    expect(lastTable(run, "algo.table.maxPart")).toEqual([4, 3, 2, 3, 4]);
    expect(run.result.sequence).toEqual([2]);
    expect(run.result.summary).toEqual({
      msg: "algo.centroid.summary",
      args: { a: "2", half: 2.5 },
    });
  });

  it("is the two middle nodes of an even path, with the edge between them", () => {
    const run = collect(centroid.run(path(4), {}));
    expect(run.result.sequence).toEqual([1, 2]);
    expect(eventsOf(run, "select").map(({ e }) => e)).toEqual([1]);
    expect(run.result.summary.msg).toBe("algo.centroid.summaryTwo");
  });

  it("computes sizes in post-order, children in edge order", () => {
    // 0 has children 2 and 1 in edge order; 3 is below 2.
    const graph = buildGraph({
      n: 4,
      edges: [
        [0, 2],
        [1, 0],
        [2, 3],
      ],
    });
    const run = collect(centroid.run(graph, {}));
    const sized = eventsOf(run, "step")
      .slice(0, 4)
      .map(({ args }) => args?.["v"]);
    expect(sized).toEqual(["3", "2", "1", "0"]);
  });

  it("is the only node of a single-node tree", () => {
    const run = collect(centroid.run(buildGraph({ n: 1 }), {}));
    expect(run.result.sequence).toEqual([0]);
  });
});
