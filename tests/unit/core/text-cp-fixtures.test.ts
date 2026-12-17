import { describe, expect, it } from "vitest";
import { parseCpText } from "../../../src/core/text-cp/index.ts";
import { validateGraph } from "../../../src/core/validate-graph.ts";
import { cpFixtures as fixtures } from "../../support/cp-fixtures.ts";

describe("CP input fixtures", () => {
  it("has at least 20 inputs (spec 3.1)", () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(20);
  });

  it.each(fixtures)("$name is read correctly", ({ text, expected }) => {
    const { graph, detection, diagnostics } = parseCpText(text);
    if (graph === undefined) throw new Error("no graph");
    expect(diagnostics).toEqual([]);
    expect(validateGraph(graph)).toEqual([]);
    expect({
      ...detection,
      nodes: graph.nodes.size,
      edges: graph.edges.size,
    }).toStrictEqual(expected);

    // Every edge is exactly its own line in the input.
    const lines = text.trim().split("\n");
    const edgeLines = expected.header === "none" ? lines : lines.slice(1);
    const written = [...graph.edges.values()].map(({ u, v, w }) =>
      [
        u + graph.indexBase,
        v + graph.indexBase,
        ...(w === undefined ? [] : [w]),
      ].join(" "),
    );
    expect(written).toEqual(edgeLines);
  });

  // Spec 8.2: the header must not flip while the edges are still being typed (D19).
  it.each(fixtures.filter(({ expected }) => expected.header !== "none"))(
    "$name keeps its header at every step of typing",
    ({ text, expected }) => {
      const lines = text.trim().split("\n");
      for (let k = 1; k <= lines.length; k++) {
        const { detection } = parseCpText(lines.slice(0, k).join("\n"));
        expect(detection.header, `first ${String(k)} lines`).toBe(
          expected.header,
        );
      }
    },
  );
});
