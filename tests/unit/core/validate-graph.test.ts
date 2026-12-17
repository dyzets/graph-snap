import { describe, expect, it } from "vitest";
import type { Graph, GraphEdge, GraphNode } from "../../../src/core/graph.ts";
import { validateGraph } from "../../../src/core/validate-graph.ts";
import { buildGraph } from "../../support/build-graph.ts";

const withNodes = (graph: Graph, nodes: [number, GraphNode][]): Graph => ({
  ...graph,
  nodes: new Map(nodes),
});
const withEdges = (
  graph: Graph,
  edges: [number, GraphEdge][],
  nextEdgeId?: number,
): Graph => ({
  ...graph,
  edges: new Map(edges),
  nextEdgeId: nextEdgeId ?? graph.nextEdgeId,
});

describe("validateGraph", () => {
  describe("accepts", () => {
    it("the empty graph", () => {
      expect(validateGraph(buildGraph({ n: 0 }))).toEqual([]);
    });

    it("isolated nodes, self-loops and multi-edges", () => {
      const graph = buildGraph({
        n: 4,
        edges: [
          [0, 1],
          [0, 1],
          [1, 0],
          [2, 2],
        ],
      });
      expect(validateGraph(graph)).toEqual([]);
    });

    it("a weighted graph with negative, zero and real weights", () => {
      const graph = buildGraph({
        n: 3,
        weighted: true,
        edges: [
          [0, 1, -5],
          [1, 2, 0],
          [2, 0, 0.25],
        ],
      });
      expect(validateGraph(graph)).toEqual([]);
    });

    it("an unweighted graph where only some edges keep a hidden weight (D20)", () => {
      const graph = buildGraph({
        n: 2,
        edges: [
          [0, 1, 7],
          [1, 0],
        ],
      });
      expect(validateGraph(graph)).toEqual([]);
    });

    it("gaps in EdgeIds left by deleted edges, and nextEdgeId past the largest id", () => {
      const base = buildGraph({ n: 2 });
      const graph = withEdges(
        base,
        [
          [3, { id: 3, u: 0, v: 1 }],
          [8, { id: 8, u: 1, v: 0 }],
        ],
        12,
      );
      expect(validateGraph(graph)).toEqual([]);
    });
  });

  describe("node keys", () => {
    it("rejects a gap in the numbering", () => {
      const graph = withNodes(buildGraph({ n: 0 }), [
        [0, { id: 0 }],
        [2, { id: 2 }],
      ]);
      expect(validateGraph(graph)).toEqual([
        { kind: "node-key-out-of-range", key: 2 },
      ]);
    });

    it("rejects numbering that starts at 1", () => {
      const graph = withNodes(buildGraph({ n: 0 }), [
        [1, { id: 1 }],
        [2, { id: 2 }],
      ]);
      expect(validateGraph(graph)).toEqual([
        { kind: "node-key-out-of-range", key: 2 },
      ]);
    });

    it("rejects negative and fractional keys", () => {
      const graph = withNodes(buildGraph({ n: 0 }), [
        [-1, { id: -1 }],
        [0.5, { id: 0.5 }],
      ]);
      expect(validateGraph(graph)).toEqual([
        { kind: "node-key-out-of-range", key: -1 },
        { kind: "node-key-out-of-range", key: 0.5 },
      ]);
    });

    it("rejects a node whose id differs from its key", () => {
      const graph = withNodes(buildGraph({ n: 0 }), [
        [0, { id: 0 }],
        [1, { id: 0 }],
      ]);
      expect(validateGraph(graph)).toEqual([
        { kind: "node-id-mismatch", key: 1, id: 0 },
      ]);
    });
  });

  describe("edges", () => {
    it("rejects an edge to a node that does not exist", () => {
      const graph = buildGraph({ n: 2, edges: [[0, 2]] });
      expect(validateGraph(graph)).toEqual([
        { kind: "edge-endpoint-missing", edge: 0, end: "v", node: 2 },
      ]);
    });

    it("reports both ends when neither exists", () => {
      const graph = buildGraph({ n: 1, edges: [[-1, 5]] });
      expect(validateGraph(graph)).toEqual([
        { kind: "edge-endpoint-missing", edge: 0, end: "u", node: -1 },
        { kind: "edge-endpoint-missing", edge: 0, end: "v", node: 5 },
      ]);
    });

    it("rejects an edge whose id differs from its key", () => {
      const graph = withEdges(
        buildGraph({ n: 2 }),
        [[0, { id: 1, u: 0, v: 1 }]],
        2,
      );
      expect(validateGraph(graph)).toEqual([
        { kind: "edge-id-mismatch", key: 0, id: 1 },
      ]);
    });

    it("rejects a negative or fractional edge key", () => {
      const graph = withEdges(
        buildGraph({ n: 2 }),
        [
          [-1, { id: -1, u: 0, v: 1 }],
          [1.5, { id: 1.5, u: 0, v: 1 }],
        ],
        2,
      );
      expect(validateGraph(graph)).toEqual([
        { kind: "edge-key-invalid", key: -1 },
        { kind: "edge-key-invalid", key: 1.5 },
      ]);
    });
  });

  describe("weights", () => {
    it("rejects a weighted graph with an edge that has no weight", () => {
      const graph = buildGraph({
        n: 2,
        weighted: true,
        edges: [
          [0, 1, 3],
          [1, 0],
        ],
      });
      expect(validateGraph(graph)).toEqual([
        { kind: "edge-weight-missing", edge: 1 },
      ]);
    });

    it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
      "rejects the weight %s in a weighted graph",
      (w) => {
        const graph = buildGraph({ n: 2, weighted: true, edges: [[0, 1, w]] });
        expect(validateGraph(graph)).toEqual([
          { kind: "edge-weight-not-finite", edge: 0, w },
        ]);
      },
    );

    it.each([Number.NaN, Number.POSITIVE_INFINITY])(
      "rejects the hidden weight %s in an unweighted graph (D20)",
      (w) => {
        const graph = buildGraph({ n: 2, edges: [[0, 1, w]] });
        expect(validateGraph(graph)).toEqual([
          { kind: "edge-weight-not-finite", edge: 0, w },
        ]);
      },
    );
  });

  describe("nextEdgeId", () => {
    it("rejects a nextEdgeId equal to an existing EdgeId", () => {
      const graph = {
        ...buildGraph({
          n: 2,
          edges: [
            [0, 1],
            [1, 0],
          ],
        }),
        nextEdgeId: 1,
      };
      expect(validateGraph(graph)).toEqual([
        { kind: "next-edge-id-too-small", nextEdgeId: 1, maxEdgeId: 1 },
      ]);
    });

    it.each([-1, 0.5, Number.NaN])(
      "rejects the nextEdgeId %s",
      (nextEdgeId) => {
        const graph = { ...buildGraph({ n: 0 }), nextEdgeId };
        expect(validateGraph(graph)).toEqual([
          { kind: "next-edge-id-invalid", nextEdgeId },
        ]);
      },
    );
  });

  it("reports every problem, not only the first", () => {
    const base = buildGraph({ n: 2, weighted: true, edges: [[0, 9]] });
    const graph = { ...base, nextEdgeId: 0 };
    expect(validateGraph(graph).map((problem) => problem.kind)).toEqual([
      "edge-endpoint-missing",
      "edge-weight-missing",
      "next-edge-id-too-small",
    ]);
  });
});
