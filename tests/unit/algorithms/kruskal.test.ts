import { describe, expect, it } from "vitest";
import { kruskal } from "../../../src/algorithms/kruskal.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { buildGraph, type GraphSpec } from "../../support/build-graph.ts";

const run = (spec: GraphSpec) =>
  collect(kruskal.run(buildGraph({ weighted: true, ...spec }), {}));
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

describe("kruskal", () => {
  it("solves the sample graph", () => {
    const r = run(SAMPLE);
    expect(r.result).toEqual({
      summary: { msg: "algo.kruskal.tree", args: { edges: 5, total: "33" } },
      treeEdges: [6, 7, 0, 1, 8],
      total: 33,
    });
    expect(eventsOf(r, "reject")).toEqual(
      [3, 5, 2, 4].map((e) => ({ t: "reject", e, why: "algo.reject.cycle" })),
    );
  });

  it("lists the next edges and the sets, the newest set first", () => {
    const r = run(SAMPLE);
    expect(listAt(r, "algo.ds.nextEdges").slice(0, 2)).toEqual([
      "(2, 3–6) (6, 4–5) (7, 1–2) (9, 1–3) (9, 5–6) (10, 2–3) (11, 3–4) (14, 1–6) (15, 2–4)",
      "(6, 4–5) (7, 1–2) (9, 1–3) (9, 5–6) (10, 2–3) (11, 3–4) (14, 1–6) (15, 2–4)",
    ]);
    expect(listAt(r, "algo.ds.nextEdges").at(-1)).toBe("");
    expect(listAt(r, "algo.ds.sets")).toEqual([
      "{1} {2} {3} {4} {5} {6}",
      "{3, 6} {1} {2} {4} {5}",
      "{4, 5} {3, 6} {1} {2}",
      "{1, 2} {4, 5} {3, 6}",
      "{1, 2, 3, 6} {4, 5}",
      "{1, 2, 3, 4, 5, 6}",
    ]);
  });

  it("keeps the order of the input for equal weights", () => {
    const { result } = run({
      n: 3,
      edges: [
        [2, 1, 4],
        [0, 1, 4],
        [0, 1, 4],
        [0, 2, 4],
      ],
    });
    expect(result.treeEdges).toEqual([0, 1]);
  });

  it("rejects self-loops with their own reason, also the lightest edge", () => {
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

  it("chooses negative edges, but not one that closes a cycle", () => {
    const { result } = run({
      n: 3,
      edges: [
        [0, 1, -1],
        [1, 2, -2],
        [0, 2, -3],
      ],
    });
    expect(result.treeEdges).toEqual([2, 1]);
    expect(result.total).toBe(-5);
  });

  it("gives a forest when the graph is disconnected, and says so (D12)", () => {
    const { result } = run({
      n: 5,
      edges: [
        [0, 1, 1],
        [2, 3, 2],
      ],
    });
    expect(result.summary).toEqual({
      msg: "algo.kruskal.forest",
      args: { trees: 3, edges: 2, total: "3" },
    });
    expect(result.warnings).toEqual(["algo.warning.disconnected"]);
  });

  it("finds a tree without edges for one node", () => {
    const { result } = run({ n: 1 });
    expect(result.treeEdges).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.warnings).toBeUndefined();
  });

  it("counts every edge as 1 in an unweighted graph, and says so (D20)", () => {
    const { result } = run({ ...SAMPLE, weighted: false });
    expect(result.treeEdges).toEqual([0, 1, 2, 4, 7]);
    expect(result.total).toBe(5);
    expect(result.warnings).toEqual(["algo.warning.unweighted"]);
  });

  it("shows sums without the noise of binary fractions", () => {
    const { result } = run({
      n: 3,
      edges: [
        [0, 1, 0.1],
        [1, 2, 0.2],
      ],
    });
    expect(result.summary.args).toMatchObject({ total: "0.3" });
  });

  it("lists at most 50 of the next edges, and shows that there are more", () => {
    const r = run({
      n: 2,
      edges: Array.from({ length: 52 }, () => [0, 1, 1] as const),
    });
    const lengths = eventsOf(r, "ds")
      .filter(({ name }) => name === "algo.ds.nextEdges")
      .map(({ items }) => [items.length, items.at(-1)]);
    expect(lengths.slice(0, 4)).toEqual([
      [51, "…"],
      [51, "…"],
      [50, "(1, 0–1)"],
      [49, "(1, 0–1)"],
    ]);
  });
});
