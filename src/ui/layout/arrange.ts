import type { Graph, NodeId } from "../../core/graph.ts";
import type { Point } from "../../core/place-nodes.ts";
import {
  ALPHA_MIN,
  average,
  CLEARANCE,
  type LayoutSimulation,
  LINK_DISTANCE,
  nearestOnSpan,
  simulate,
  spans,
} from "./forces.ts";

export type Positions = ReadonlyMap<NodeId, Point>;

/** Limits on the work for one arrangement. */
const MAX_TRIES = 24;
const MAX_WORK = 300_000;
/** Larger graphs would keep the user waiting. */
export const canArrange = (graph: Graph): boolean =>
  graph.nodes.size * (graph.nodes.size + graph.edges.size) <= MAX_WORK;
/** Tries made even when there is nothing left to improve but the length of the edges. */
const MIN_TRIES = 6;

const FULL_ALPHA = 1;
const LIGHT_ALPHA = 0.3;

/** Stops often, so that the page can draw a frame in the meantime. */
export type Search = Generator<undefined, Positions>;

/**
 * Finds clear positions for the nodes that are not pinned: lets the forces settle from
 * several starting points and keeps the result with the fewest crossings and nodes on
 * edges. The same input gives the same result.
 */
export function* arrange(
  graph: Graph,
  current: Positions,
  pinned: Positions,
): Search {
  const n = graph.nodes.size;
  const m = graph.edges.size;
  const tries = Math.min(MAX_TRIES, Math.ceil(MAX_WORK / (n * (n + m) + 1)));
  const random = randomFrom(n * 31 + m);
  const middle = average([...current.values()]);

  let best = yield* settle(
    graph,
    yield* unfold(graph, current, pinned),
    pinned,
  );
  let least = score(graph, best);
  for (let k = 1; k < tries; k++) {
    if (k >= MIN_TRIES && least < 1) break;
    const start =
      k === 1 ? asTree(graph, middle) : scatter(graph, middle, random);
    const found = yield* settle(
      graph,
      yield* unfold(graph, start, pinned),
      pinned,
    );
    const its = score(graph, found);
    // A hair better is not worth another drawing.
    if (its < least - 0.01) [best, least] = [found, its];
  }
  return pinned.size > 0 ? best : turn(best, middle);
}

/**
 * For a changed graph: what the drawing settles to from where it is, or a new arrangement
 * when that is much clearer. So the drawing does not jump at every change.
 */
export function* adjust(
  graph: Graph,
  current: Positions,
  pinned: Positions,
): Search {
  const kept = yield* settle(graph, current, pinned);
  const before = problems(graph, kept);
  if (before === 0) return kept;
  const fresh = yield* arrange(graph, current, pinned);
  return problems(graph, fresh) < before * 0.7 ? fresh : kept;
}

/** Finds the overall shape; nodes may end up on edges. */
const unfold = (graph: Graph, start: Positions, pinned: Positions): Search =>
  finish(simulate(graph, start, pinned, true).alpha(FULL_ALPHA));

/** Makes room around nodes, as the live layout does. */
const settle = (graph: Graph, start: Positions, pinned: Positions): Search =>
  finish(simulate(graph, start, pinned).alpha(LIGHT_ALPHA));

function* finish(simulation: LayoutSimulation): Search {
  while (simulation.alpha() >= ALPHA_MIN) {
    simulation.tick();
    yield;
  }
  return new Map(simulation.nodes().map(({ id, x, y }) => [id, { x, y }]));
}

/** Random places in a disc. */
function scatter(graph: Graph, middle: Point, random: () => number): Positions {
  const radius = LINK_DISTANCE * Math.sqrt(graph.nodes.size);
  const start = new Map<NodeId, Point>();
  for (const id of graph.nodes.keys()) {
    const angle = random() * 2 * Math.PI;
    const r = radius * Math.sqrt(random());
    start.set(id, {
      x: middle.x + r * Math.cos(angle),
      y: middle.y + r * Math.sin(angle),
    });
  }
  return start;
}

/**
 * Rings around the node with the most neighbors, every branch in its own sector: a tree
 * starts without crossings. Other components get sectors of their own.
 */
function asTree(graph: Graph, middle: Point): Positions {
  const neighbors = new Map<NodeId, NodeId[]>(
    [...graph.nodes.keys()].map((id) => [id, []]),
  );
  for (const [u, v] of spans(graph)) {
    neighbors.get(u)?.push(v);
    neighbors.get(v)?.push(u);
  }
  const byDegree = [...neighbors].sort(
    ([a, x], [b, y]) => y.length - x.length || a - b,
  );
  const children = new Map<NodeId, NodeId[]>();
  const roots: NodeId[] = [];
  const order: NodeId[] = [];
  for (const [root] of byDegree) {
    if (children.has(root)) continue;
    roots.push(root);
    children.set(root, []);
    const queue = [root];
    for (const u of queue) {
      order.push(u);
      for (const v of neighbors.get(u) ?? []) {
        if (children.has(v)) continue;
        children.set(v, []);
        children.get(u)?.push(v);
        queue.push(v);
      }
    }
  }
  const leaves = new Map<NodeId, number>();
  for (const u of order.reverse()) {
    const below = children.get(u) ?? [];
    leaves.set(
      u,
      Math.max(
        1,
        below.reduce((sum, v) => sum + (leaves.get(v) ?? 1), 0),
      ),
    );
  }

  const start = new Map<NodeId, Point>();
  // The only root sits in the middle; several share the first ring.
  const stack = [
    { ids: roots, from: 0, to: 2 * Math.PI, ring: roots.length > 1 ? 1 : 0 },
  ];
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    const { ids, from, to, ring } = next;
    const all = ids.reduce((sum, v) => sum + (leaves.get(v) ?? 1), 0);
    let angle = from;
    for (const id of ids) {
      const end = angle + ((to - from) * (leaves.get(id) ?? 1)) / all;
      const at = (angle + end) / 2;
      start.set(id, {
        x: middle.x + ring * LINK_DISTANCE * Math.cos(at),
        y: middle.y + ring * LINK_DISTANCE * Math.sin(at),
      });
      const below = children.get(id) ?? [];
      stack.push({ ids: below, from: angle, to: end, ring: ring + 1 });
      angle = end;
    }
  }
  return start;
}

/** What makes a drawing hard to read: edges that cross, and nodes on foreign edges. */
export function problems(graph: Graph, positions: Positions): number {
  const lines = spans(graph).flatMap(([u, v]) => {
    const a = positions.get(u);
    const b = positions.get(v);
    return a === undefined || b === undefined ? [] : [{ u, v, a, b }];
  });
  let count = 0;
  lines.forEach((one, i) => {
    for (let j = i + 1; j < lines.length; j++) {
      const other = lines[j];
      if (other === undefined) continue;
      if (one.u === other.u || one.u === other.v) continue;
      if (one.v === other.u || one.v === other.v) continue;
      if (cross(one.a, one.b, other.a, other.b)) count++;
    }
    for (const [id, p] of positions) {
      if (id === one.u || id === one.v) continue;
      const { distance } = nearestOnSpan(p, one.a, one.b);
      if (distance < CLEARANCE / 2) count += 2;
    }
  });
  return count;
}

/** Problems first; of two drawings with as many, the one with more even edges. */
function score(graph: Graph, positions: Positions): number {
  const errors = spans(graph).map(([u, v]) => {
    const a = positions.get(u);
    const b = positions.get(v);
    if (a === undefined || b === undefined) return 0;
    return (Math.hypot(a.x - b.x, a.y - b.y) / LINK_DISTANCE - 1) ** 2;
  });
  const uneven =
    errors.reduce((sum, error) => sum + error, 0) / Math.max(1, errors.length);
  return problems(graph, positions) + Math.min(0.99, uneven);
}

const side = (a: Point, b: Point, p: Point): number =>
  (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

const cross = (a: Point, b: Point, c: Point, d: Point): boolean =>
  side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

const TURN_STEPS = 36;

/**
 * Turns a drawing so that it fills the smallest upright box, wider than high, with the
 * first node on the left and above: paths lie flat and grids stand straight.
 */
function turn(positions: Positions, middle: Point): Positions {
  const turned = (angle: number): Map<NodeId, Point> => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return new Map(
      [...positions].map(([id, { x, y }]) => [
        id,
        { x: x * cos - y * sin, y: x * sin + y * cos },
      ]),
    );
  };
  let best = turned(0);
  let bestBox = boxOf(best);
  for (let k = 1; k < 2 * TURN_STEPS; k++) {
    const candidate = turned((k * Math.PI) / 2 / TURN_STEPS);
    const box = boxOf(candidate);
    if (box.width < box.height - 1) continue;
    const better =
      bestBox.width < bestBox.height - 1 ||
      box.width * box.height < bestBox.width * bestBox.height - 1;
    if (better) [best, bestBox] = [candidate, box];
  }
  const first = best.get(0) ?? bestBox;
  const flipX = first.x > bestBox.x + 1 ? -1 : 1;
  const flipY = first.y > bestBox.y + 1 ? -1 : 1;
  return new Map(
    [...best].map(([id, { x, y }]) => [
      id,
      {
        x: middle.x + (x - bestBox.x) * flipX,
        y: middle.y + (y - bestBox.y) * flipY,
      },
    ]),
  );
}

/** The middle and the size of the box around all points, with room for the circles. */
function boxOf(positions: Positions) {
  const xs = [...positions.values()].map(({ x }) => x);
  const ys = [...positions.values()].map(({ y }) => y);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    width: right - left + LINK_DISTANCE,
    height: bottom - top + LINK_DISTANCE,
  };
}

/** Mulberry32. Seeded, because the same graph must always look the same. */
function randomFrom(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
