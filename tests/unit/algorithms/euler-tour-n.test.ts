import { describe, expect, it } from "vitest";
import { eulerTourN } from "../../../src/algorithms/euler-tour-n.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { lastTable } from "../../support/tree-input.ts";
import { buildGraph } from "../../support/build-graph.ts";

describe("euler tour (n)", () => {
  // Root 0 with children 1 and 2 in edge order; 3 hangs below 1. Edges: 0:0–1, 1:2–0, 2:1–3.
  const graph = buildGraph({
    n: 4,
    edges: [
      [0, 1],
      [2, 0],
      [1, 3],
    ],
  });

  it("gives the preorder with tin and tout", () => {
    const run = collect(eulerTourN.run(graph, { root: 0 }));
    expect(run.result.sequence).toEqual([0, 1, 3, 2]);
    expect(lastTable(run, "algo.table.tin")).toEqual([0, 1, 3, 2]);
    expect(lastTable(run, "algo.table.tout")).toEqual([3, 2, 3, 2]);
    expect(
      new Map(eventsOf(run, "setLabel").map(({ v, text }) => [v, text])),
    ).toEqual(
      new Map([
        [0, "0/3"],
        [1, "1/2"],
        [2, "3/3"],
        [3, "2/2"],
      ]),
    );
    // One step per node entered and left, and the summary.
    expect(eventsOf(run, "step")).toHaveLength(2 * 4 + 1);
    expect(eventsOf(run, "finish").map(({ v }) => v)).toEqual([3, 1, 2, 0]);
  });

  it("is one place on a single node", () => {
    const run = collect(eulerTourN.run(buildGraph({ n: 1 }), { root: 0 }));
    expect(run.result.sequence).toEqual([0]);
    expect(eventsOf(run, "setLabel").at(-1)?.text).toBe("0/0");
  });
});
