import { describe, expect, it } from "vitest";
import { carryOver } from "../../../src/core/carry-over.ts";
import type { EditorState, Graph } from "../../../src/core/graph.ts";
import { buildGraph } from "../../support/build-graph.ts";

const previous = (directed: boolean, weighted = false): EditorState => ({
  graph: {
    ...buildGraph({ n: 3, directed, weighted }),
    nodes: new Map([
      [0, { id: 0, label: "S", color: "#B4500A" }],
      [1, { id: 1 }],
      [2, { id: 2, label: "T" }],
    ]),
    edges: new Map([
      [0, { id: 0, u: 0, v: 1, w: 5, color: "#111111" }],
      [4, { id: 4, u: 0, v: 1, w: 6, color: "#222222" }],
    ]),
    nextEdgeId: 5,
  },
  layout: new Map([
    [0, { x: 1, y: 2, pinned: true }],
    [2, { x: 3, y: 4, pinned: false }],
  ]),
});
const edges = (graph: Graph) => [...graph.edges.values()];

describe("carryOver (D18, D34)", () => {
  it("keeps position, pin, label and color by node id, and drops removed nodes", () => {
    const { graph, layout } = carryOver(previous(false), buildGraph({ n: 2 }));
    expect([...graph.nodes.values()]).toStrictEqual([
      { id: 0, label: "S", color: "#B4500A" },
      { id: 1 },
    ]);
    expect([...layout]).toStrictEqual([[0, { x: 1, y: 2, pinned: true }]]);
  });

  it("keeps edge colors and hidden weights, matching parallel edges in order", () => {
    const next = buildGraph({
      n: 3,
      edges: [
        [1, 2],
        [0, 1],
        [1, 0],
        [0, 1],
      ],
    });
    expect(edges(carryOver(previous(false), next).graph)).toStrictEqual([
      { id: 0, u: 1, v: 2 },
      { id: 1, u: 0, v: 1, w: 5, color: "#111111" },
      { id: 2, u: 1, v: 0, w: 6, color: "#222222" },
      { id: 3, u: 0, v: 1 },
    ]);
  });

  it("tells u→v from v→u in a directed graph", () => {
    const next = buildGraph({ n: 2, directed: true, edges: [[1, 0]] });
    expect(edges(carryOver(previous(true), next).graph)).toStrictEqual([
      { id: 0, u: 1, v: 0 },
    ]);
  });

  it("takes weights from the text when there are any, and drops ones deleted there", () => {
    const weighted = buildGraph({ n: 2, weighted: true, edges: [[0, 1, 9]] });
    expect(edges(carryOver(previous(false), weighted).graph)[0]?.w).toBe(9);
    const plain = buildGraph({ n: 2, edges: [[0, 1]] });
    expect(
      edges(carryOver(previous(false, true), plain).graph)[0],
    ).toStrictEqual({
      id: 0,
      u: 0,
      v: 1,
      color: "#111111",
    });
  });
});
