import {
  type Force,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";
import type { Graph, NodeId } from "../../core/graph.ts";
import { nodeLabel } from "../../core/node-label.ts";
import type { Point } from "../../core/place-nodes.ts";
import { fitLabel } from "../canvas/style-choices.ts";

export const LINK_DISTANCE = 140;
const COLLISION_RADIUS = 34;
/** A node closer than this to the middle of an edge looks as if it were on it. */
export const CLEARANCE = 45;
/** Keeps separate components from drifting apart. */
const GRAVITY = 0.05;

/** In larger graphs, comparing every two nodes takes too long per frame. */
const MAX_STRESS_NODES = 400;
/** With more edges per node everything is close to everything, and stress only crowds. */
const MAX_STRESS_DENSITY = 3;
const MAX_CLEARANCE_PAIRS = 20_000;

// For the graphs without stress.
const REPULSION = -2000;
const REPULSION_REACH = 260;

/** Below this the layout has settled and stops (spec 3.2). */
export const ALPHA_MIN = 0.01;

export interface SimNode extends SimulationNodeDatum {
  readonly id: NodeId;
  x: number;
  y: number;
}

export type LayoutSimulation = Simulation<SimNode, undefined>;

/** Edges that have a length, as pairs of NodeIds. */
export const spans = (graph: Graph): (readonly [NodeId, NodeId])[] =>
  [...graph.edges.values()]
    .filter(({ u, v }) => u !== v)
    .map(({ u, v }) => [u, v]);

/**
 * Builds the d3 simulation of a graph. `held` nodes stay at their point. Time is driven by
 * the caller, through tick(). With `shapeOnly` nodes may pass through each other and
 * through edges, which lets a tangled drawing unfold.
 */
export function simulate(
  graph: Graph,
  positions: ReadonlyMap<NodeId, Point>,
  held: ReadonlyMap<NodeId, Point>,
  shapeOnly = false,
): LayoutSimulation {
  // NodeIds are 0..n−1 in order, so they are also indices into this list.
  const nodes = [...graph.nodes.keys()].map((id): SimNode => {
    const { x, y } = positions.get(id) ?? { x: 0, y: 0 };
    const hold = held.get(id);
    return {
      id,
      x,
      y,
      ...(hold === undefined ? {} : { fx: hold.x, fy: hold.y }),
    };
  });
  const edges = spans(graph);
  // Pulling towards the middle of the drawing, not a fixed point, keeps it in place.
  const middle = average(nodes);

  const simulation = forceSimulation<SimNode>(nodes)
    // d3's own timer is not used.
    .stop();

  const pullTo = ({ x, y }: Point): void => {
    simulation
      .force("x", forceX<SimNode>(x).strength(GRAVITY))
      .force("y", forceY<SimNode>(y).strength(GRAVITY));
  };
  if (
    nodes.length <= MAX_STRESS_NODES &&
    edges.length <= nodes.length * MAX_STRESS_DENSITY
  ) {
    const hops = hopDistances(nodes.length, edges);
    simulation.force("stress", stress(hops));
    if (hops.includes(Infinity)) pullTo(middle);
  } else {
    pullTo(middle);
    simulation
      .force(
        "link",
        forceLink<SimNode, SimulationLinkDatum<SimNode>>(
          edges.map(([source, target]) => ({ source, target })),
        ).distance(LINK_DISTANCE),
      )
      .force(
        "repulsion",
        forceManyBody<SimNode>()
          .strength(REPULSION)
          .distanceMax(REPULSION_REACH),
      );
  }
  if (shapeOnly) return simulation;
  simulation.force(
    "collision",
    forceCollide<SimNode>(({ id }) => {
      const node = graph.nodes.get(id) ?? { id };
      // Wide nodes keep the same distance from their ends (D64).
      return COLLISION_RADIUS + fitLabel(nodeLabel(graph, node)).extra;
    }),
  );
  if (nodes.length * edges.length <= MAX_CLEARANCE_PAIRS) {
    simulation.force("clearance", clearance(edges));
  }
  return simulation;
}

export function average(points: readonly Point[]): Point {
  const n = Math.max(1, points.length);
  return {
    x: points.reduce((sum, { x }) => sum + x, 0) / n,
    y: points.reduce((sum, { y }) => sum + y, 0) / n,
  };
}

/** Row by row, the number of edges between every two nodes; Infinity when not connected. */
function hopDistances(
  n: number,
  edges: readonly (readonly [NodeId, NodeId])[],
): Float64Array {
  const neighbors = Array.from({ length: n }, (): NodeId[] => []);
  for (const [u, v] of edges) {
    neighbors[u]?.push(v);
    neighbors[v]?.push(u);
  }
  const hops = new Float64Array(n * n).fill(Infinity);
  for (let from = 0; from < n; from++) {
    const row = hops.subarray(from * n, (from + 1) * n);
    row[from] = 0;
    const queue = [from];
    for (const u of queue) {
      for (const v of neighbors[u] ?? []) {
        if (row[v] !== Infinity) continue;
        row[v] = (row[u] ?? 0) + 1;
        queue.push(v);
      }
    }
  }
  return hops;
}

/**
 * Draws every two nodes as far apart as they are in the graph (stress majorization, as by
 * Gansner, Koren and North), so that paths come out straight and grids as grids. Nodes
 * that are not connected only keep a distance.
 */
function stress(hops: Float64Array): Force<SimNode, undefined> {
  let nodes: SimNode[] = [];
  const force = (alpha: number): void => {
    const n = nodes.length;
    const xs = new Float64Array(n);
    const ys = new Float64Array(n);
    const weights = new Float64Array(n);
    nodes.forEach((a, i) => {
      for (let j = i + 1; j < n; j++) {
        const b = nodes[j];
        if (b === undefined) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        // Not 0 for nodes in the same place, which collision moves apart.
        const distance = Math.hypot(dx, dy) || 1;
        let ideal = hops[i * n + j] ?? Infinity;
        if (ideal === Infinity) {
          if (distance > 2 * LINK_DISTANCE) continue;
          ideal = 2;
        }
        const weight = 1 / (ideal * ideal);
        const move = weight * (1 - (ideal * LINK_DISTANCE) / distance);
        xs[i] = (xs[i] ?? 0) + dx * move;
        ys[i] = (ys[i] ?? 0) + dy * move;
        xs[j] = (xs[j] ?? 0) - dx * move;
        ys[j] = (ys[j] ?? 0) - dy * move;
        weights[i] = (weights[i] ?? 0) + weight;
        weights[j] = (weights[j] ?? 0) + weight;
      }
    });
    nodes.forEach((node, i) => {
      const weight = weights[i] ?? 0;
      if (weight === 0) return;
      node.vx = (node.vx ?? 0) + ((xs[i] ?? 0) / weight) * alpha;
      node.vy = (node.vy ?? 0) + ((ys[i] ?? 0) / weight) * alpha;
    });
  };
  force.initialize = (all: SimNode[]) => {
    nodes = all;
  };
  return force;
}

/** Pushes nodes and edges that do not belong together apart. */
function clearance(
  edges: readonly (readonly [NodeId, NodeId])[],
): Force<SimNode, undefined> {
  let nodes: SimNode[] = [];
  const force = (alpha: number): void => {
    for (const [u, v] of edges) {
      const a = nodes[u];
      const b = nodes[v];
      if (a === undefined || b === undefined) continue;
      for (const node of nodes) {
        if (node === a || node === b) continue;
        const { x, y, at, distance } = nearestOnSpan(node, a, b);
        // Past an end, collision keeps the nodes apart.
        if (distance >= CLEARANCE || at <= 0 || at >= 1) continue;
        const push = ((CLEARANCE - distance) / (distance || 1)) * alpha;
        const px = (distance === 0 ? b.y - a.y : node.x - x) * push;
        const py = (distance === 0 ? a.x - b.x : node.y - y) * push;
        node.vx = (node.vx ?? 0) + px;
        node.vy = (node.vy ?? 0) + py;
        a.vx = (a.vx ?? 0) - px * (1 - at);
        a.vy = (a.vy ?? 0) - py * (1 - at);
        b.vx = (b.vx ?? 0) - px * at;
        b.vy = (b.vy ?? 0) - py * at;
      }
    }
  };
  force.initialize = (all: SimNode[]) => {
    nodes = all;
  };
  return force;
}

/** The nearest point of the line from `a` to `b`; `at` is 0 at `a` and 1 at `b`. */
export function nearestOnSpan(
  p: Point,
  a: Point,
  b: Point,
): Point & { readonly at: number; readonly distance: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const along = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy);
  const at = Math.min(1, Math.max(0, Number.isNaN(along) ? 0 : along));
  const x = a.x + at * dx;
  const y = a.y + at * dy;
  return { x, y, at, distance: Math.hypot(p.x - x, p.y - y) };
}
