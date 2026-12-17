import { describe, expect, it } from "vitest";
import { topo } from "../../../src/algorithms/topo.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { buildGraph, type EdgeSpec } from "../../support/build-graph.ts";

const run = (n: number, edges: readonly EdgeSpec[] = []) =>
  collect(topo.run(buildGraph({ n, edges, directed: true }), {}));
type Run = ReturnType<typeof run>;

const listAt = (r: Run, name: string) =>
  eventsOf(r, "ds")
    .filter((event) => event.name === name)
    .map(({ items }) => items.join(" "));
const stepsOf = (r: Run) => eventsOf(r, "step").map(({ msg }) => msg);

describe("topo", () => {
  it("orders a small graph, and shows queue, order and in-degrees", () => {
    const r = run(5, [
      [3, 1],
      [0, 1],
      [1, 4],
      [0, 4],
      [3, 2],
    ]);
    expect(r.result).toEqual({
      summary: { msg: "algo.topo.order", args: { n: 5 } },
      order: [0, 3, 1, 2, 4],
    });
    expect(listAt(r, "algo.ds.queue")).toEqual([
      "0 3",
      "3",
      "",
      "1",
      "1 2",
      "2",
      "2 4",
      "4",
      "",
    ]);
    expect(listAt(r, "algo.ds.order").at(-1)).toBe("0 3 1 2 4");
    expect(eventsOf(r, "table").map(({ values }) => values.join(" "))).toEqual([
      "0 2 1 0 2",
      "0 1 1 0 2",
      "0 1 1 0 1",
      "0 0 1 0 1",
      "0 0 0 0 1",
      "0 0 0 0 0",
    ]);
  });

  it("labels each node with its place in the order, from the queue on", () => {
    const r = run(3, [
      [2, 0],
      [0, 1],
    ]);
    expect(eventsOf(r, "setLabel").map(({ v, text }) => [v, text])).toEqual([
      [2, "1"],
      [0, "2"],
      [1, "3"],
    ]);
  });

  it("counts parallel edges one by one", () => {
    const r = run(2, [
      [0, 1],
      [0, 1],
    ]);
    expect(r.result.order).toEqual([0, 1]);
    expect(stepsOf(r)).toEqual([
      "algo.topo.step.count",
      "algo.topo.step.start",
      "algo.topo.step.take",
      "algo.topo.step.decrease",
      "algo.topo.step.free",
      "algo.topo.step.take",
      "algo.topo.order",
    ]);
  });

  it("shows only the cycle, not what leads to it or follows it", () => {
    // 0 → 1 → 2 → 3 → 1 is the cycle 1, 2, 3; 4 hangs behind it.
    const r = run(5, [
      [3, 4],
      [0, 1],
      [3, 1],
      [1, 2],
      [2, 3],
    ]);
    expect(r.result).toEqual({
      summary: { msg: "algo.topo.cycle", args: { cycle: "1 → 2 → 3 → 1" } },
      cycle: [3, 4, 2],
    });
    expect(eventsOf(r, "finish").map(({ v }) => v)).toEqual([0]);
    expect(eventsOf(r, "select").map(({ e }) => e)).toEqual([3, 4, 2]);
    expect(stepsOf(r).slice(-2)).toEqual([
      "algo.topo.step.left",
      "algo.topo.cycle",
    ]);
  });

  it("finds a cycle behind the smallest node that is left", () => {
    // Node 0 is only reached from the cycle of 2 and 1.
    const { result } = run(3, [
      [2, 0],
      [2, 1],
      [1, 2],
    ]);
    expect(result.cycle).toEqual([2, 1]);
  });

  it("takes a self-loop as a cycle", () => {
    const { result } = run(2, [
      [0, 1],
      [1, 1],
    ]);
    expect(result.summary.args).toEqual({ cycle: "1 → 1" });
    expect(result.cycle).toEqual([1]);
  });

  it("orders nodes without edges by their number", () => {
    expect(run(3).result.order).toEqual([0, 1, 2]);
  });
});
