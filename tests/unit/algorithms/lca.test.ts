import { describe, expect, it } from "vitest";
import { lca, levelsFor } from "../../../src/algorithms/lca.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { buildGraph, type EdgeSpec } from "../../support/build-graph.ts";
import { lastTable } from "../../support/tree-input.ts";

// 0 is the root; 1 and 2 are its children; 3, 4 below 1; 5 below 3; 6 below 2.
// Edges: 0:0–1, 1:0–2, 2:1–3, 3:1–4, 4:3–5, 5:2–6.
const graph = buildGraph({
  n: 7,
  edges: [
    [0, 1],
    [0, 2],
    [1, 3],
    [1, 4],
    [3, 5],
    [2, 6],
  ],
});
const answer = (root: number, u: number, v: number) =>
  collect(lca.run(graph, { root, u, v })).result.summary.args?.["x"];

describe("lca", () => {
  it("has enough levels for any depth", () => {
    expect([1, 2, 3, 4, 5, 2000].map(levelsFor)).toEqual([1, 1, 2, 2, 3, 11]);
  });

  it("fills the jump tables level by level", () => {
    const run = collect(lca.run(graph, { root: 0, u: 5, v: 4 }));
    expect(lastTable(run, "algo.table.depth")).toEqual([0, 1, 1, 2, 2, 3, 2]);
    expect(lastTable(run, "algo.table.up.0")).toEqual([
      "0",
      "0",
      "0",
      "1",
      "1",
      "3",
      "2",
    ]);
    expect(lastTable(run, "algo.table.up.1")).toEqual([
      "0",
      "0",
      "0",
      "0",
      "0",
      "1",
      "0",
    ]);
    expect(lastTable(run, "algo.table.up.2")).toEqual([
      "0",
      "0",
      "0",
      "0",
      "0",
      "0",
      "0",
    ]);
    expect(lastTable(run, "algo.table.up.3")).toEqual([]);
  });

  it("lifts the deeper node, then keeps where the jumps meet", () => {
    // 5 climbs to 3, beside 4; both have parent 1, so no level lets them jump.
    const run = collect(lca.run(graph, { root: 0, u: 5, v: 4 }));
    expect(run.result.summary.args).toEqual({
      u: "5",
      v: "4",
      x: "1",
      edges: 3,
    });
    expect(run.result.path).toEqual([4, 2, 3]);
    const messages = eventsOf(run, "step").map(({ msg }) => msg);
    expect(messages.slice(-7)).toEqual([
      "algo.lca.step.query",
      "algo.lca.step.lift",
      "algo.lca.step.keep",
      "algo.lca.step.keep",
      "algo.lca.step.keep",
      "algo.lca.step.found",
      "algo.lca.summary",
    ]);
  });

  it("jumps both when their ancestors still differ", () => {
    // 5 climbs to 3; up⁰ of 3 and 6 are 1 and 2, so both jump, and 0 is the answer.
    const run = collect(lca.run(graph, { root: 0, u: 5, v: 6 }));
    const messages = eventsOf(run, "step").map(({ msg }) => msg);
    expect(messages.slice(-5)).toEqual([
      "algo.lca.step.keep",
      "algo.lca.step.keep",
      "algo.lca.step.both",
      "algo.lca.step.found",
      "algo.lca.summary",
    ]);
    expect(run.result.summary.args?.["x"]).toBe("0");
    expect(run.result.path).toEqual([4, 2, 0, 1, 5]);
  });

  it("swaps when v is deeper, and stops when one is the other's ancestor", () => {
    const run = collect(lca.run(graph, { root: 0, u: 1, v: 5 }));
    const messages = eventsOf(run, "step").map(({ msg }) => msg);
    expect(messages).toContain("algo.lca.step.swap");
    expect(messages).toContain("algo.lca.step.same");
    expect(run.result.path).toEqual([2, 4]);
  });

  it("answers by the chosen root", () => {
    expect(answer(0, 5, 6)).toBe("0");
    expect(answer(5, 4, 6)).toBe("1");
    expect(answer(6, 5, 4)).toBe("1");
    expect(answer(0, 3, 3)).toBe("3");
  });

  it("climbs a long path in a few jumps", () => {
    const path = buildGraph({
      n: 2000,
      edges: Array.from({ length: 1999 }, (_, i): EdgeSpec => [i, i + 1]),
    });
    const run = collect(lca.run(path, { root: 0, u: 1999, v: 3 }));
    expect(run.result.summary.args?.["x"]).toBe("3");
    const lifts = eventsOf(run, "step").filter(
      ({ msg }) => msg === "algo.lca.step.lift",
    );
    // 1996 = 0b11111001100: seven set bits.
    expect(lifts).toHaveLength(7);
  });
});
