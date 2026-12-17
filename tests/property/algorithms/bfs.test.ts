import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { bfs } from "../../../src/algorithms/bfs.ts";
import { floydWarshall } from "../../oracles/floyd-warshall.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { graphArb } from "../../support/arbitraries.ts";

const inputArb = graphArb()
  .filter((graph) => graph.nodes.size > 0)
  .chain((graph) =>
    fc.record({
      graph: fc.constant(graph),
      source: fc.nat({ max: graph.nodes.size - 1 }),
    }),
  );

describe("bfs on random graphs", () => {
  it("finds the same distances as Floyd–Warshall with weight 1", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, source }) => {
        const { result } = collect(bfs.run(graph, { source }));
        const distance = floydWarshall(graph, () => 1);
        expect(result.dist).toEqual(
          Array.from(graph.nodes.keys(), (v) => {
            const d = distance(source, v);
            return d === Infinity ? null : d;
          }),
        );
      }),
    );
  });

  it("gives a tree in which every reached node is one edge further than its parent", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, source }) => {
        const run = collect(bfs.run(graph, { source }));
        const { dist = [], treeEdges = [] } = run.result;
        const entered: number[] = [];
        for (const { e, from, to } of eventsOf(run, "examine")) {
          if (!treeEdges.includes(e) || entered.includes(to)) continue;
          if (to === source) continue;
          expect(dist[to]).toBe((dist[from] ?? NaN) + 1);
          entered.push(to);
        }
        // One edge into each reached node but the source: no cycle is possible.
        expect(entered.length).toBe(treeEdges.length);
        expect([source, ...entered].sort((a, b) => a - b)).toEqual(
          [...graph.nodes.keys()].filter((v) => dist[v] !== null),
        );
      }),
    );
  });

  it("replaying the events ends in the result", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, source }) => {
        const run = collect(bfs.run(graph, { source }));
        const { dist = [], treeEdges } = run.result;
        const reached = [...graph.nodes.keys()].filter((v) => dist[v] !== null);

        expect(eventsOf(run, "table").at(-1)?.values).toEqual(
          dist.map((d) => d ?? "∞"),
        );
        expect(eventsOf(run, "ds").at(-1)?.items).toEqual([]);
        expect(eventsOf(run, "select").map(({ e }) => e)).toEqual(treeEdges);
        const labels = eventsOf(run, "setLabel").map(
          ({ v, text }): [number, string] => [v, text],
        );
        expect(labels.length).toBe(reached.length);
        expect(new Map(labels)).toEqual(
          new Map(reached.map((v) => [v, String(dist[v])])),
        );

        // Finished once each, nearest first.
        const finished = eventsOf(run, "finish").map(({ v }) => v);
        expect([...finished].sort((a, b) => a - b)).toEqual(reached);
        const order = finished.map((v) => dist[v] ?? NaN);
        expect(order).toEqual([...order].sort((a, b) => a - b));
      }),
    );
  });

  it("examines every edge it can reach, and rejects exactly those outside the tree", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, source }) => {
        const run = collect(bfs.run(graph, { source }));
        const { dist = [], treeEdges = [] } = run.result;
        const usable = [...graph.edges.values()].filter(
          ({ u, v }) => u !== v && dist[u] !== null,
        );
        // An undirected edge is looked at from both its ends.
        expect(eventsOf(run, "examine").length).toBe(
          usable.length * (graph.directed ? 1 : 2),
        );
        const rejected = new Set(eventsOf(run, "reject").map(({ e }) => e));
        expect([...rejected].sort((a, b) => a - b)).toEqual(
          usable.map(({ id }) => id).filter((id) => !treeEdges.includes(id)),
        );
      }),
    );
  });
});
