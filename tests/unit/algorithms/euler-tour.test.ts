import { describe, expect, it } from "vitest";
import { eulerTour } from "../../../src/algorithms/euler-tour.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { buildGraph } from "../../support/build-graph.ts";

describe("euler tour (2n − 1)", () => {
  // Root 0 with children 1 and 2 in edge order; 3 hangs below 1. Edges: 0:0–1, 1:2–0, 2:1–3.
  const graph = buildGraph({
    n: 4,
    edges: [
      [0, 1],
      [2, 0],
      [1, 3],
    ],
  });

  it("writes a node on entry and after each child", () => {
    const run = collect(eulerTour.run(graph, { root: 0 }));
    expect(run.result.sequence).toEqual([0, 1, 3, 1, 0, 2, 0]);
    expect(run.result.treeEdges).toEqual([0, 1, 2]);
    expect(eventsOf(run, "select").map(({ e }) => e)).toEqual([0, 2, 1]);
    expect(
      new Map(eventsOf(run, "setLabel").map(({ v, text }) => [v, text])),
    ).toEqual(
      new Map([
        [0, "1/7"],
        [1, "2/4"],
        [2, "6/6"],
        [3, "3/3"],
      ]),
    );
    // One step to start, one per edge down and up, and the summary.
    expect(eventsOf(run, "step")).toHaveLength(1 + 2 * 3 + 1);
    expect(run.result.summary).toEqual({
      msg: "algo.eulerTour.summary",
      args: { root: "0", length: 7 },
    });
  });

  it("starts from any root, by labels in the messages", () => {
    const run = collect(eulerTour.run(graph, { root: 3 }));
    expect(run.result.sequence).toEqual([3, 1, 0, 2, 0, 1, 3]);
    expect(eventsOf(run, "step")[1]?.args).toEqual({ u: "3", v: "1", at: 2 });
  });

  it("is one entry on a single node", () => {
    const run = collect(eulerTour.run(buildGraph({ n: 1 }), { root: 0 }));
    expect(run.result.sequence).toEqual([0]);
    expect(eventsOf(run, "setLabel").at(-1)?.text).toBe("1/1");
  });

  it("shows only the end of a long tour (D72)", () => {
    const path = buildGraph({
      n: 40,
      edges: Array.from({ length: 39 }, (_, i) => [i, i + 1] as const),
    });
    const run = collect(eulerTour.run(path, { root: 0 }));
    const shown = eventsOf(run, "ds").at(-1)?.items ?? [];
    expect(shown).toHaveLength(51);
    expect(shown[0]).toBe("…");
    expect(shown.at(-1)).toBe("0");
  });
});
