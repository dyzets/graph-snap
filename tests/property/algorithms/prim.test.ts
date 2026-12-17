import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { kruskal } from "../../../src/algorithms/kruskal.ts";
import { prim } from "../../../src/algorithms/prim.ts";
import type { NodeId } from "../../../src/core/graph.ts";
import {
  bruteForceTotal,
  componentCount,
  reverseDelete,
} from "../../oracles/spanning-forest.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import type { GraphArbOptions } from "../../support/arbitraries.ts";
import {
  expectClose,
  inputArb,
  sumOf,
  weightIn,
} from "../../support/spanning-forest.ts";

const withStart = (options?: GraphArbOptions) =>
  inputArb(options).chain((graph) =>
    fc.record({
      graph: fc.constant(graph),
      start: fc.nat({ max: graph.nodes.size - 1 }),
    }),
  );

describe("prim on random graphs", () => {
  it("gives a spanning forest as light as those of reverse-delete and Kruskal", async () => {
    await fc.assert(
      fc.property(withStart(), ({ graph, start }) => {
        const { result } = collect(prim.run(graph, { start }));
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
        expectClose(
          result.total,
          collect(kruskal.run(graph, {})).result.total ?? NaN,
        );
        expect(
          result.warnings?.includes("algo.warning.disconnected") ?? false,
        ).toBe(parts > 1);
      }),
    );
  });

  it("finds the least total of all spanning forests of a small graph", async () => {
    await fc.assert(
      fc.property(
        withStart({ maxNodes: 6, maxEdges: 9 }),
        ({ graph, start }) => {
          const { result } = collect(prim.run(graph, { start }));
          expectClose(result.total, bruteForceTotal(graph, weightIn(graph)));
        },
      ),
    );
  });

  it("grows one tree at a time, each time by the lightest edge that leaves it", async () => {
    await fc.assert(
      fc.property(withStart(), ({ graph, start }) => {
        const { events } = collect(prim.run(graph, { start }));
        const weight = weightIn(graph);
        const tree = new Set<NodeId>();
        /** Weights of all edges with exactly one end in the tree. */
        const leaving = () =>
          [...graph.edges.values()]
            .filter(({ u, v }) => tree.has(u) !== tree.has(v))
            .map(weight);

        let chosen: number | undefined;
        for (const event of events) {
          if (event.t === "select") {
            const edge = graph.edges.get(event.e);
            if (edge === undefined) throw new Error("no such edge");
            expect(tree.has(edge.u)).not.toBe(tree.has(edge.v));
            chosen = weight(edge);
            expect(chosen).toBe(Math.min(...leaving()));
          } else if (event.t === "finish") {
            // Without an edge: the start node, or the smallest one that is left.
            if (chosen === undefined) {
              expect(leaving()).toEqual([]);
              const left = [...graph.nodes.keys()].filter((v) => !tree.has(v));
              expect(event.v).toBe(tree.size === 0 ? start : left[0]);
            }
            expect(tree.has(event.v)).toBe(false);
            tree.add(event.v);
            chosen = undefined;
          }
        }
        expect(tree.size).toBe(graph.nodes.size);
      }),
    );
  });

  it("decides on every edge exactly once", async () => {
    await fc.assert(
      fc.property(withStart(), ({ graph, start }) => {
        const run = collect(prim.run(graph, { start }));
        const decided = [...eventsOf(run, "select"), ...eventsOf(run, "reject")]
          .map(({ e }) => e)
          .sort((a, b) => a - b);
        expect(decided).toEqual([...graph.edges.keys()].sort((a, b) => a - b));
      }),
    );
  });
});
