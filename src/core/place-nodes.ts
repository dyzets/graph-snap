import type { Graph, Layout, NodeId } from "./graph.ts";

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Distance from a new node to the average of its neighbors. */
export const NEIGHBOR_OFFSET = 40;
/** Spacing of nodes that have nothing to be placed next to. */
const SPIRAL_STEP = 50;
// Turning by the golden angle per node spreads the nodes evenly, whatever their number.
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const around = (center: Point, id: NodeId, radius: number): Point => ({
  x: center.x + radius * Math.cos(id * GOLDEN_ANGLE),
  y: center.y + radius * Math.sin(id * GOLDEN_ANGLE),
});

/**
 * Starting positions for the nodes missing from the layout (spec 3.1): next to their
 * neighbors, or around `center`. New nodes connected only to other new nodes follow them,
 * so a chain typed onto a node starts out near that node.
 */
export function placeNodes(
  graph: Graph,
  layout: Layout,
  center: Point,
): ReadonlyMap<NodeId, Point> {
  const placed = new Map<NodeId, Point>();
  const missing = [...graph.nodes.keys()].filter((id) => !layout.has(id));
  if (missing.length === 0) return placed;

  const neighbors = new Map<NodeId, Set<NodeId>>(
    missing.map((id) => [id, new Set()]),
  );
  for (const { u, v } of graph.edges.values()) {
    if (u === v) continue;
    neighbors.get(u)?.add(v);
    neighbors.get(v)?.add(u);
  }
  const position = (id: NodeId): Point | undefined =>
    layout.get(id) ?? placed.get(id);

  // One ring at a time: a ring only looks at earlier rings, so node order has no effect.
  let ring = missing;
  while (ring.length > 0) {
    const found = new Map<NodeId, Point>();
    for (const id of ring) {
      if (placed.has(id)) continue;
      const near = [...(neighbors.get(id) ?? [])]
        .map(position)
        .filter((p) => p !== undefined);
      if (near.length === 0) continue;
      const average = {
        x: near.reduce((sum, p) => sum + p.x, 0) / near.length,
        y: near.reduce((sum, p) => sum + p.y, 0) / near.length,
      };
      found.set(id, around(average, id, NEIGHBOR_OFFSET));
    }
    for (const [id, p] of found) placed.set(id, p);
    const next = new Set<NodeId>();
    for (const id of found.keys()) {
      for (const other of neighbors.get(id) ?? []) {
        if (position(other) === undefined) next.add(other);
      }
    }
    ring = [...next];
  }

  missing
    .filter((id) => !placed.has(id))
    .forEach((id, k) => {
      placed.set(id, around(center, id, SPIRAL_STEP * Math.sqrt(k + 0.5)));
    });
  return placed;
}
