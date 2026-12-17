import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Graph } from "../../../src/core/graph.ts";
import { parseCpText } from "../../../src/core/text-cp/index.ts";
import { validateGraph } from "../../../src/core/validate-graph.ts";
import { graphArb } from "../../support/arbitraries.ts";

/** Writes `n m` and the edges. Kept apart from the serializer, which is tested itself. */
function write({ nodes, edges, weighted, indexBase }: Graph): string[] {
  const lines = [`${String(nodes.size)} ${String(edges.size)}`];
  for (const { u, v, w } of edges.values()) {
    const ends = `${String(u + indexBase)} ${String(v + indexBase)}`;
    lines.push(weighted ? `${ends} ${String(w)}` : ends);
  }
  return lines;
}

const edgeList = (graph: Graph | undefined) =>
  [...(graph?.edges.values() ?? [])].map(({ u, v }) => [u, v]);

// Mostly small numbers, so lines often look like headers and valid edges.
const tokenArb = fc.oneof(
  { weight: 8, arbitrary: fc.nat({ max: 6 }).map(String) },
  {
    weight: 1,
    arbitrary: fc.constantFrom("-1", "1.5", "x", "#", "//", "1e9", "-0"),
  },
  { weight: 1, arbitrary: fc.string({ maxLength: 4 }) },
);
const textArb = fc
  .array(
    fc.array(tokenArb, { maxLength: 4 }).map((tokens) => tokens.join(" ")),
    {
      maxLength: 12,
    },
  )
  .map((lines) => lines.join("\n"));

describe("parseCpText", () => {
  it("reads back any graph written with an `n m` header", async () => {
    await fc.assert(
      fc.property(graphArb(), (graph) => {
        const { directed, weighted, indexBase } = graph;
        const result = parseCpText(write(graph).join("\n"), {
          directed,
          // Not always visible in the text, for example when node 0 has no edges.
          overrides: { weighted, indexBase },
        });
        expect(result.detection.header).toBe("n-m");
        expect(result.diagnostics).toEqual([]);
        expect(result.graph?.nodes.size).toBe(graph.nodes.size);
        expect(result.graph?.directed).toBe(directed);
        expect(edgeList(result.graph)).toEqual(edgeList(graph));
        if (weighted) {
          const weights = (g: Graph | undefined) =>
            // Text has no -0.
            [...(g?.edges.values() ?? [])].map(({ w = Number.NaN }) => w + 0);
          expect(weights(result.graph)).toEqual(weights(graph));
        }
      }),
    );
  });

  it("gives a valid graph and ordered diagnostics for any text", async () => {
    const overrides = fc.record(
      {
        header: fc.constantFrom("n-m", "n", "none"),
        indexBase: fc.constantFrom(0, 1),
        weighted: fc.boolean(),
      },
      { requiredKeys: [] },
    );
    await fc.assert(
      fc.property(textArb, overrides, (text, chosen) => {
        const { graph, detection, diagnostics } = parseCpText(text, {
          overrides: chosen,
        });
        if (graph !== undefined) expect(validateGraph(graph)).toEqual([]);
        expect({ ...detection, ...chosen }).toEqual(detection);

        const lines = diagnostics.map(({ line }) => line);
        expect(lines).toEqual([...lines].sort((a, b) => a - b));
        const count = text.split("\n").length;
        for (const line of lines) {
          expect(line).toBeGreaterThanOrEqual(1);
          expect(line).toBeLessThanOrEqual(count);
        }
      }),
    );
  });

  it("reads the same graph when a bad line is added after the first one (D32)", async () => {
    const badLine = fc.constantFrom("x", "1 -2", "1 2.5", "1 2 3 4", "1 two 3");
    await fc.assert(
      fc.property(graphArb(), badLine, fc.nat(), (graph, bad, at) => {
        const lines = write(graph);
        const before = parseCpText(lines.join("\n"));
        const place = 1 + (at % lines.length);
        const after = parseCpText(lines.toSpliced(place, 0, bad).join("\n"));
        expect(after.detection).toEqual(before.detection);
        expect(after.graph).toEqual(before.graph);
        expect(after.diagnostics).toHaveLength(before.diagnostics.length + 1);
      }),
    );
  });
});
