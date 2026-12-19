import { describe, expect, it } from "vitest";
import type { Layout } from "../../../src/core/graph.ts";
import { DEFAULT_APPEARANCE } from "../../../src/share/appearance.ts";
import {
  type EdgeShape,
  edgeShapes,
  NODE_RADIUS,
} from "../../../src/ui/canvas/edge-geometry.ts";
import { fitLabel } from "../../../src/ui/canvas/style-choices.ts";
import { buildGraph, type GraphSpec } from "../../support/build-graph.ts";

const layoutOf = (...points: readonly (readonly [number, number])[]): Layout =>
  new Map(points.map(([x, y], id) => [id, { x, y, pinned: false }]));

/** Nodes 0 and 1 on a horizontal line, 200 apart. */
const PAIR = layoutOf([0, 0], [200, 0]);
const shapes = (spec: GraphSpec, layout = PAIR): EdgeShape[] =>
  edgeShapes(buildGraph(spec), layout);

const numbers = (path: string | undefined): number[] =>
  (path?.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
/** The height of a curve's middle between two points at height 0. */
const middleY = ({ line }: EdgeShape): number => {
  const [, y0 = 0, , cy = 0, , y1 = 0] = numbers(line);
  return line.includes("Q") ? y0 / 4 + cy / 2 + y1 / 4 : 0;
};

describe("edge shapes", () => {
  it("draws one edge as a straight line between the circles", () => {
    const [shape] = shapes({ n: 2, edges: [[0, 1]] });
    expect(shape?.line).toBe(
      `M${String(NODE_RADIUS)}.00 0.00L${String(200 - NODE_RADIUS)}.00 0.00`,
    );
    expect(shape?.arrow).toBeUndefined();
    expect(shape?.weight).toBeUndefined();
  });

  it("puts the arrow tip just outside the target, and the line behind it", () => {
    const [shape] = shapes({ n: 2, edges: [[1, 0]], directed: true });
    const [tipX = 0, tipY] = numbers(shape?.arrow);
    expect(tipX).toBeGreaterThan(NODE_RADIUS);
    expect(tipX).toBeLessThan(NODE_RADIUS + 4);
    expect(tipY).toBe(0);
    expect(numbers(shape?.line)[2]).toBeGreaterThan(tipX);
  });

  it("starts at larger circles and keeps the arrow clear of a thick border", () => {
    const [shape] = edgeShapes(
      buildGraph({ n: 2, edges: [[1, 0]], directed: true }),
      PAIR,
      { ...DEFAULT_APPEARANCE, nodeSize: 60, nodeBorder: 5, edgeWidth: 5 },
    );
    expect(numbers(shape?.line)[0]).toBe(170);
    const [tipX = 0, , baseX = 0, side = 0] = numbers(shape?.arrow);
    expect(tipX).toBeGreaterThan(30 + 5 / 2);
    expect(baseX).toBeGreaterThan(tipX);
    // Wider than half of a selected edge (7.5), so the head still shows.
    expect(Math.abs(side)).toBeGreaterThan(7.5 / 2 + 2);
  });

  it("separates u→v and v→u into two arcs, one on each side", () => {
    const [a, b] = shapes({
      n: 2,
      edges: [
        [0, 1],
        [1, 0],
      ],
      directed: true,
    }).map(middleY);
    expect(Math.sign(a ?? 0)).toBe(-Math.sign(b ?? 0));
    expect(Math.abs((a ?? 0) - (b ?? 0))).toBeGreaterThan(20);
  });

  it("separates parallel edges, with the middle one of three straight", () => {
    const edges = [
      [0, 1],
      [1, 0],
      [0, 1],
    ] as const;
    const result = shapes({ n: 2, edges });
    expect(result[1]?.line).toContain("L");
    expect(new Set(result.map((s) => Math.round(middleY(s)))).size).toBe(3);
  });

  it("keeps many parallel edges within reach", () => {
    const edges = Array.from({ length: 40 }, () => [0, 1] as const);
    const heights = shapes({ n: 2, edges }).map(middleY);
    expect(Math.max(...heights.map(Math.abs))).toBeLessThan(125);
  });

  it("draws self-loops outside the node, each larger than the last", () => {
    const result = shapes({
      n: 1,
      edges: [
        [0, 0, 1],
        [0, 0, 2],
      ],
      weighted: true,
    });
    const reach = result.map(({ weight }) =>
      Math.hypot(weight?.center.x ?? 0, weight?.center.y ?? 0),
    );
    expect(reach[0]).toBeGreaterThan(NODE_RADIUS * 2);
    expect(reach[1]).toBeGreaterThan((reach[0] ?? 0) + 20);
  });

  it("puts a weight beside its line, wide enough for its text", () => {
    const [short, long] = shapes({
      n: 2,
      edges: [
        [0, 1, 7],
        [0, 1, -1234.5678],
      ],
      weighted: true,
    });
    expect(short?.weight?.text).toBe("7");
    expect(long?.weight?.text).toBe("-1234.5678");
    expect(long?.weight?.width).toBeGreaterThan(short?.weight?.width ?? 0);

    const [single] = shapes({ n: 2, edges: [[0, 1, 7]], weighted: true });
    const pill = single?.weight;
    expect(pill?.center.x).toBe(100);
    expect((pill?.center.y ?? 0) + (pill?.height ?? 0) / 2).toBeLessThan(0);
  });

  it("does not show hidden weights of an unweighted graph (D20)", () => {
    expect(shapes({ n: 2, edges: [[0, 1, 7]] })[0]?.weight).toBeUndefined();
  });

  it("skips edges of nodes that are not placed", () => {
    const edges = [
      [0, 1],
      [1, 2],
    ] as const;
    expect(shapes({ n: 3, edges }).map(({ id }) => id)).toEqual([0]);
  });
});

it("ends at the border of a node widened for a long name (D64)", () => {
  const graph = buildGraph({ n: 2, edges: [[0, 1]] });
  const nodes = new Map(graph.nodes).set(0, { id: 0, label: "Hanoi Station" });
  const startOf = (layout: Layout) => {
    const [shape] = edgeShapes({ ...graph, nodes }, layout);
    const [x = 0, y = 0] = numbers(shape?.line);
    return { x, y };
  };
  const { extra } = fitLabel("Hanoi Station");
  const side = startOf(layoutOf([0, 0], [200, 0]));
  expect(side.x).toBeCloseTo(NODE_RADIUS + extra, 1);
  expect(side.y).toBe(0);
  expect(startOf(layoutOf([0, 0], [0, 200]))).toEqual({ x: 0, y: NODE_RADIUS });
  // On the round end: as far from its middle as the radius.
  const end = startOf(layoutOf([0, 0], [200, 30]));
  expect(Math.hypot(end.x - extra, end.y)).toBeCloseTo(NODE_RADIUS, 1);
});
