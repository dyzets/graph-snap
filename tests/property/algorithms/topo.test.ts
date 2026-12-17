import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { topo } from "../../../src/algorithms/topo.ts";
import type { Graph } from "../../../src/core/graph.ts";
import { hasCycle } from "../../oracles/three-color.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { graphArb } from "../../support/arbitraries.ts";

const anyArb = graphArb({ directed: true });
const sparseArb = graphArb({ directed: true, maxEdges: 8 });

/** Dense graphs nearly always have a cycle, so here every edge follows a hidden order. */
const acyclicArb = anyArb.chain((graph) =>
  fc
    .shuffledSubarray([...graph.nodes.keys()], {
      minLength: graph.nodes.size,
    })
    .map((place): Graph => {
      const at = (v: number) => place[v] ?? NaN;
      return {
        ...graph,
        edges: new Map(
          [...graph.edges]
            .filter(([, { u, v }]) => u !== v)
            .map(([id, edge]) => [
              id,
              at(edge.u) < at(edge.v)
                ? edge
                : { ...edge, u: edge.v, v: edge.u },
            ]),
        ),
      };
    }),
);

const inputArb = fc.oneof(anyArb, sparseArb, acyclicArb);

describe("topo on random graphs", () => {
  it("gives an order exactly when the oracle finds no cycle", async () => {
    await fc.assert(
      fc.property(inputArb, (graph) => {
        const { order, cycle } = collect(topo.run(graph, {})).result;
        expect(cycle !== undefined).toBe(hasCycle(graph));
        expect(order === undefined).toBe(cycle !== undefined);
      }),
    );
  });

  it("puts the start of every edge before its end", async () => {
    await fc.assert(
      fc.property(acyclicArb, (graph) => {
        const { order = [] } = collect(topo.run(graph, {})).result;
        expect([...order].sort((a, b) => a - b)).toEqual([
          ...graph.nodes.keys(),
        ]);
        const place = new Map(order.map((v, i) => [v, i]));
        for (const { u, v } of graph.edges.values()) {
          expect(place.get(u)).toBeLessThan(place.get(v) ?? NaN);
        }
      }),
    );
  });

  it("reports a real cycle that meets no node twice", async () => {
    await fc.assert(
      fc.property(fc.oneof(anyArb, sparseArb), (graph) => {
        const { cycle } = collect(topo.run(graph, {})).result;
        if (cycle === undefined) return;
        const edges = cycle.map((e) => {
          const edge = graph.edges.get(e);
          if (edge === undefined) throw new Error("no such edge");
          return edge;
        });
        expect(edges.length).toBeGreaterThan(0);
        edges.forEach(({ v }, i) => {
          expect(edges[(i + 1) % edges.length]?.u).toBe(v);
        });
        expect(new Set(edges.map(({ u }) => u)).size).toBe(edges.length);
      }),
    );
  });

  it("ends with the in-degrees that the nodes left over give each other", async () => {
    await fc.assert(
      fc.property(inputArb, (graph) => {
        const run = collect(topo.run(graph, {}));
        const taken = new Set(eventsOf(run, "finish").map(({ v }) => v));
        const left = [...graph.edges.values()].filter(({ u }) => !taken.has(u));
        expect(eventsOf(run, "table").at(-1)?.values).toEqual(
          [...graph.nodes.keys()].map(
            (node) => left.filter(({ v }) => v === node).length,
          ),
        );
      }),
    );
  });
});
