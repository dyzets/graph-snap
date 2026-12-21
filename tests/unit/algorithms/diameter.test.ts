import { describe, expect, it } from "vitest";
import { diameter } from "../../../src/algorithms/diameter.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { buildGraph } from "../../support/build-graph.ts";
import { lastTable } from "../../support/tree-input.ts";

describe("tree diameter", () => {
  // A spider: legs 0–1–2, 0–3, and 0–4–5–6. Edges: 0:0–1, 1:1–2, 2:0–3, 3:0–4, 4:4–5, 5:5–6.
  const spider = buildGraph({
    n: 7,
    edges: [
      [0, 1],
      [1, 2],
      [0, 3],
      [0, 4],
      [4, 5],
      [5, 6],
    ],
  });

  it("sweeps from 0 to one end, then to the other", () => {
    const run = collect(diameter.run(spider, {}));
    expect(lastTable(run, "algo.table.distFirst")).toEqual([
      "0",
      "1",
      "2",
      "1",
      "1",
      "2",
      "3",
    ]);
    expect(lastTable(run, "algo.table.distSecond")).toEqual([
      "3",
      "4",
      "5",
      "4",
      "2",
      "1",
      "0",
    ]);
    expect(run.result.summary.args).toEqual({
      a: "6",
      b: "2",
      d: "5",
      edges: 5,
    });
    expect(run.result.path).toEqual([5, 4, 3, 0, 1]);
    expect(run.result.total).toBe(5);
    expect(run.result.warnings).toEqual(["algo.warning.unweighted"]);
  });

  it("reads weights, and breaks a tie by the smaller index", () => {
    const weighted = buildGraph({
      n: 4,
      weighted: true,
      edges: [
        [0, 1, 2],
        [0, 2, 7],
        [0, 3, 7],
      ],
    });
    const run = collect(diameter.run(weighted, {}));
    // 2 and 3 are both 7 from 0: a = 2. From 2, node 3 is farthest at 14.
    expect(run.result.summary.args).toEqual({
      a: "2",
      b: "3",
      d: "14",
      edges: 2,
    });
    expect(run.result.warnings).toBeUndefined();
  });

  it("is 0 on a single node", () => {
    const run = collect(diameter.run(buildGraph({ n: 1 }), {}));
    expect(run.result.path).toEqual([]);
    expect(run.result.total).toBe(0);
    expect(eventsOf(run, "select")).toEqual([]);
  });

  it("keeps zero weights", () => {
    const zero = buildGraph({
      n: 3,
      weighted: true,
      edges: [
        [0, 1, 0],
        [1, 2, 0],
      ],
    });
    expect(collect(diameter.run(zero, {})).result.total).toBe(0);
  });
});
