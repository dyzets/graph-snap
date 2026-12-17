import { describe, expect, it } from "vitest";
import { scc } from "../../../src/algorithms/scc.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { buildGraph, type EdgeSpec } from "../../support/build-graph.ts";

const run = (n: number, edges: readonly EdgeSpec[] = []) =>
  collect(scc.run(buildGraph({ n, edges, directed: true }), {}));
type Run = ReturnType<typeof run>;

const lastOf = (r: Run, name: string) =>
  eventsOf(r, "ds").findLast((event) => event.name === name)?.items;
const stepsOf = (r: Run) =>
  eventsOf(r, "step").map(({ msg }) => msg.replace("algo.scc.", ""));

/** 0 → 1 → 2 → 0 is a component, 3 ↔ 4 another one, and 5 is alone. */
const THREE: readonly EdgeSpec[] = [
  [0, 1],
  [1, 2],
  [2, 0],
  [1, 3],
  [3, 4],
  [4, 3],
  [2, 4],
  [5, 0],
];

describe("scc", () => {
  it("finds the components, numbered as they are completed", () => {
    const r = run(6, THREE);
    expect(r.result).toEqual({
      summary: { msg: "algo.scc.summary", args: { count: 3 } },
      groups: [1, 1, 1, 0, 0, 2],
    });
    expect(lastOf(r, "algo.ds.components")).toEqual([
      "C1 {3, 4}",
      "C2 {0, 1, 2}",
      "C3 {5}",
    ]);
    expect(lastOf(r, "algo.ds.stack")).toEqual([]);
  });

  it("gives the condensation, with each pair of components once", () => {
    expect(lastOf(run(6, THREE), "algo.ds.condensation")).toEqual([
      "C2 → C1",
      "C3 → C2",
    ]);
  });

  it("goes down, lowers low, and pops a component, step by step", () => {
    const r = run(3, [
      [0, 1],
      [1, 0],
      [1, 2],
    ]);
    expect(stepsOf(r)).toEqual([
      "step.enter",
      "step.down",
      "step.enter",
      "step.low",
      "step.down",
      "step.enter",
      "step.pop",
      "step.out",
      "step.back",
      "step.pop",
      "summary",
    ]);
    expect(eventsOf(r, "setLabel").map(({ v, text }) => [v, text])).toEqual([
      [0, "1/1"],
      [1, "2/2"],
      [1, "2/1"],
      [2, "3/3"],
    ]);
    // Selected on the way down, and rejected once node 2 is a component of its own.
    expect(eventsOf(r, "select").map(({ e }) => e)).toEqual([0, 1, 2]);
    expect(eventsOf(r, "reject")).toEqual([
      { t: "reject", e: 2, why: "algo.reject.component" },
    ]);
  });

  it("does not let an edge to a complete component lower low", () => {
    // 2 is complete when 0 → 1 → 2 comes back to it from 1.
    const r = run(3, [
      [0, 2],
      [0, 1],
      [1, 2],
    ]);
    expect(r.result.groups).toEqual([2, 1, 0]);
    expect(stepsOf(r)).toContain("step.done");
  });

  it("keeps a node with a self-loop in a component of its own", () => {
    const r = run(2, [
      [0, 0],
      [0, 1],
    ]);
    expect(r.result.groups).toEqual([1, 0]);
    expect(eventsOf(r, "select").map(({ e }) => e)).toEqual([0, 1]);
    expect(eventsOf(r, "reject").map(({ e }) => e)).toEqual([1]);
  });

  it("does not overflow the call stack on a long cycle", () => {
    const n = 2_000;
    const r = run(
      n,
      Array.from({ length: n }, (_, v) => [v, (v + 1) % n] as const),
    );
    expect(r.result.summary.args).toEqual({ count: 1 });
  });
});
