import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Graph } from "../../../src/core/graph.ts";
import {
  parseCpText,
  serializeCpText,
} from "../../../src/core/text-cp/index.ts";
import { graphArb } from "../../support/arbitraries.ts";

const headerArb = fc.constantFrom("n-m", "n", "none");

/** What CP text can hold: no labels, colors, hidden weights, edge ids or -0. */
const content = ({ directed, weighted, indexBase, nodes, edges }: Graph) => ({
  directed,
  weighted,
  indexBase,
  n: nodes.size,
  edges: [...edges.values()].map(({ u, v, w }) =>
    weighted && w !== undefined ? [u, v, w + 0] : [u, v],
  ),
});

describe("serializeCpText", () => {
  it("writes text that reads back as the same graph, without any warning", async () => {
    await fc.assert(
      fc.property(graphArb(), headerArb, (graph, style) => {
        const { text, header } = serializeCpText(graph, style);
        const { directed, weighted, indexBase } = graph;
        const result = parseCpText(text, {
          directed,
          overrides: {
            indexBase, // held by the toggle (D33)
            // Without edges no text can show that the graph is weighted (D32).
            ...(graph.edges.size === 0 ? { weighted } : {}),
          },
        });
        if (result.graph === undefined) throw new Error("no graph");
        expect(content(result.graph)).toEqual(content(graph));
        expect(result.diagnostics).toEqual([]);
        // The parser agrees on the header without being told.
        expect(result.detection.header).toBe(header);
      }),
    );
  });

  it("only ever changes the header style to `n m`", async () => {
    await fc.assert(
      fc.property(graphArb(), headerArb, (graph, style) => {
        const { header } = serializeCpText(graph, style);
        expect([style, "n-m"]).toContain(header);
        // Writing again changes nothing.
        expect(serializeCpText(graph, header).header).toBe(header);
      }),
    );
  });
});
