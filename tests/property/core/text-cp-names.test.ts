import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Graph } from "../../../src/core/graph.ts";
import { isNamed, nodeNames } from "../../../src/core/node-name.ts";
import {
  parseCpText,
  serializeCpText,
} from "../../../src/core/text-cp/index.ts";
import { validateGraph } from "../../../src/core/validate-graph.ts";
import { graphArb } from "../../support/arbitraries.ts";

const headerArb = fc.constantFrom("n-m", "n", "none");
const content = ({ directed, weighted, nodes, edges }: Graph) => ({
  directed,
  weighted,
  n: nodes.size,
  edges: [...edges.values()].map(({ u, v, w }) =>
    weighted && w !== undefined ? [u, v, w + 0] : [u, v],
  ),
});

describe("text with names (D64)", () => {
  it("reads back as the same graph with the same node order", async () => {
    await fc.assert(
      fc.property(graphArb(), headerArb, (graph, style) => {
        const { text, header } = serializeCpText(graph, style, true);
        const { directed, weighted, indexBase } = graph;
        const result = parseCpText(text, {
          directed,
          overrides: {
            names: true,
            indexBase,
            ...(graph.edges.size === 0 ? { weighted } : {}),
          },
        });
        if (result.graph === undefined) throw new Error("no graph");
        expect(result.diagnostics).toEqual([]);
        expect(result.detection.header).toBe(header);
        expect(content(result.graph)).toEqual(content(graph));
        expect([...result.graph.nodes.values()].map((n) => n.label)).toEqual(
          nodeNames(graph),
        );
        expect(validateGraph(result.graph)).toEqual([]);
        expect(isNamed(result.graph)).toBe(graph.nodes.size > 0);
      }),
    );
  });

  it("gives a valid graph for any words", async () => {
    const word = fc.constantFrom("a", "b", "Huế", "1", "2", "-3", "0.5", "//");
    const line = fc.array(word, { maxLength: 4 }).map((w) => w.join(" "));
    await fc.assert(
      fc.property(fc.array(line, { maxLength: 8 }), (lines) => {
        for (const names of [undefined, true, false]) {
          const { graph, detection } = parseCpText(lines.join("\n"), {
            overrides: names === undefined ? {} : { names },
          });
          if (graph === undefined) throw new Error("no graph");
          expect(validateGraph(graph)).toEqual([]);
          if (names !== undefined) expect(detection.names === true).toBe(names);
        }
      }),
    );
  });
});
