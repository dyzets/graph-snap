import { describe, expect, it } from "vitest";
import { prim } from "../../../src/algorithms/prim.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { buildGraph, type GraphSpec } from "../../support/build-graph.ts";

const run = (spec: GraphSpec, start = 0) =>
  collect(prim.run(buildGraph({ weighted: true, ...spec }), { start }));
type Run = ReturnType<typeof run>;

const listAt = (r: Run, name: string) =>
  eventsOf(r, "ds")
    .filter((event) => event.name === name)
    .map(({ items }) => items.join(" "));

// The sample graph of the page and the design, worked out by hand.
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

describe("prim", () => {
  it("solves the sample graph", () => {
    const r = run(SAMPLE);
    expect(r.result).toEqual({
      summary: { msg: "algo.prim.tree", args: { edges: 5, total: "33" } },
      treeEdges: [0, 1, 6, 8, 7],
      total: 33,
    });
    expect(eventsOf(r, "finish").map(({ v }) => v)).toEqual([0, 1, 2, 5, 4, 3]);
    expect(eventsOf(r, "reject")).toEqual(
      [3, 5, 2, 4].map((e) => ({ t: "reject", e, why: "algo.reject.cycle" })),
    );
  });

  it("shows the heap and the nodes in the tree", () => {
    const r = run(SAMPLE);
    expect(listAt(r, "algo.ds.edgeHeap").slice(0, 6)).toEqual([
      "",
      "(7, 1–2) (9, 1–3) (14, 1–6)",
      "(9, 1–3) (14, 1–6)",
      "(9, 1–3) (10, 2–3) (14, 1–6) (15, 2–4)",
      "(10, 2–3) (14, 1–6) (15, 2–4)",
      "(2, 3–6) (10, 2–3) (11, 3–4) (14, 1–6) (15, 2–4)",
    ]);
    expect(listAt(r, "algo.ds.edgeHeap").at(-1)).toBe("");
    expect(listAt(r, "algo.ds.inTree")).toEqual([
      "1",
      "2 1",
      "3 2 1",
      "6 3 2 1",
      "5 6 3 2 1",
      "4 5 6 3 2 1",
    ]);
  });

  it("starts at the chosen node", () => {
    const { result, events } = run(SAMPLE, 3);
    expect(events[0]).toEqual({
      t: "step",
      msg: "algo.prim.step.start",
      args: { s: "4" },
    });
    expect(result.treeEdges).toEqual([7, 8, 6, 1, 0]);
  });

  it("breaks ties by the smaller node, then by the smaller edge", () => {
    const { result } = run({
      n: 3,
      edges: [
        [0, 2, 4],
        [0, 1, 4],
        [1, 0, 4],
        [1, 2, 4],
      ],
    });
    expect(result.treeEdges).toEqual([1, 0]);
  });

  it("restarts from the smallest node that is left (D12)", () => {
    const r = run(
      {
        n: 5,
        edges: [
          [3, 1, 2],
          [4, 2, 1],
        ],
      },
      2,
    );
    expect(eventsOf(r, "finish").map(({ v }) => v)).toEqual([2, 4, 0, 1, 3]);
    const restarts = eventsOf(r, "step").filter(
      ({ msg }) => msg === "algo.prim.step.restart",
    );
    expect(restarts.map(({ args }) => args)).toEqual([{ s: "0" }, { s: "1" }]);
    expect(r.result).toEqual({
      summary: {
        msg: "algo.prim.forest",
        args: { trees: 3, edges: 2, total: "3" },
      },
      treeEdges: [1, 0],
      total: 3,
      warnings: ["algo.warning.disconnected"],
    });
  });

  it("rejects self-loops with their own reason", () => {
    const r = run({
      n: 2,
      edges: [
        [0, 1, 3],
        [1, 1, -5],
      ],
    });
    expect(r.result.treeEdges).toEqual([0]);
    expect(r.result.total).toBe(3);
    expect(eventsOf(r, "reject")).toEqual([
      { t: "reject", e: 1, why: "algo.reject.selfLoop" },
    ]);
  });

  it("finds a tree without edges for one node", () => {
    const { result } = run({ n: 1 });
    expect(result.treeEdges).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.warnings).toBeUndefined();
  });

  it("counts every edge as 1 in an unweighted graph, and says so (D20)", () => {
    const { result } = run({ ...SAMPLE, weighted: false });
    expect(result.total).toBe(5);
    expect(result.warnings).toEqual(["algo.warning.unweighted"]);
  });

  it("lists at most 50 edges of the heap, and shows that there are more", () => {
    const r = run({
      n: 2,
      edges: Array.from({ length: 52 }, () => [0, 1, 1] as const),
    });
    expect(
      eventsOf(r, "ds")
        .filter(({ name }) => name === "algo.ds.edgeHeap")
        .slice(1, 4)
        .map(({ items }) => [items.length, items.at(-1)]),
    ).toEqual([
      [51, "…"],
      [51, "…"],
      [50, "(1, 0–1)"],
    ]);
  });
});
