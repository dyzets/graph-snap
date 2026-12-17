import { describe, expect, it } from "vitest";
import { dijkstra } from "../../../src/algorithms/dijkstra.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { buildGraph, type GraphSpec } from "../../support/build-graph.ts";

const run = (spec: GraphSpec, target?: number) =>
  collect(
    dijkstra.run(buildGraph({ weighted: true, ...spec }), {
      source: 0,
      target,
    }),
  );

// The sample graph of the page and the design, with its known answer.
const SAMPLE: GraphSpec = {
  n: 6,
  indexBase: 1,
  edges: [
    [0, 1, 7],
    [0, 2, 9],
    [0, 5, 14],
    [1, 2, 10],
    [1, 3, 15],
    [2, 3, 11],
    [2, 5, 2],
    [3, 4, 6],
    [4, 5, 9],
  ],
};

describe("dijkstra", () => {
  it("solves the sample graph", () => {
    const { result } = run(SAMPLE);
    expect(result.dist).toEqual([0, 7, 9, 20, 20, 11]);
    expect([...(result.treeEdges ?? [])].sort((a, b) => a - b)).toEqual([
      0, 1, 5, 6, 8,
    ]);
    expect(result.warnings).toBeUndefined();
  });

  it("stops at the target and marks only the path", () => {
    const r = run(SAMPLE, 4);
    expect(r.result.path).toEqual([1, 6, 8]);
    expect(r.result.summary).toEqual({
      msg: "algo.dijkstra.path",
      args: { source: "1", target: "5", path: "1 → 3 → 6 → 5", d: "20" },
    });
    expect(eventsOf(r, "finish").at(-1)?.v).toBe(4);
    const stopped = run(SAMPLE, 1);
    expect(eventsOf(stopped, "finish").map(({ v }) => v)).toEqual([0, 1]);
  });

  it("skips outdated entries, and rejects the edge that made them", () => {
    const r = run(SAMPLE);
    const at = r.events.findIndex(
      (event) =>
        event.t === "step" && event.msg === "algo.dijkstra.step.outdated",
    );
    expect(r.events.slice(at, at + 4)).toEqual([
      {
        t: "step",
        msg: "algo.dijkstra.step.outdated",
        args: { u: "6", x: "14", d: "11" },
      },
      { t: "line", n: 3 },
      {
        t: "ds",
        name: "algo.ds.priorityQueue",
        items: ["(20, 4)", "(20, 5)", "(22, 4)"],
      },
      { t: "reject", e: 2, why: "algo.reject.longer" },
    ]);
  });

  it("takes the smaller node first when distances are equal", () => {
    const r = run({
      n: 4,
      edges: [
        [0, 3, 1],
        [0, 1, 1],
        [0, 2, 1],
      ],
    });
    expect(eventsOf(r, "finish").map(({ v }) => v)).toEqual([0, 1, 2, 3]);
  });

  it("uses the cheaper of two parallel edges, and weights of 0", () => {
    const { result } = run({
      n: 3,
      edges: [
        [0, 1, 5],
        [0, 1, 3],
        [1, 2, 0],
        [2, 2, 0],
      ],
    });
    expect(result.dist).toEqual([0, 3, 3]);
    expect(result.treeEdges).toEqual([1, 2]);
  });

  it("does not take a rounding error for a shorter way", () => {
    // 0.1 + 0.2 is a little more than 0.3.
    const r = run({
      n: 3,
      edges: [
        [0, 1, 0.1],
        [1, 2, 0.2],
        [0, 2, 0.3],
      ],
    });
    expect(r.result.dist?.[2]).toBeCloseTo(0.3, 12);
    const viaMiddle = run({
      n: 4,
      edges: [
        [0, 1, 0.1],
        [1, 2, 0.2],
        [0, 3, 0.15],
        [3, 2, 0.15],
      ],
    });
    // Node 2 is found at 0.30000000000000004 and then at 0.3: the first way stays.
    expect(viaMiddle.result.treeEdges).toEqual([0, 2, 1]);
    expect(eventsOf(viaMiddle, "table").at(-1)?.values).toEqual([
      "0",
      "0.1",
      "0.3",
      "0.15",
    ]);
  });

  it("counts every edge as 1 in an unweighted graph, and says so (D20)", () => {
    const { result } = run({ ...SAMPLE, weighted: false });
    expect(result.dist).toEqual([0, 1, 1, 2, 2, 1]);
    expect(result.warnings).toEqual(["algo.warning.unweighted"]);
  });

  it("says when the target cannot be reached, and when it is the source", () => {
    const away = run({ n: 2, edges: [] }, 1);
    expect(away.result.path).toBeUndefined();
    expect(away.result.summary.msg).toBe("algo.dijkstra.noPath");
    const here = run({ n: 2, edges: [[0, 1, 1]] }, 0);
    expect(here.result.path).toEqual([]);
    expect(here.result.summary.args).toMatchObject({ path: "0", d: "0" });
  });
});
