import { describe, expect, it } from "vitest";
import type { Graph } from "../../../src/core/graph.ts";
import { placeNodes } from "../../../src/core/place-nodes.ts";
import {
  arrange,
  type Positions,
  problems,
  type Search,
} from "../../../src/ui/layout/arrange.ts";
import { buildGraph, type EdgeSpec } from "../../support/build-graph.ts";

const NONE: Positions = new Map();
const start = (graph: Graph): Positions =>
  placeNodes(graph, new Map(), { x: 0, y: 0 });

function finish(search: Search): Positions {
  for (;;) {
    const result = search.next();
    if (result.done === true) return result.value;
  }
}

const at = (positions: Positions, id: number) => {
  const point = positions.get(id);
  if (point === undefined) throw new Error(`no node ${String(id)}`);
  return point;
};

const grid = (width: number, height: number): EdgeSpec[] =>
  Array.from({ length: width * height }, (_, i): EdgeSpec[] => [
    ...((i + 1) % width === 0 ? [] : [[i, i + 1] as const]),
    ...(i + width < width * height ? [[i, i + width] as const] : []),
  ]).flat();

const tree = (n: number, children: number): EdgeSpec[] =>
  Array.from({ length: n - 1 }, (_, i): EdgeSpec => [
    Math.floor(i / children),
    i + 1,
  ]);

// All of these can be drawn without a crossing.
const CLEAR: Record<string, Graph> = {
  sample: buildGraph({
    n: 6,
    edges: [
      [0, 1],
      [0, 2],
      [0, 5],
      [1, 2],
      [1, 3],
      [2, 3],
      [2, 5],
      [3, 4],
      [4, 5],
    ],
  }),
  path: buildGraph({ n: 10, edges: tree(10, 1) }),
  cycle: buildGraph({ n: 12, edges: [...tree(12, 1), [11, 0]] }),
  star: buildGraph({ n: 12, edges: tree(12, 11) }),
  "binary tree": buildGraph({ n: 31, edges: tree(31, 2) }),
  grid: buildGraph({ n: 25, edges: grid(5, 5) }),
  "separate parts": buildGraph({
    n: 9,
    edges: [
      [0, 1],
      [1, 2],
      [2, 0],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 3],
    ],
  }),
  "self-loops and parallel edges": buildGraph({
    n: 3,
    edges: [
      [0, 0],
      [0, 1],
      [0, 1],
      [1, 2],
      [2, 0],
    ],
  }),
};

describe("arrange", () => {
  it.each(Object.entries(CLEAR))(
    "draws %s without crossings or nodes on edges",
    (_, graph) => {
      const positions = finish(arrange(graph, start(graph), NONE));
      expect(positions.size).toBe(graph.nodes.size);
      expect(problems(graph, positions)).toBe(0);
      const points = [...positions.values()];
      const closest = Math.min(
        ...points.flatMap((a, i) =>
          points.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)),
        ),
      );
      expect(closest).toBeGreaterThan(60);
    },
  );

  it("lays a path flat, from left to right", () => {
    const graph = buildGraph({ n: 4, edges: tree(4, 1) });
    const positions = finish(arrange(graph, start(graph), NONE));
    const xs = [0, 1, 2, 3].map((id) => at(positions, id).x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    const ys = [...positions.values()].map(({ y }) => y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(60);
  });

  it("gives the same result for the same input", () => {
    const graph = buildGraph({ n: 25, edges: grid(5, 5) });
    expect(finish(arrange(graph, start(graph), NONE))).toEqual(
      finish(arrange(graph, start(graph), NONE)),
    );
  });

  it("keeps pinned nodes in place and arranges the others around them", () => {
    const graph = buildGraph({ n: 12, edges: grid(4, 3) });
    const pinned: Positions = new Map([
      [0, { x: 0, y: 0 }],
      [11, { x: 420, y: 280 }],
    ]);
    const positions = finish(
      arrange(graph, new Map([...start(graph), ...pinned]), pinned),
    );
    expect(at(positions, 0)).toEqual({ x: 0, y: 0 });
    expect(at(positions, 11)).toEqual({ x: 420, y: 280 });
    expect(problems(graph, positions)).toBe(0);
  });

  it("works for one node, and for nodes all in the same place", () => {
    const one = buildGraph({ n: 1 });
    expect(finish(arrange(one, start(one), NONE)).size).toBe(1);
    const graph = buildGraph({ n: 4, edges: tree(4, 1) });
    const same = new Map([0, 1, 2, 3].map((id) => [id, { x: 5, y: 5 }]));
    const positions = finish(arrange(graph, same, NONE));
    expect(problems(graph, positions)).toBe(0);
    expect(
      [...positions.values()].every(
        ({ x, y }) => Number.isFinite(x) && Number.isFinite(y),
      ),
    ).toBe(true);
  });
});

describe("problems", () => {
  const graph = buildGraph({
    n: 4,
    edges: [
      [0, 1],
      [2, 3],
    ],
  });
  const place = (...points: [number, number][]): Positions =>
    new Map(points.map(([x, y], id) => [id, { x, y }]));

  it("counts crossings, and nodes on foreign edges twice", () => {
    const apart = place([0, 0], [200, 0], [0, 100], [200, 100]);
    expect(problems(graph, apart)).toBe(0);
    const crossing = place([0, 0], [200, 200], [200, 0], [0, 200]);
    expect(problems(graph, crossing)).toBe(1);
    const onEdge = place([0, 0], [200, 0], [100, 5], [100, 200]);
    expect(problems(graph, onEdge)).toBe(2);
  });
});
