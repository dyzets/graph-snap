import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import { nodeLabel } from "../core/node-label.ts";
import { adjacency } from "./adjacency.ts";
import type { AlgoResult, Algorithm, ParamValues, StepEvent } from "./types.ts";

/** Indexes into `pseudocode`. */
const LINE = { init: 0, part: 1, walk: 2, choose: 3 };

/** A part still to be split, named by its smallest node, where it is rooted. */
interface Part {
  readonly root: NodeId;
  readonly level: number;
  /** The centroid it hangs from; undefined for the whole tree. */
  readonly above: NodeId | undefined;
}

/**
 * Centroid decomposition (D77): take a part, find its centroid by walking toward the heavy
 * side, remove it, and split what is left. Parts wait in a FIFO queue, so levels come in
 * order. Every traversal keeps its own stack.
 */
export const centroidDecomposition: Algorithm<ParamValues> = {
  id: "centroid-decomposition",
  name: "algo.centroidDecomposition.name",
  category: "tree",
  pseudocode: [
    "algo.centroidDecomposition.code.init",
    "algo.centroidDecomposition.code.part",
    "algo.centroidDecomposition.code.walk",
    "algo.centroidDecomposition.code.choose",
  ],
  requires: { tree: true },
  params: [],
  run,
};

function* run(graph: Graph): Generator<StepEvent, AlgoResult> {
  const n = graph.nodes.size;
  const label = (v: NodeId): string =>
    nodeLabel(graph, graph.nodes.get(v) ?? { id: v });
  const neighbors = adjacency(graph);
  const removed = Array.from({ length: n }, () => false);
  const level = Array.from({ length: n }, (): number | null => null);
  const above = Array.from({ length: n }, (): string | null => null);
  const chosen: NodeId[] = [];

  const queue: Part[] = [{ root: 0, level: 0, above: undefined }];
  const queueNow = (): StepEvent => ({
    t: "ds",
    name: "algo.ds.parts",
    items: queue.map(({ root }) => label(root)),
  });
  const levelsNow = (): StepEvent[] => [
    { t: "table", name: "algo.table.level", values: [...level] },
    { t: "table", name: "algo.table.cpar", values: [...above] },
  ];

  /** The smallest node of the part that holds `start`, by its own traversal. */
  const smallestOf = (start: NodeId): NodeId => {
    let smallest = start;
    const seen = new Set([start]);
    const stack = [start];
    for (let x = stack.pop(); x !== undefined; x = stack.pop()) {
      smallest = Math.min(smallest, x);
      for (const { to } of neighbors[x] ?? []) {
        if (!removed[to] && !seen.has(to)) {
          seen.add(to);
          stack.push(to);
        }
      }
    }
    return smallest;
  };

  yield {
    t: "step",
    msg: "algo.centroidDecomposition.step.start",
    args: { n },
  };
  yield { t: "line", n: LINE.init };
  yield* levelsNow();
  yield queueNow();

  let deepest = 0;
  for (let part = queue.shift(); part !== undefined; part = queue.shift()) {
    // Sizes within the part, rooted at its smallest node, children in edge order.
    const { root } = part;
    const children = new Map<NodeId, { e: EdgeId; to: NodeId }[]>();
    const preorder: NodeId[] = [];
    const parentEdge = new Map<NodeId, EdgeId>();
    const stack = [root];
    for (let x = stack.pop(); x !== undefined; x = stack.pop()) {
      preorder.push(x);
      const own: { e: EdgeId; to: NodeId }[] = [];
      for (const { e, to } of neighbors[x] ?? []) {
        if (removed[to] || e === parentEdge.get(x)) continue;
        own.push({ e, to });
        parentEdge.set(to, e);
      }
      children.set(x, own);
      for (let i = own.length - 1; i >= 0; i--) {
        const child = own[i];
        if (child !== undefined) stack.push(child.to);
      }
    }
    const size = Array.from({ length: n }, (): number | null => null);
    for (let i = preorder.length - 1; i >= 0; i--) {
      const x = preorder[i];
      if (x === undefined) continue;
      size[x] =
        1 +
        (children.get(x) ?? []).reduce(
          (sum, { to }) => sum + (size[to] ?? 0),
          0,
        );
    }
    const total = preorder.length;

    yield {
      t: "step",
      msg: "algo.centroidDecomposition.step.part",
      args: { root: label(root), size: total, level: part.level },
    };
    yield { t: "line", n: LINE.part };
    yield { t: "visit", v: root };
    yield { t: "table", name: "algo.table.size", values: size };
    yield queueNow();

    // Walk toward the side that holds more than half, while there is one.
    let c = root;
    for (;;) {
      const heavy = (children.get(c) ?? []).find(
        ({ to }) => 2 * (size[to] ?? 0) > total,
      );
      if (heavy === undefined) break;
      yield {
        t: "step",
        msg: "algo.centroidDecomposition.step.walk",
        args: {
          from: label(c),
          to: label(heavy.to),
          size: size[heavy.to] ?? 0,
          total,
        },
      };
      yield { t: "line", n: LINE.walk };
      yield { t: "examine", e: heavy.e, from: c, to: heavy.to };
      yield { t: "visit", v: heavy.to };
      c = heavy.to;
    }

    // c is the centroid: remove it and queue what is left, in its edge order.
    removed[c] = true;
    chosen.push(c);
    level[c] = part.level;
    deepest = Math.max(deepest, part.level);
    above[c] = part.above === undefined ? null : label(part.above);
    const cut: EdgeId[] = [];
    for (const { e, to } of neighbors[c] ?? []) {
      if (removed[to]) continue;
      cut.push(e);
      queue.push({ root: smallestOf(to), level: part.level + 1, above: c });
    }
    yield {
      t: "step",
      msg: "algo.centroidDecomposition.step.choose",
      args: { c: label(c), level: part.level, parts: cut.length },
    };
    yield { t: "line", n: LINE.choose };
    yield { t: "visit", v: c };
    yield { t: "finish", v: c };
    yield { t: "group", v: c, group: part.level };
    yield { t: "setLabel", v: c, text: String(part.level) };
    for (const e of cut) {
      yield { t: "reject", e, why: "algo.reject.centroidRemoved" };
    }
    yield* levelsNow();
    yield queueNow();
  }

  const summary = {
    msg: "algo.centroidDecomposition.summary",
    args: { depth: deepest + 1, n },
  };
  yield { t: "step", ...summary };
  return {
    summary,
    groups: level.map((l) => l ?? 0),
    sequence: chosen,
  };
}
