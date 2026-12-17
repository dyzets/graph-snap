import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { kruskal } from "../../../src/algorithms/kruskal.ts";
import {
  bruteForceTotal,
  componentCount,
  reverseDelete,
} from "../../oracles/spanning-forest.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import {
  expectClose,
  inputArb,
  sumOf,
  weightIn,
} from "../../support/spanning-forest.ts";

describe("kruskal on random graphs", () => {
  it("gives a spanning forest as light as the one of reverse-delete", async () => {
    await fc.assert(
      fc.property(inputArb(), (graph) => {
        const { result } = collect(kruskal.run(graph, {}));
        const chosen = new Map(
          (result.treeEdges ?? []).flatMap((e) => {
            const edge = graph.edges.get(e);
            return edge === undefined ? [] : [[e, edge] as const];
          }),
        );
        const parts = componentCount(graph);
        // As many edges as a forest has, and the same parts: no cycle is possible.
        expect(result.treeEdges?.length).toBe(graph.nodes.size - parts);
        expect(chosen.size).toBe(graph.nodes.size - parts);
        expect(componentCount({ ...graph, edges: chosen })).toBe(parts);

        expectClose(result.total, sumOf(graph, chosen.values()));
        expectClose(
          result.total,
          sumOf(graph, reverseDelete(graph, weightIn(graph))),
        );
        expect(
          result.warnings?.includes("algo.warning.disconnected") ?? false,
        ).toBe(parts > 1);
      }),
    );
  });

  it("finds the least total of all spanning forests of a small graph", async () => {
    await fc.assert(
      fc.property(inputArb({ maxNodes: 6, maxEdges: 9 }), (graph) => {
        const { result } = collect(kruskal.run(graph, {}));
        expectClose(result.total, bruteForceTotal(graph, weightIn(graph)));
      }),
    );
  });

  it("decides on every edge once, by weight and then by the order of the input", async () => {
    await fc.assert(
      fc.property(inputArb(), (graph) => {
        const run = collect(kruskal.run(graph, {}));
        const place = new Map([...graph.edges.keys()].map((e, i) => [e, i]));
        const weight = weightIn(graph);
        const expected = [...graph.edges.values()]
          .sort(
            (a, b) =>
              weight(a) - weight(b) ||
              (place.get(a.id) ?? NaN) - (place.get(b.id) ?? NaN),
          )
          .map(({ id }) => id);
        const decided = run.events.flatMap((event) =>
          event.t === "select" || event.t === "reject" ? [event.e] : [],
        );
        expect(decided).toEqual(expected);
      }),
    );
  });

  it("ends with one group for each part of the graph", async () => {
    await fc.assert(
      fc.property(inputArb(), (graph) => {
        const run = collect(kruskal.run(graph, {}));
        const group = new Map(
          eventsOf(run, "group").map((event) => [event.v, event.group]),
        );
        expect([...group.keys()].sort((a, b) => a - b)).toEqual([
          ...graph.nodes.keys(),
        ]);
        for (const { u, v } of graph.edges.values()) {
          expect(group.get(u)).toBe(group.get(v));
        }
        const parts = componentCount(graph);
        expect(new Set(group.values()).size).toBe(parts);
        // The sets in the panel say the same.
        const shown = eventsOf(run, "ds").filter(
          ({ name }) => name === "algo.ds.sets",
        );
        expect(shown.at(-1)?.items.length).toBe(parts);
      }),
    );
  });
});
