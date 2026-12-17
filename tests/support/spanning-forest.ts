import * as fc from "fast-check";
import { expect } from "vitest";
import type { Graph, GraphEdge } from "../../src/core/graph.ts";
import { graphArb, type GraphArbOptions } from "./arbitraries.ts";

// Inputs and sums for the tests of Kruskal and Prim.

const TOLERANCE = 1e-9;

// Whole numbers, often equal, and reals in thousandths; negative ones too.
const weightArb = fc.oneof(
  fc.integer({ min: -2, max: 3 }),
  fc.integer({ min: -1_000, max: 1_000 }),
  fc.integer({ min: -1_000_000, max: 1_000_000 }).map((x) => x / 1000),
);

/** Undirected, with at least one node. */
export const inputArb = (options: GraphArbOptions = {}): fc.Arbitrary<Graph> =>
  graphArb({ ...options, directed: false })
    .filter((graph) => graph.nodes.size > 0)
    .chain((graph) => {
      const m = graph.edges.size;
      return fc
        .array(weightArb, { minLength: m, maxLength: m })
        .map((weights) => ({
          ...graph,
          // On unweighted graphs these are hidden, and must not count (D20).
          edges: new Map(
            [...graph.edges].map(([id, edge], i) => [
              id,
              { ...edge, w: weights[i] ?? 0 },
            ]),
          ),
        }));
    });

export const weightIn = (graph: Graph) => (edge: GraphEdge) =>
  graph.weighted ? (edge.w ?? NaN) : 1;

export const sumOf = (graph: Graph, edges: Iterable<GraphEdge>): number =>
  [...edges].reduce((sum, edge) => sum + weightIn(graph)(edge), 0);

export const expectClose = (a: number | undefined, b: number) => {
  expect(Math.abs((a ?? NaN) - b)).toBeLessThanOrEqual(TOLERANCE);
};
