import { describe, expect, it } from "vitest";
import {
  NEIGHBOR_OFFSET,
  placeNodes,
  type Point,
} from "../../../src/core/place-nodes.ts";
import { buildGraph } from "../../support/build-graph.ts";

const CENTER = { x: 1000, y: 500 };
const at = (x: number, y: number) => ({ x, y, pinned: false });
const distance = (a: Point | undefined, b: Point) =>
  a === undefined ? NaN : Math.hypot(a.x - b.x, a.y - b.y);

describe("placeNodes", () => {
  it("places only the missing nodes", () => {
    const graph = buildGraph({ n: 3 });
    const layout = new Map([[1, at(0, 0)]]);
    expect([...placeNodes(graph, layout, CENTER).keys()]).toEqual([0, 2]);
  });

  it("places a node near the average of its neighbors", () => {
    const graph = buildGraph({
      n: 3,
      // A repeated edge does not pull the average, and a self-loop is no neighbor.
      edges: [
        [0, 2],
        [2, 0],
        [1, 2],
        [2, 2],
      ],
    });
    const layout = new Map([
      [0, at(0, 0)],
      [1, at(100, 200)],
    ]);
    const p = placeNodes(graph, layout, CENTER).get(2);
    expect(distance(p, { x: 50, y: 100 })).toBeCloseTo(NEIGHBOR_OFFSET);
  });

  it("gives two new neighbors of one node different places", () => {
    const graph = buildGraph({
      n: 3,
      edges: [
        [0, 1],
        [0, 2],
      ],
    });
    const placed = placeNodes(graph, new Map([[0, at(0, 0)]]), CENTER);
    expect(
      distance(placed.get(1), placed.get(2) ?? { x: NaN, y: NaN }),
    ).toBeGreaterThan(10);
  });

  it("places a chain of new nodes near the node it hangs from", () => {
    const graph = buildGraph({
      n: 4,
      edges: [
        [2, 3],
        [1, 2],
        [0, 1],
      ],
    });
    const placed = placeNodes(graph, new Map([[0, at(0, 0)]]), CENTER);
    for (const id of [1, 2, 3]) {
      expect(distance(placed.get(id), { x: 0, y: 0 })).toBeLessThanOrEqual(
        NEIGHBOR_OFFSET * id + 1e-9,
      );
    }
  });

  it("places a node without neighbors near the center, never twice alike", () => {
    const first = placeNodes(buildGraph({ n: 1 }), new Map(), CENTER).get(0);
    const second = placeNodes(
      buildGraph({ n: 2 }),
      new Map([[0, at(0, 0)]]),
      CENTER,
    ).get(1);
    expect(distance(first, CENTER)).toBeLessThan(50);
    expect(distance(second, CENTER)).toBeLessThan(50);
    expect(second).not.toEqual(first);
  });
});
