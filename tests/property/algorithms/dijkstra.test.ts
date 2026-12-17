import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { dijkstra } from "../../../src/algorithms/dijkstra.ts";
import type { Graph, GraphEdge, NodeId } from "../../../src/core/graph.ts";
import { bellmanFord } from "../../oracles/bellman-ford.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { graphArb } from "../../support/arbitraries.ts";

const TOLERANCE = 1e-9;

// Whole numbers, often equal, and reals in thousandths. Smaller differences than the
// tolerance could add up along a path, where no exact answer is promised.
const weightArb = fc.oneof(
  fc.nat({ max: 5 }),
  fc.nat({ max: 1_000 }),
  fc.nat({ max: 1_000_000 }).map((x) => x / 1000),
);

const inputArb = graphArb()
  .filter((graph) => graph.nodes.size > 0)
  .chain((graph) => {
    const node = fc.nat({ max: graph.nodes.size - 1 });
    const m = graph.edges.size;
    return fc.record({
      source: node,
      target: node,
      graph: fc
        .array(weightArb, { minLength: m, maxLength: m })
        .map((weights): Graph => ({
          ...graph,
          // On unweighted graphs these are hidden, and must not count (D20).
          edges: new Map(
            [...graph.edges].map(([id, edge], i) => [
              id,
              { ...edge, w: weights[i] ?? 0 },
            ]),
          ),
        })),
    });
  });

const weightIn = (graph: Graph) => (edge: GraphEdge | undefined) =>
  graph.weighted ? (edge?.w ?? NaN) : 1;

const close = (a: number, b: number): boolean =>
  a === b || Math.abs(a - b) <= TOLERANCE;

describe("dijkstra on random graphs", () => {
  it("finds the same distances as Bellman–Ford", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, source }) => {
        const { result } = collect(dijkstra.run(graph, { source }));
        const exact = bellmanFord(graph, source, weightIn(graph));
        const { dist = [] } = result;
        expect(dist.length).toBe(exact.length);
        expect(
          dist.every((d, v) => close(d ?? Infinity, exact[v] ?? NaN)),
        ).toBe(true);
        expect(result.path).toBeUndefined();
      }),
    );
  });

  it("gives a tree whose edges add up to the distances", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, source }) => {
        const run = collect(dijkstra.run(graph, { source }));
        const { dist = [], treeEdges = [] } = run.result;
        const entered = treeEdges.map((e) => {
          const relaxed = eventsOf(run, "relax").find((event) => event.e === e);
          if (relaxed === undefined) throw new Error("not relaxed");
          const { from, to } = relaxed;
          const sum = (dist[from] ?? NaN) + weightIn(graph)(graph.edges.get(e));
          expect(close(sum, dist[to] ?? NaN)).toBe(true);
          return to;
        });
        // One edge into each reached node but the source: no cycle is possible.
        expect([source, ...entered].sort((a, b) => a - b)).toEqual(
          [...graph.nodes.keys()].filter((v) => dist[v] !== null),
        );
      }),
    );
  });

  it("finds a path to the target as long as its distance, or says there is none", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, source, target }) => {
        const run = collect(dijkstra.run(graph, { source, target }));
        const { path, dist = [] } = run.result;
        const exact = bellmanFord(graph, source, weightIn(graph));
        if (exact[target] === Infinity) {
          expect(path).toBeUndefined();
          expect(dist[target]).toBeNull();
          return;
        }

        let at: NodeId = source;
        let length = 0;
        for (const e of path ?? [-1]) {
          const edge = graph.edges.get(e);
          if (edge?.u === at) at = edge.v;
          else if (edge?.v === at && !graph.directed) at = edge.u;
          else throw new Error("the path is broken");
          length += weightIn(graph)(edge);
        }
        expect(at).toBe(target);
        expect(close(length, exact[target] ?? NaN)).toBe(true);
        expect(close(dist[target] ?? NaN, length)).toBe(true);
      }),
    );
  });

  it("finishes nodes once, nearest first, and never too early", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, source, target }) => {
        const run = collect(dijkstra.run(graph, { source, target }));
        const exact = bellmanFord(graph, source, weightIn(graph));
        const finished = eventsOf(run, "finish").map(({ v }) => v);
        expect(new Set(finished).size).toBe(finished.length);
        const { dist = [] } = run.result;
        const order = finished.map((v) => dist[v] ?? NaN);
        expect(order).toEqual([...order].sort((a, b) => a - b));
        expect(
          finished.every((v) => close(dist[v] ?? NaN, exact[v] ?? NaN)),
        ).toBe(true);
        // A run that stopped at the target leaves the others at what it had found.
        expect(
          dist.every(
            (d, v) => (d ?? Infinity) >= (exact[v] ?? NaN) - TOLERANCE,
          ),
        ).toBe(true);
        if (finished.includes(target)) expect(finished.at(-1)).toBe(target);
      }),
    );
  });
});
