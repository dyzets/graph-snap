import { describe, expect, it } from "vitest";
import { serializeCpText } from "../../../src/core/text-cp/index.ts";
import { buildGraph } from "../../support/build-graph.ts";

const path = buildGraph({
  n: 3,
  indexBase: 1,
  edges: [
    [0, 1],
    [1, 2],
  ],
});

describe("serializeCpText (spec 3.1)", () => {
  it.each([
    ["n-m", "3 2\n1 2\n2 3"],
    ["n", "3\n1 2\n2 3"],
  ] as const)("keeps the %s header", (header, text) => {
    expect(serializeCpText(path, header)).toEqual({ text, header });
  });

  it("switches from `n` to `n m` when m is not n − 1", () => {
    const graph = buildGraph({ n: 3, indexBase: 1, edges: [[0, 1]] });
    expect(serializeCpText(graph, "n")).toEqual({
      text: "3 1\n1 2",
      header: "n-m",
    });
  });

  it("without a header, adds a line for a last node that has no edges", () => {
    const graph = buildGraph({
      n: 6,
      indexBase: 1,
      edges: [
        [1, 4],
        [0, 1],
      ],
    });
    expect(serializeCpText(graph, "none")).toEqual({
      text: "2 5\n1 2\n6",
      header: "none",
    });
  });

  it("without a header, adds no line when only other nodes are isolated", () => {
    const graph = buildGraph({
      n: 4,
      indexBase: 1,
      edges: [
        [0, 3],
        [1, 0],
      ],
    });
    expect(serializeCpText(graph, "none")).toEqual({
      text: "1 4\n2 1",
      header: "none",
    });
  });

  it("switches to `n m` when the first line would be read as a header", () => {
    const edge = buildGraph({ n: 2, indexBase: 1, edges: [[0, 1]] });
    expect(serializeCpText(edge, "none")).toEqual({
      text: "2 1\n1 2",
      header: "n-m",
    });
    // "4 2", "1 2" reads as 4 nodes and 2 edges with one still missing (D19).
    const two = buildGraph({
      n: 4,
      indexBase: 1,
      edges: [
        [3, 1],
        [0, 1],
      ],
    });
    expect(serializeCpText(two, "none")).toEqual({
      text: "4 2\n4 2\n1 2",
      header: "n-m",
    });
    const lone = buildGraph({ n: 5, indexBase: 1 });
    expect(serializeCpText(lone, "none")).toEqual({
      text: "5 0",
      header: "n-m",
    });
  });

  it("writes an empty graph as `0 0`, or as nothing without a header", () => {
    const empty = buildGraph({ n: 0 });
    expect(serializeCpText(empty, "n-m").text).toBe("0 0");
    expect(serializeCpText(empty, "n")).toEqual({ text: "0 0", header: "n-m" });
    expect(serializeCpText(empty, "none")).toEqual({
      text: "",
      header: "none",
    });
  });

  it("keeps the edge order and writes weights with String(w)", () => {
    const graph = buildGraph({
      n: 2,
      weighted: true,
      edges: [
        [1, 0, -0.5],
        [0, 1, 1e21],
        [1, 1, 3],
      ],
    });
    expect(serializeCpText(graph, "n-m").text).toBe(
      "2 3\n1 0 -0.5\n0 1 1e+21\n1 1 3",
    );
  });

  it("leaves hidden weights out of an unweighted graph (D20)", () => {
    const graph = buildGraph({ n: 2, edges: [[0, 1, 7]] });
    expect(serializeCpText(graph, "n-m").text).toBe("2 1\n0 1");
  });

  it("adds no line for an isolated node 0 (D33)", () => {
    const graph = buildGraph({ n: 3, edges: [[1, 2]] });
    expect(serializeCpText(graph, "n-m").text).toBe("3 1\n1 2");
  });
});
