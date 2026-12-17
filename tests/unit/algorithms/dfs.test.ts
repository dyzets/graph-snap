import { describe, expect, it } from "vitest";
import { dfs } from "../../../src/algorithms/dfs.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { buildGraph, type GraphSpec } from "../../support/build-graph.ts";

function run(spec: GraphSpec, source = 0) {
  const r = collect(dfs.run(buildGraph(spec), { source }));
  const kinds = eventsOf(r, "edgeKind").map(({ e, kind }) => [e, kind]);
  const labels = new Map(
    eventsOf(r, "setLabel").map(({ v, text }) => [v, text]),
  );
  return { ...r, kinds, labels };
}

describe("dfs", () => {
  it("finds all four kinds in a directed graph", () => {
    const { kinds, labels, result } = run({
      n: 4,
      directed: true,
      edges: [
        [0, 1],
        [1, 2],
        [2, 0],
        [0, 2],
        [0, 3],
        [3, 2],
      ],
    });
    expect(kinds).toEqual([
      [0, "tree"],
      [1, "tree"],
      [2, "back"],
      [3, "forward"],
      [4, "tree"],
      [5, "cross"],
    ]);
    expect([...labels]).toEqual([
      [0, "1/8"],
      [1, "2/5"],
      [2, "3/4"],
      [3, "6/7"],
    ]);
    expect(result.treeEdges).toEqual([0, 1, 4]);
  });

  it("has only tree and back edges in an undirected graph", () => {
    const triangle = [
      [0, 1],
      [1, 2],
      [2, 0],
    ] as const;
    expect(run({ n: 3, edges: triangle }).kinds).toEqual([
      [0, "tree"],
      [1, "tree"],
      [2, "back"],
    ]);
  });

  it("a parallel edge back to the parent is a back edge, the same edge is not", () => {
    expect(run({ n: 2, edges: [[0, 1]] }).kinds).toEqual([[0, "tree"]]);
    const double = [
      [0, 1],
      [0, 1],
    ] as const;
    expect(run({ n: 2, edges: double }).kinds).toEqual([
      [0, "tree"],
      [1, "back"],
    ]);
    expect(run({ n: 2, directed: true, edges: double }).kinds).toEqual([
      [0, "tree"],
      [1, "forward"],
    ]);
  });

  it("follows the order of the input, skips self-loops, and stays in its component", () => {
    const { result, labels } = run({
      n: 5,
      edges: [
        [0, 0],
        [0, 2],
        [0, 1],
        [3, 4],
      ],
    });
    expect(result.treeEdges).toEqual([1, 2]);
    expect([...labels]).toEqual([
      [0, "1/6"],
      [2, "2/3"],
      [1, "4/5"],
    ]);
    expect(result.summary.args).toEqual({ source: "0", visited: 3, n: 5 });
  });

  it("does not overflow on a path through the largest graph allowed (D31)", () => {
    const edges = Array.from({ length: 1_999 }, (_, i) => [i, i + 1] as const);
    const { result } = run({ n: 2_000, edges });
    expect(result.treeEdges?.length).toBe(1_999);
  });

  it("emits these events for one directed edge", () => {
    const { events } = run({
      n: 2,
      indexBase: 1,
      directed: true,
      edges: [[0, 1]],
    });
    const table = (name: string, ...values: (number | null)[]) => ({
      t: "table",
      name: `algo.table.${name}`,
      values,
    });
    const stack = (...items: string[]) => ({
      t: "ds",
      name: "algo.ds.stack",
      items,
    });
    expect(events).toEqual([
      { t: "step", msg: "algo.dfs.step.enter", args: { u: "1", time: 1 } },
      { t: "line", n: 0 },
      { t: "visit", v: 0 },
      { t: "setLabel", v: 0, text: "1/" },
      table("in", 1, null),
      table("out", null, null),
      stack("1"),

      { t: "step", msg: "algo.dfs.step.tree", args: { u: "1", v: "2" } },
      { t: "line", n: 3 },
      { t: "visit", v: 0 },
      { t: "examine", e: 0, from: 0, to: 1 },
      { t: "select", e: 0 },
      { t: "edgeKind", e: 0, kind: "tree" },

      { t: "step", msg: "algo.dfs.step.enter", args: { u: "2", time: 2 } },
      { t: "line", n: 0 },
      { t: "visit", v: 1 },
      { t: "setLabel", v: 1, text: "2/" },
      table("in", 1, 2),
      table("out", null, null),
      stack("2", "1"),

      { t: "step", msg: "algo.dfs.step.leave", args: { u: "2", time: 3 } },
      { t: "line", n: 5 },
      { t: "finish", v: 1 },
      { t: "setLabel", v: 1, text: "2/3" },
      table("out", null, 3),
      stack("1"),

      { t: "step", msg: "algo.dfs.step.leave", args: { u: "1", time: 4 } },
      { t: "line", n: 5 },
      { t: "finish", v: 0 },
      { t: "setLabel", v: 0, text: "1/4" },
      table("out", 4, 3),
      stack(),

      {
        t: "step",
        msg: "algo.dfs.summary",
        args: { source: "1", visited: 2, n: 2 },
      },
    ]);
  });
});
