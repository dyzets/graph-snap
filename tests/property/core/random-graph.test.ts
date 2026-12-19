import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Graph } from "../../../src/core/graph.ts";
import { edgeRange, randomGraph } from "../../../src/core/random-graph.ts";
import { validateGraph } from "../../../src/core/validate-graph.ts";

/** Repeatable, unlike Math.random (mulberry32). */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
  };
}

function componentsOf({ nodes, edges }: Graph): number {
  const group = [...nodes.keys()];
  for (const { u, v } of edges.values()) {
    const [from, to] = [group[u], group[v]];
    group.forEach((g, i) => {
      if (g === from && to !== undefined) group[i] = to;
    });
  }
  return new Set(group).size;
}

const optionsArb = fc.integer({ min: 1, max: 30 }).chain((nodes) =>
  fc.integer({ min: 1, max: nodes }).chain((components) =>
    fc.record({
      nodes: fc.constant(nodes),
      components: fc.constant(components),
      edges: fc.integer(edgeRange(nodes, components)),
      directed: fc.boolean(),
      indexBase: fc.constantFrom<0 | 1>(0, 1),
      weights: fc.option(
        fc
          .tuple(
            fc.integer({ min: -50, max: 50 }),
            fc.integer({ min: 0, max: 9 }),
          )
          .map(([min, more]) => ({ min, max: min + more })),
        { nil: undefined },
      ),
    }),
  ),
);

describe("randomGraph (D68)", () => {
  it("has exactly what was asked, and no loop or double edge", async () => {
    await fc.assert(
      fc.property(optionsArb, fc.integer(), (options, seed) => {
        const graph = randomGraph(options, seeded(seed));
        expect(validateGraph(graph)).toEqual([]);
        expect(graph.nodes.size).toBe(options.nodes);
        expect(graph.edges.size).toBe(options.edges);
        expect(componentsOf(graph)).toBe(options.components);
        expect(graph).toMatchObject({
          directed: options.directed,
          indexBase: options.indexBase,
          weighted: options.weights !== undefined,
        });
        const ends = new Set<string>();
        for (const { u, v, w } of graph.edges.values()) {
          expect(u).not.toBe(v);
          ends.add([Math.min(u, v), Math.max(u, v)].join());
          if (options.weights === undefined) expect(w).toBeUndefined();
          else {
            expect(Number.isInteger(w)).toBe(true);
            expect(w).toBeGreaterThanOrEqual(options.weights.min);
            expect(w).toBeLessThanOrEqual(options.weights.max);
          }
        }
        expect(ends.size).toBe(options.edges);
      }),
    );
  });

  it("makes the largest graph, and refuses numbers that do not fit", () => {
    const base = {
      components: 1,
      directed: false,
      indexBase: 1,
      weights: undefined,
    } as const;
    const { edges } = randomGraph(
      { ...base, nodes: 2000, edges: 10_000 },
      seeded(1),
    );
    expect(edges.size).toBe(10_000);
    for (const [nodes, count] of [
      [4, 2],
      [4, 7],
      [0, 0],
      [2001, 2000],
    ] as const) {
      expect(() =>
        randomGraph({ ...base, nodes, edges: count }, seeded(1)),
      ).toThrow(RangeError);
    }
  });
});
