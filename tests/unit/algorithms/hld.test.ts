import { describe, expect, it } from "vitest";
import { hld } from "../../../src/algorithms/hld.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { buildGraph } from "../../support/build-graph.ts";
import { lastTable } from "../../support/tree-input.ts";

// 0 has children 1 (one node) and 2 (subtree 2, 3, 4); 3 and 4 hang below 2; 5 below 3.
// Edges: 0:0–1, 1:0–2, 2:2–3, 3:2–4, 4:3–5.
const graph = buildGraph({
  n: 6,
  edges: [
    [0, 1],
    [0, 2],
    [2, 3],
    [2, 4],
    [3, 5],
  ],
});

describe("heavy-light decomposition", () => {
  it("follows heavy children first, and numbers chains as they start", () => {
    const run = collect(hld.run(graph, { root: 0 }));
    expect(lastTable(run, "algo.table.size")).toEqual([6, 1, 4, 2, 1, 1]);
    expect(lastTable(run, "algo.table.heavy")).toEqual([
      "2",
      null,
      "3",
      "5",
      null,
      null,
    ]);
    // Chain 0 is 0–2–3–5; then 4, then 1.
    expect(run.result.sequence).toEqual([0, 2, 3, 5, 4, 1]);
    expect(lastTable(run, "algo.table.head")).toEqual([
      "0",
      "1",
      "0",
      "0",
      "4",
      "0",
    ]);
    expect(run.result.groups).toEqual([0, 2, 0, 0, 1, 0]);
    expect(run.result.treeEdges).toEqual([1, 2, 4]);
    expect(eventsOf(run, "reject").map(({ e }) => e)).toEqual([3, 0]);
    expect(run.result.summary).toEqual({
      msg: "algo.hld.summary",
      args: { chains: 3 },
    });
  });

  it("gives a tie to the earlier child", () => {
    const star = buildGraph({
      n: 3,
      edges: [
        [0, 2],
        [0, 1],
      ],
    });
    const run = collect(hld.run(star, { root: 0 }));
    expect(run.result.treeEdges).toEqual([0]);
  });

  it("splits a query into segments of chains", () => {
    const run = collect(hld.run(graph, { root: 0, u: 5, v: 1 }));
    // 1's chain is only 1: jump to 0. Then 5 and 0 share chain 0.
    expect(run.result.summary).toEqual({
      msg: "algo.hld.summaryQuery",
      args: { chains: 3, u: "5", v: "1", segments: 2, lca: "0" },
    });
    expect(run.result.warnings).toBeUndefined();
  });

  it("warns when only one end of a query is given", () => {
    const run = collect(hld.run(graph, { root: 0, u: 5 }));
    expect(run.result.warnings).toEqual(["algo.warning.hldQueryNeedsBoth"]);
    expect(run.result.summary.msg).toBe("algo.hld.summary");
  });

  it("is one chain on a single node", () => {
    const run = collect(hld.run(buildGraph({ n: 1 }), { root: 0, u: 0, v: 0 }));
    expect(run.result.groups).toEqual([0]);
    expect(run.result.summary.args?.["segments"]).toBe(1);
  });
});

describe("heavy-light positions", () => {
  it("count from 1 (D71)", () => {
    const run = collect(hld.run(graph, { root: 0 }));
    expect(lastTable(run, "algo.table.pos")).toEqual([1, 6, 2, 3, 5, 4]);
  });
});
