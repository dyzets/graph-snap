import type {
  EdgeId,
  Graph,
  GraphEdge,
  Layout,
  NodeId,
} from "../../core/graph.ts";
import { nodeLabel } from "../../core/node-label.ts";
import type { Point } from "../../core/place-nodes.ts";
import { type Appearance, DEFAULT_APPEARANCE } from "../../share/appearance.ts";
import { fitLabel } from "./style-choices.ts";

/** At the default node size. */
export const NODE_RADIUS = DEFAULT_APPEARANCE.nodeSize / 2;

/** What the shapes depend on besides the graph (D62). */
interface Sizes {
  readonly radius: number;
  /** Between the circle and the arrow tip, so the node's border does not cover it. */
  readonly arrowGap: number;
  readonly arrowLength: number;
  readonly arrowHalfWidth: number;
}

/** The arrowhead grows with the line, or a thick line would hide it. */
const sizesOf = ({ nodeSize, nodeBorder, edgeWidth }: Appearance): Sizes => {
  const extra = Math.max(0, edgeWidth - DEFAULT_APPEARANCE.edgeWidth);
  return {
    radius: nodeSize / 2,
    arrowGap: Math.max(2, nodeBorder / 2 + 1),
    arrowLength: 11 + 2 * extra,
    arrowHalfWidth: 5 + extra,
  };
};

/** From the middle of a node to its border; a wide node is a box with round ends (D64). */
function reachOf({ radius }: Sizes, extra: number, { x, y }: Point): number {
  if (extra === 0) return radius;
  const flat = radius / Math.abs(y);
  if (Math.abs(flat * x) <= extra) return flat;
  return extra * Math.abs(x) + Math.sqrt(radius ** 2 - (extra * y) ** 2);
}

/** Between neighboring parallel edges, enough for a weight to fit. */
const PARALLEL_SPACING = 36;
/**
 * Limit for the outermost parallel edges; many edges move closer together. The curves
 * start at the circles, not the centers, so they reach up to half a radius further.
 */
const MAX_BULGE = 110;

const PILL_HEIGHT = 20;
const PILL_MIN_WIDTH = 28;
const PILL_PADDING = 12;
/** One character of JetBrains Mono at 13 px. */
const CHAR_WIDTH = 7.8;

/** Up and to the right, clear of the distance shown above a node while a run plays. */
const LOOP_ANGLE = -Math.PI / 4;
const LOOP_HALF_OPENING = 0.4;
const LOOP_SIZE = 44;
const LOOP_STEP = 54;

export interface WeightPill {
  readonly text: string;
  readonly center: Point;
  readonly width: number;
  readonly height: number;
}

export interface EdgeShape {
  readonly id: EdgeId;
  /** SVG path data. */
  readonly line: string;
  /** SVG path data of the arrowhead; directed graphs only. */
  readonly arrow: string | undefined;
  /** Weighted graphs only. */
  readonly weight: WeightPill | undefined;
}

const add = (a: Point, b: Point, scale = 1): Point => ({
  x: a.x + b.x * scale,
  y: a.y + b.y * scale,
});

/** The direction from a to b; any direction when the points coincide. */
function direction(a: Point, b: Point): Point {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  return length === 0
    ? { x: 1, y: 0 }
    : { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
}

const polar = (angle: number): Point => ({
  x: Math.cos(angle),
  y: Math.sin(angle),
});

const at = ({ x, y }: Point): string => `${x.toFixed(2)} ${y.toFixed(2)}`;

/**
 * Shapes of all edges whose two nodes are placed, in edge order. Edges between the same two
 * nodes, in either direction, are spread into separate arcs (spec 3.2).
 */
export function edgeShapes(
  graph: Graph,
  layout: Layout,
  appearance: Appearance = DEFAULT_APPEARANCE,
): EdgeShape[] {
  const sizes = sizesOf(appearance);
  const extras = new Map<NodeId, number>();
  for (const node of graph.nodes.values()) {
    const { extra } = fitLabel(nodeLabel(graph, node), appearance);
    if (extra > 0) extras.set(node.id, extra);
  }
  const groups = new Map<string, EdgeId[]>();
  for (const { id, u, v } of graph.edges.values()) {
    const key = `${String(Math.min(u, v))} ${String(Math.max(u, v))}`;
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [id]);
    else group.push(id);
  }
  const place = new Map<EdgeId, readonly [index: number, count: number]>();
  for (const group of groups.values()) {
    group.forEach((id, index) => place.set(id, [index, group.length]));
  }

  const shapes: EdgeShape[] = [];
  for (const edge of graph.edges.values()) {
    const from = layout.get(edge.u);
    const to = layout.get(edge.v);
    if (from === undefined || to === undefined) continue;
    const extraU = extras.get(edge.u) ?? 0;
    const extraV = extras.get(edge.v) ?? 0;
    const [index, count] = place.get(edge.id) ?? [0, 1];
    const text =
      graph.weighted && edge.w !== undefined ? String(edge.w) : undefined;
    shapes.push(
      edge.u === edge.v
        ? loop(
            edge,
            { x: from.x + extraU, y: from.y },
            index,
            graph.directed,
            text,
            sizes,
          )
        : arc(
            edge,
            from,
            to,
            bulge(edge, index, count),
            graph.directed,
            text,
            sizes,
            [extraU, extraV],
          ),
    );
  }
  return shapes;
}

/** Signed distance of the arc from the straight line, seen from u to v. */
function bulge({ u, v }: GraphEdge, index: number, count: number): number {
  if (count === 1) return 0;
  const spacing = Math.min(PARALLEL_SPACING, (2 * MAX_BULGE) / (count - 1));
  const offset = (index - (count - 1) / 2) * spacing;
  // "Left" is the other side when the edge runs the other way.
  return u < v ? offset : -offset;
}

function arc(
  { id }: GraphEdge,
  from: Point,
  to: Point,
  offset: number,
  directed: boolean,
  text: string | undefined,
  sizes: Sizes,
  /** Of the nodes at the two ends. */
  [extraU, extraV]: readonly [number, number],
): EdgeShape {
  const { arrowGap, arrowLength } = sizes;
  const along = direction(from, to);
  const normal = { x: -along.y, y: along.x };
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  // A quadratic curve gets half as far from its chord as its control point.
  const control = add(middle, normal, 2 * offset);

  const out = direction(from, control);
  const start = add(from, out, reachOf(sizes, extraU, out));
  const back = direction(to, control);
  const end = add(
    to,
    back,
    reachOf(sizes, extraV, back) + (directed ? arrowGap : 0),
  );
  const lineEnd = directed ? add(end, back, arrowLength - 1) : end;

  // 1/4 of each end and 1/2 of the control point. The arrow counts as part of the line.
  const curveMiddle =
    offset === 0
      ? middle
      : {
          x: (start.x + 2 * control.x + end.x) / 4,
          y: (start.y + 2 * control.y + end.y) / 4,
        };
  // Away from the bulge's inside; above a straight line.
  const outward = offset > 0 || (offset === 0 && normal.y < 0) ? 1 : -1;
  return {
    id,
    line:
      offset === 0
        ? `M${at(start)}L${at(lineEnd)}`
        : `M${at(start)}Q${at(control)} ${at(lineEnd)}`,
    arrow: directed ? arrowhead(end, back, sizes) : undefined,
    weight: pill(text, curveMiddle, {
      x: normal.x * outward,
      y: normal.y * outward,
    }),
  };
}

function loop(
  { id }: GraphEdge,
  node: Point,
  index: number,
  directed: boolean,
  text: string | undefined,
  sizes: Sizes,
): EdgeShape {
  const { radius, arrowGap, arrowLength } = sizes;
  const reach = radius + LOOP_SIZE + index * LOOP_STEP;
  const out = polar(LOOP_ANGLE - LOOP_HALF_OPENING);
  const back = polar(LOOP_ANGLE + LOOP_HALF_OPENING);
  const start = add(node, out, radius);
  const end = add(node, back, radius + (directed ? arrowGap : 0));
  const lineEnd = directed ? add(end, back, arrowLength - 1) : end;
  const top = polar(LOOP_ANGLE);
  // The middle of a cubic curve: 1/8 of each end, 3/8 of each control point.
  const apex = Math.cos(LOOP_HALF_OPENING) * (0.25 * radius + 0.75 * reach);
  return {
    id,
    line: `M${at(start)}C${at(add(node, out, reach))} ${at(add(node, back, reach))} ${at(lineEnd)}`,
    arrow: directed ? arrowhead(end, back, sizes) : undefined,
    weight: pill(text, add(node, top, apex), top),
  };
}

/** A triangle with its tip at `tip`; `back` points away from the node. */
function arrowhead(
  tip: Point,
  back: Point,
  { arrowLength, arrowHalfWidth }: Sizes,
): string {
  const base = add(tip, back, arrowLength);
  const side = { x: -back.y, y: back.x };
  return `M${at(tip)}L${at(add(base, side, arrowHalfWidth))}L${at(add(base, side, -arrowHalfWidth))}Z`;
}

/** Puts the weight beside the line, just far enough not to touch it. */
function pill(
  text: string | undefined,
  onLine: Point,
  outward: Point,
): WeightPill | undefined {
  if (text === undefined) return undefined;
  const width = Math.max(
    PILL_MIN_WIDTH,
    text.length * CHAR_WIDTH + PILL_PADDING,
  );
  const distance =
    (Math.abs(outward.x) * width + Math.abs(outward.y) * PILL_HEIGHT) / 2 + 2;
  return {
    text,
    center: add(onLine, outward, distance),
    width,
    height: PILL_HEIGHT,
  };
}
