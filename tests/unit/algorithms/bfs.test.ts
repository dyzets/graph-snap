import { describe, expect, it } from "vitest";
import { bfs } from "../../../src/algorithms/bfs.ts";
import { buildGraph, type GraphSpec } from "../../support/build-graph.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";

const run = (spec: GraphSpec, source = 0) =>
  collect(bfs.run(buildGraph(spec), { source }));

describe("bfs", () => {
  it("counts edges and ignores weights", () => {
    const { result } = run({
      n: 4,
      weighted: true,
      edges: [
        [0, 1, 1],
        [1, 2, 1],
        [0, 2, 100],
        [2, 3, -5],
      ],
    });
    expect(result.dist).toEqual([0, 1, 1, 2]);
    expect(result.treeEdges).toEqual([0, 2, 3]);
  });

  it("follows directed edges one way only", () => {
    const edges = [
      [0, 1],
      [2, 0],
    ] as const;
    expect(run({ n: 3, directed: true, edges }).result.dist).toEqual([
      0,
      1,
      null,
    ]);
    expect(run({ n: 3, edges }).result.dist).toEqual([0, 1, 1]);
  });

  it("takes neighbors in the order of the input, not by number", () => {
    const { result } = run({
      n: 5,
      edges: [
        [0, 3],
        [0, 1],
        [1, 4],
        [3, 4],
      ],
    });
    // Node 4 is reached from 3, which entered the queue first.
    expect(result.treeEdges).toEqual([0, 1, 3]);
  });

  it("leaves nodes in other components at ∞", () => {
    const r = run(
      {
        n: 4,
        edges: [
          [0, 1],
          [2, 3],
        ],
      },
      3,
    );
    expect(r.result.dist).toEqual([null, null, 1, 0]);
    expect(eventsOf(r, "table").at(-1)?.values).toEqual(["∞", "∞", 1, 0]);
    expect(r.result.summary.args).toEqual({ source: "3", reached: 2, n: 4 });
  });

  it("skips self-loops, and rejects the second of two parallel edges", () => {
    const r = run({
      n: 2,
      edges: [
        [0, 0],
        [0, 1],
        [1, 0],
      ],
    });
    expect(r.result.treeEdges).toEqual([1]);
    expect(eventsOf(r, "examine").map(({ e }) => e)).toEqual([1, 2, 1, 2]);
    expect(eventsOf(r, "reject").map(({ e }) => e)).toEqual([2, 2]);
  });

  it("runs on a single node", () => {
    expect(run({ n: 1 }).result).toMatchObject({ dist: [0], treeEdges: [] });
  });

  it("emits these events for one edge, with the labels on the canvas", () => {
    const { events } = run({ n: 2, indexBase: 1, edges: [[0, 1]] });
    const d = "algo.table.d";
    const queue = "algo.ds.queue";
    expect(events).toEqual([
      { t: "step", msg: "algo.bfs.step.start", args: { source: "1" } },
      { t: "line", n: 0 },
      { t: "setLabel", v: 0, text: "0" },
      { t: "table", name: d, values: [0, "∞"] },
      { t: "ds", name: queue, items: ["1"] },

      { t: "step", msg: "algo.bfs.step.take", args: { u: "1", d: 0 } },
      { t: "line", n: 2 },
      { t: "visit", v: 0 },
      { t: "ds", name: queue, items: [] },

      {
        t: "step",
        msg: "algo.bfs.step.reach",
        args: { u: "1", v: "2", d: 1 },
      },
      { t: "line", n: 5 },
      { t: "visit", v: 0 },
      { t: "examine", e: 0, from: 0, to: 1 },
      { t: "select", e: 0 },
      { t: "setLabel", v: 1, text: "1" },
      { t: "table", name: d, values: [0, 1] },
      { t: "ds", name: queue, items: ["2"] },

      { t: "step", msg: "algo.bfs.step.finish", args: { u: "1" } },
      { t: "line", n: 3 },
      { t: "finish", v: 0 },

      { t: "step", msg: "algo.bfs.step.take", args: { u: "2", d: 1 } },
      { t: "line", n: 2 },
      { t: "visit", v: 1 },
      { t: "ds", name: queue, items: [] },

      // Back along the edge that reached node 2: it stays in the tree.
      { t: "step", msg: "algo.bfs.step.seen", args: { u: "2", v: "1" } },
      { t: "line", n: 4 },
      { t: "visit", v: 1 },
      { t: "examine", e: 0, from: 1, to: 0 },

      { t: "step", msg: "algo.bfs.step.finish", args: { u: "2" } },
      { t: "line", n: 3 },
      { t: "finish", v: 1 },

      {
        t: "step",
        msg: "algo.bfs.summary",
        args: { source: "1", reached: 2, n: 2 },
      },
      { t: "line", n: 1 },
    ]);
  });
});
