import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";
import type { EditorState, Graph, NodeId } from "../../core/graph.ts";
import { placeNodes, type Point } from "../../core/place-nodes.ts";
import type { EditorStore } from "../../store/editor-store.ts";

/** Below this the layout has settled and stops (spec 3.2). */
const ALPHA_MIN = 0.01;
const FULL_ALPHA = 1;
/** For small changes: makes room without rearranging the drawing. */
const LIGHT_ALPHA = 0.3;
/** A new graph settles in about 70 frames instead of 200. */
const TICKS_PER_FRAME = 3;

const LINK_DISTANCE = 130;
const REPULSION = -2000;
/** Without a limit, separate components and large graphs end up far too spread out. */
const REPULSION_REACH = 260;
const COLLISION_RADIUS = 28;
/** Keeps separate components from drifting apart. */
const GRAVITY = 0.05;

export interface ForceLayoutOptions {
  /** Where nodes without neighbors appear: the middle of the visible canvas. */
  readonly viewCenter?: () => Point;
  /** Replaceable in tests, which run without a browser. */
  readonly requestFrame?: (callback: () => void) => number;
  readonly cancelFrame?: (handle: number) => void;
}

export interface ForceLayout {
  /** The Re-layout button. Pinned nodes stay put. */
  relayout(): void;
  /** Holds a node at a point while it is dragged; the others make room. */
  dragTo(id: NodeId, point: Point): void;
  /** Call after dispatching the drag's MoveNodes. */
  endDrag(): void;
  dispose(): void;
}

interface SimNode extends SimulationNodeDatum {
  readonly id: NodeId;
  x: number;
  y: number;
}

/**
 * Places new nodes and runs d3-force whenever the structure changes. Positions go straight
 * to the store, once per frame, without commands or history (D17).
 */
export function startForceLayout(
  store: EditorStore,
  {
    viewCenter = () => ({ x: 0, y: 0 }),
    requestFrame = (callback) => requestAnimationFrame(callback),
    cancelFrame = (handle) => {
      cancelAnimationFrame(handle);
    },
  }: ForceLayoutOptions = {},
): ForceLayout {
  const links = forceLink<SimNode, SimulationLinkDatum<SimNode>>().distance(
    LINK_DISTANCE,
  );
  const pullX = forceX<SimNode>().strength(GRAVITY);
  const pullY = forceY<SimNode>().strength(GRAVITY);
  // d3's own timer is stopped: frames are driven here, to write once per frame.
  const simulation = forceSimulation<SimNode>()
    .stop()
    .alpha(0)
    .force("link", links)
    .force(
      "repulsion",
      forceManyBody<SimNode>().strength(REPULSION).distanceMax(REPULSION_REACH),
    )
    .force("collision", forceCollide<SimNode>(COLLISION_RADIUS))
    .force("x", pullX)
    .force("y", pullY);

  let seen: EditorState | undefined;
  let writing = false;
  let frame: number | undefined;
  let drag: { readonly id: NodeId; readonly point: Point } | undefined;

  const write = (positions: ReadonlyMap<NodeId, Point>): void => {
    writing = true;
    store.getState().updateLayout(positions);
    writing = false;
    seen = store.getState().editor;
  };

  /** Copies positions and pins from the store into d3. */
  const load = ({ graph, layout }: EditorState): void => {
    const nodes: SimNode[] = [];
    for (const id of graph.nodes.keys()) {
      const { x, y, pinned } = layout.get(id) ?? { x: 0, y: 0, pinned: false };
      const held = drag?.id === id ? drag.point : pinned ? { x, y } : undefined;
      nodes.push({
        id,
        x,
        y,
        ...(held === undefined ? {} : { fx: held.x, fy: held.y }),
      });
    }
    simulation.nodes(nodes);
    // NodeIds are 0..n−1 in order, so they are also d3's default link indices.
    links.links(
      [...graph.edges.values()]
        .filter(({ u, v }) => u !== v)
        .map(({ u, v }) => ({ source: u, target: v })),
    );
  };

  const step = (): void => {
    frame = undefined;
    simulation.tick(TICKS_PER_FRAME);
    write(new Map(simulation.nodes().map(({ id, x, y }) => [id, { x, y }])));
    if (drag === undefined && simulation.alpha() < ALPHA_MIN) {
      store.getState().setLayoutRunning(false);
    } else {
      // A listener may have started a frame already, by changing the graph.
      frame ??= requestFrame(step);
    }
  };

  const run = (alpha: number): void => {
    const nodes = simulation.nodes();
    if (nodes.length === 0) return;
    // Pulling towards the middle of the drawing, not a fixed point, keeps it in place.
    pullX.x(nodes.reduce((sum, { x }) => sum + x, 0) / nodes.length);
    pullY.y(nodes.reduce((sum, { y }) => sum + y, 0) / nodes.length);
    simulation.alpha(Math.max(simulation.alpha(), alpha));
    store.getState().setLayoutRunning(true);
    frame ??= requestFrame(step);
  };

  const halt = (): void => {
    if (frame !== undefined) cancelFrame(frame);
    frame = undefined;
    simulation.alpha(0);
    store.getState().setLayoutRunning(false);
  };

  const sync = (): void => {
    const { editor } = store.getState();
    const before = seen;
    if (writing || editor === before) return;
    seen = editor;

    const sameNodes =
      before !== undefined &&
      before.graph.nodes.size === editor.graph.nodes.size;
    const sameEdges =
      before !== undefined && hasSameEdges(before.graph, editor.graph);
    const sameStructure = sameNodes && sameEdges;
    if (sameStructure && editor.layout === before.layout) return;
    if (!sameStructure && drag !== undefined) {
      // The dragged node may be gone, or have another id.
      drag = undefined;
      simulation.alphaTarget(0);
    }

    const placed = placeNodes(editor.graph, editor.layout, viewCenter());
    if (placed.size > 0) write(placed);
    const current = store.getState().editor;
    load(current);

    if (current.graph.nodes.size === 0) halt();
    else if (placed.size === current.graph.nodes.size) run(FULL_ALPHA);
    // A saved graph opens exactly as it was left, and a node added by double-click stays
    // where it was put: alone, it changes nothing for the others.
    else if (placed.size > 0 || (before !== undefined && !sameEdges)) {
      run(LIGHT_ALPHA);
    }
  };

  const unsubscribe = store.subscribe(sync);
  sync();

  return {
    relayout: () => {
      run(FULL_ALPHA);
    },
    dragTo: (id, point) => {
      const node = simulation.nodes()[id];
      if (node === undefined) return;
      const starting = drag?.id !== id;
      drag = { id, point };
      node.fx = point.x;
      node.fy = point.y;
      if (!starting) return;
      simulation.alphaTarget(LIGHT_ALPHA);
      run(LIGHT_ALPHA);
    },
    endDrag: () => {
      if (drag === undefined) return;
      drag = undefined;
      simulation.alphaTarget(0);
      load(store.getState().editor);
    },
    dispose: () => {
      unsubscribe();
      halt();
    },
  };
}

/** Same edge ends: colors, weights and flags do not move nodes. */
function hasSameEdges(a: Graph, b: Graph): boolean {
  if (a === b) return true;
  if (a.edges.size !== b.edges.size) return false;
  const others = b.edges.values();
  for (const { u, v } of a.edges.values()) {
    const other = others.next().value;
    if (other?.u !== u || other.v !== v) return false;
  }
  return true;
}
