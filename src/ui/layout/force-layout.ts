import type {
  EditorState,
  Graph,
  GraphEdge,
  NodeId,
} from "../../core/graph.ts";
import { placeNodes, type Point } from "../../core/place-nodes.ts";
import type {
  EditorStore,
  EditorStoreState,
} from "../../store/editor-store.ts";
import {
  adjust,
  arrange,
  canArrange,
  type Positions,
  type Search,
} from "./arrange.ts";
import { ALPHA_MIN, type LayoutSimulation, simulate } from "./forces.ts";

const FULL_ALPHA = 1;
/** For small changes: makes room without rearranging the drawing. */
const LIGHT_ALPHA = 0.3;
/** The live forces settle in about 30 frames instead of 100. */
const TICKS_PER_FRAME = 3;
/** How long nodes take to glide to a new arrangement. */
const GLIDE_FRAMES = 30;
/** Time per frame for finding an arrangement; only the pace depends on it. */
const SEARCH_MS = 8;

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

type FindPositions = typeof arrange;

type Job =
  /** Forces at work, during a drag and after small changes. */
  | { readonly kind: "live"; readonly simulation: LayoutSimulation }
  /** Looking for an arrangement; nothing moves yet. */
  | {
      readonly kind: "search";
      readonly find: FindPositions;
      readonly search: Search;
    }
  | {
      readonly kind: "glide";
      readonly find: FindPositions;
      readonly from: Positions;
      readonly to: Positions;
      frame: number;
    };

/**
 * Keeps the nodes that are not pinned in clear positions (spec 3.2). Positions go straight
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
  let seen: EditorStoreState | undefined;
  let writing = false;
  let frame: number | undefined;
  let job: Job | undefined;
  let dragging = false;
  /**
   * The node being dragged. After the drag it stays where it was dropped until the others
   * have made room, so that it does not slip out of the user's hand (D40).
   */
  let held: { readonly id: NodeId; readonly point: Point } | undefined;

  const write = (positions: Positions): void => {
    writing = true;
    store.getState().updateLayout(positions);
    writing = false;
    seen = store.getState();
  };

  const begin = (next: Job): void => {
    job = next;
    store.getState().setLayoutRunning(true);
    // A listener may have started a frame already, by changing the graph.
    frame ??= requestFrame(step);
  };

  const halt = (): void => {
    if (frame !== undefined) cancelFrame(frame);
    frame = undefined;
    job = undefined;
    held = undefined;
    dragging = false;
    store.getState().setLayoutRunning(false);
  };

  const runLive = (alpha: number): void => {
    const { graph, layout } = store.getState().editor;
    const fixed = new Map<NodeId, Point>(pinnedIn(layout));
    if (held !== undefined) fixed.set(held.id, held.point);
    const simulation = simulate(graph, layout, fixed)
      .alpha(alpha)
      .alphaTarget(dragging ? LIGHT_ALPHA : 0);
    begin({ kind: "live", simulation });
  };

  const runSearch = (find: FindPositions): void => {
    const { graph, layout } = store.getState().editor;
    held = undefined;
    if (!canArrange(graph)) {
      runLive(find === arrange ? FULL_ALPHA : LIGHT_ALPHA);
      return;
    }
    const search = find(graph, layout, pinnedIn(layout));
    begin({ kind: "search", find, search });
  };

  const step = (): void => {
    frame = undefined;
    if (job === undefined) return;
    switch (job.kind) {
      case "live": {
        const { simulation } = job;
        simulation.tick(TICKS_PER_FRAME);
        write(
          new Map(simulation.nodes().map(({ id, x, y }) => [id, { x, y }])),
        );
        if (!dragging && simulation.alpha() < ALPHA_MIN) {
          halt();
          return;
        }
        break;
      }
      case "search": {
        const { find, search } = job;
        const end = performance.now() + SEARCH_MS;
        let result = search.next();
        while (result.done !== true && performance.now() < end) {
          result = search.next();
        }
        if (result.done === true) {
          const from = store.getState().editor.layout;
          job = { kind: "glide", find, from, to: result.value, frame: 0 };
        }
        break;
      }
      case "glide": {
        job.frame++;
        write(between(job.from, job.to, job.frame / GLIDE_FRAMES));
        if (job.frame >= GLIDE_FRAMES) {
          halt();
          return;
        }
        break;
      }
    }
    frame ??= requestFrame(step);
  };

  const sync = (): void => {
    const now = store.getState();
    const before = seen;
    const { editor } = now;
    if (writing || editor === before?.editor) return;
    seen = now;

    // An import may bring the same graph without its positions.
    const complete = editor.layout.size === editor.graph.nodes.size;
    if (
      complete &&
      before !== undefined &&
      sameStructure(before.editor, editor)
    ) {
      if (editor.layout !== before.editor.layout) layoutChanged(before.editor);
      return;
    }
    // The dragged node may be gone, or have another id.
    held = undefined;
    dragging = false;

    const placed = placeNodes(editor.graph, editor.layout, viewCenter());
    if (placed.size > 0) write(placed);
    const n = editor.graph.nodes.size;
    if (n === 0) halt();
    else if (placed.size === n) runSearch(arrange);
    else if (before === undefined) {
      // A saved graph opens exactly as it was left.
      if (placed.size > 0) runLive(LIGHT_ALPHA);
    } else if (isArranged(now) && placed.size === 0) {
      // The sender's arrangement, or the one made in an import's draft (D53).
      halt();
    } else if (isNewText(before, now)) {
      runSearch(
        keepsHalf(before.editor.graph, editor.graph) ? adjust : arrange,
      );
    } else if (
      placed.size > 0 ||
      // A node added by double-click stays where it was put: alone, it changes nothing
      // for the others.
      !hasSameEdges(before.editor.graph, editor.graph)
    ) {
      runLive(LIGHT_ALPHA);
    }
  };

  /** Pins, dropped nodes, and their undo. */
  const layoutChanged = (before: EditorState): void => {
    if (held !== undefined) {
      const { x, y } =
        store.getState().editor.layout.get(held.id) ?? held.point;
      held = { id: held.id, point: { x, y } };
    }
    if (job?.kind === "live") runLive(job.simulation.alpha());
    else if (job !== undefined) runSearch(job.find);
    else if (hasUnpinned(before, store.getState().editor)) {
      runLive(LIGHT_ALPHA);
    }
  };

  const unsubscribe = store.subscribe(sync);
  sync();

  return {
    relayout: () => {
      if (store.getState().editor.graph.nodes.size > 0) runSearch(arrange);
    },
    dragTo: (id, point) => {
      if (!store.getState().editor.graph.nodes.has(id)) return;
      const starting = !dragging || held?.id !== id;
      held = { id, point };
      dragging = true;
      const node =
        job?.kind === "live" ? job.simulation.nodes()[id] : undefined;
      if (starting || node === undefined) {
        runLive(LIGHT_ALPHA);
        return;
      }
      node.fx = point.x;
      node.fy = point.y;
    },
    endDrag: () => {
      if (!dragging) return;
      dragging = false;
      if (job?.kind === "live") job.simulation.alphaTarget(0);
    },
    dispose: () => {
      unsubscribe();
      halt();
    },
  };
}

const pinnedIn = (layout: EditorState["layout"]): Positions =>
  new Map([...layout].filter(([, { pinned }]) => pinned));

/** Starts and ends slowly; `part` goes from 0 to 1. */
function between(from: Positions, to: Positions, part: number): Positions {
  const t = part * part * (3 - 2 * part);
  return new Map(
    [...to].map(([id, end]) => {
      const start = from.get(id) ?? end;
      const x = start.x + (end.x - start.x) * t;
      const y = start.y + (end.y - start.y) * t;
      return [id, part >= 1 ? end : { x, y }];
    }),
  );
}

/** Whether the change came from typing, pasting, an import or a link, and not from undo. */
function isNewText(before: EditorStoreState, now: EditorStoreState): boolean {
  const origin = now.past.at(-1)?.command.origin;
  return (
    now.past !== before.past &&
    now.future.length === 0 &&
    (origin === "text" || origin === "import" || origin === "link")
  );
}

/** A link or a confirmed import: a graph that comes with an arrangement of its own. */
function isArranged(now: EditorStoreState): boolean {
  const origin = now.past.at(-1)?.command.origin;
  return now.future.length === 0 && (origin === "link" || origin === "import");
}

const endsOf = ({ u, v }: GraphEdge): string => `${String(u)} ${String(v)}`;

/** Whether at least half of the edges were there before, so the drawing is worth keeping. */
function keepsHalf(before: Graph, after: Graph): boolean {
  const old = new Set([...before.edges.values()].map(endsOf));
  const kept = [...after.edges.values()].filter((e) => old.has(endsOf(e)));
  return 2 * kept.length >= after.edges.size;
}

const hasUnpinned = (before: EditorState, after: EditorState): boolean =>
  [...after.layout].some(
    ([id, { pinned }]) => !pinned && before.layout.get(id)?.pinned === true,
  );

const sameStructure = (a: EditorState, b: EditorState): boolean =>
  a.graph.nodes.size === b.graph.nodes.size && hasSameEdges(a.graph, b.graph);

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
