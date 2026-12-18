import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { validateGraph } from "../../../src/core/validate-graph.ts";
import { parseMatrix } from "../../../src/importers/matrix.ts";

// A graph a matrix can hold (spec 8.2): no multi-edges, no zero weights. Directed graphs
// keep at least one edge without its reverse and weighted ones a weight other than 1, as
// otherwise the matrix would rightly read as undirected or unweighted (D27).
const weightArb = fc.oneof(
  fc.integer({ min: -9, max: 9 }).filter((w) => w !== 0),
  fc.double({ min: -100, max: 100, noNaN: true }).filter((w) => w !== 0),
);

const graphArb = fc
  .record({
    n: fc.integer({ min: 1, max: 12 }),
    directed: fc.boolean(),
    weighted: fc.boolean(),
  })
  .chain(({ n, directed, weighted }) =>
    fc
      .uniqueArray(
        fc.record({
          u: fc.nat(n - 1),
          v: fc.nat(n - 1),
          w: weighted ? weightArb : fc.constant(1),
        }),
        {
          maxLength: n * n,
          // One cell per pair; undirected pairs are the same cell either way round.
          selector: ({ u, v }) =>
            directed
              ? `${String(u)},${String(v)}`
              : `${String(Math.min(u, v))},${String(Math.max(u, v))}`,
        },
      )
      .map((edges) => ({ n, directed, weighted, edges })),
  )
  .filter(
    ({ directed, weighted, edges }) =>
      (!directed ||
        edges.some(({ u, v }) => !edges.some((e) => e.u === v && e.v === u))) &&
      (!weighted || edges.some(({ w }) => w !== 1)),
  );

describe("adjacency matrix importer", () => {
  it("gives back the graph its matrix was written from", async () => {
    await fc.assert(
      fc.property(graphArb, ({ n, directed, weighted, edges }) => {
        const cells = Array.from({ length: n }, () => Array<number>(n).fill(0));
        for (const { u, v, w } of edges) {
          (cells[u] ?? [])[v] = w;
          if (!directed) (cells[v] ?? [])[u] = w;
        }
        const text = cells.map((row) => row.map(String).join(" ")).join("\n");

        const { graph } = parseMatrix(text);
        expect(validateGraph(graph)).toEqual([]);
        expect(graph.nodes.size).toBe(n);
        expect(graph.directed).toBe(directed);
        expect(graph.weighted).toBe(weighted);

        const key = (u: number, v: number) =>
          directed
            ? `${String(u)},${String(v)}`
            : `${String(Math.min(u, v))},${String(Math.max(u, v))}`;
        const read = new Map(
          [...graph.edges.values()].map(({ u, v, w }) => [key(u, v), w ?? 1]),
        );
        expect(read.size).toBe(graph.edges.size);
        expect(read).toEqual(
          new Map(edges.map(({ u, v, w }) => [key(u, v), w])),
        );
      }),
    );
  });
});
