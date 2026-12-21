import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import type { I18nKey, I18nMessage } from "../core/i18n-key.ts";
import { nodeLabel } from "../core/node-label.ts";
import { showNumber } from "../core/show-number.ts";
import { adjacency } from "./adjacency.ts";
import { listEdges } from "./edge-list.ts";
import { enqueue } from "./priority-queue.ts";
import type { AlgoResult, Algorithm, StepEvent } from "./types.ts";
import { weightOf } from "./weight.ts";

// A type, because an interface would not fit ParamValues in the registry.
export type PrimParams = { readonly start: NodeId };

/** Indexes into `pseudocode`. */
const LINE = { init: 0, reject: 3, choose: 4, push: 5, restart: 6, done: 7 };

/** Waits in the heap; u was in the tree when the edge was pushed, and v was not. */
interface HeapEdge {
  readonly cost: number;
  readonly u: NodeId;
  readonly v: NodeId;
  readonly e: EdgeId;
}

/**
 * Minimum spanning forest: grows a tree from the start node, always by the lightest edge
 * that leaves it. The heap is emptied also when the tree is complete, so that every edge
 * gets its mark and its reason, as with Kruskal (D41).
 */
export const prim: Algorithm<PrimParams> = {
  id: "prim",
  name: "algo.prim.name",
  category: "spanningTree",
  pseudocode: [
    "algo.prim.code.init",
    "algo.prim.code.loop",
    "algo.prim.code.take",
    "algo.prim.code.reject",
    "algo.prim.code.choose",
    "algo.prim.code.push",
    "algo.prim.code.restart",
    "algo.prim.code.done",
  ],
  requires: { directed: false },
  params: [{ key: "start", name: "algo.param.start", kind: "node" }],
  run,
};

function* run(
  graph: Graph,
  { start }: PrimParams,
): Generator<StepEvent, AlgoResult> {
  const label = (v: NodeId): string =>
    nodeLabel(graph, graph.nodes.get(v) ?? { id: v });
  const neighbors = adjacency(graph);

  const inTree = new Set<NodeId>();
  /** Labels of the nodes in the tree, the newest first. */
  let treeNodes: readonly string[] = [];
  const heap: HeapEdge[] = [];
  const treeEdges: EdgeId[] = [];
  let total = 0;
  let trees = 0;

  const heapNow = (): StepEvent => ({
    t: "ds",
    name: "algo.ds.edgeHeap",
    items: listEdges(heap, label),
  });

  /** The events of a node that enters the tree, inside the current step. */
  function* add(v: NodeId): Generator<StepEvent, void> {
    inTree.add(v);
    treeNodes = [label(v), ...treeNodes];
    yield { t: "finish", v };
    yield { t: "ds", name: "algo.ds.inTree", items: treeNodes };
  }

  /** Steps of their own: the self-loops of u, and then its edges out of the tree. */
  function* push(u: NodeId, line: number): Generator<StepEvent, void> {
    const pushed: HeapEdge[] = [];
    for (const { e, to: v } of neighbors[u] ?? []) {
      const cost = weightOf(graph, e);
      if (v === u) {
        yield {
          t: "step",
          msg: "algo.prim.step.selfLoop",
          args: { u: label(u), w: showNumber(cost) },
        };
        yield { t: "line", n: line };
        yield { t: "visit", v: u };
        yield { t: "examine", e, from: u, to: u };
        yield { t: "reject", e, why: "algo.reject.selfLoop" };
      } else if (!inTree.has(v)) {
        pushed.push({ cost, u, v, e });
      }
    }
    if (pushed.length === 0) return;

    for (const edge of pushed) enqueue(heap, edge);
    yield {
      t: "step",
      msg: "algo.prim.step.push",
      args: { u: label(u), count: pushed.length },
    };
    yield { t: "line", n: line };
    yield { t: "visit", v: u };
    for (const { e, v } of pushed) yield { t: "examine", e, from: u, to: v };
    yield heapNow();
  }

  // The start node, and then the smallest node that is left when the heap is empty.
  for (const root of [start, ...graph.nodes.keys()]) {
    if (inTree.has(root)) continue;
    const first = trees === 0;
    const line = first ? LINE.init : LINE.restart;
    trees++;
    yield {
      t: "step",
      msg: first ? "algo.prim.step.start" : "algo.prim.step.restart",
      args: { s: label(root) },
    };
    yield { t: "line", n: line };
    yield { t: "visit", v: root };
    yield* add(root);
    yield heapNow();
    yield* push(root, line);

    for (let next = heap.shift(); next !== undefined; next = heap.shift()) {
      const { cost, u, v, e } = next;
      const joins = !inTree.has(v);
      if (joins) total += cost;
      const args = { u: label(u), v: label(v), w: showNumber(cost) };

      yield joins
        ? {
            t: "step",
            msg: "algo.prim.step.choose",
            args: { ...args, total: showNumber(total) },
          }
        : { t: "step", msg: "algo.prim.step.cycle", args };
      yield { t: "line", n: joins ? LINE.choose : LINE.reject };
      yield { t: "visit", v: u };
      yield { t: "visit", v };
      yield { t: "examine", e, from: u, to: v };
      yield heapNow();
      if (!joins) {
        yield { t: "reject", e, why: "algo.reject.cycle" };
        continue;
      }

      treeEdges.push(e);
      yield { t: "select", e };
      yield* add(v);
      yield* push(v, LINE.push);
    }
  }

  const connected = trees <= 1;
  const args = { edges: treeEdges.length, total: showNumber(total) };
  const summary: I18nMessage = connected
    ? { msg: "algo.prim.tree", args }
    : { msg: "algo.prim.forest", args: { ...args, trees } };
  const warnings: I18nKey[] = [
    ...(connected ? [] : ["algo.warning.disconnected"]),
    ...(graph.weighted ? [] : ["algo.warning.unweighted"]),
  ];
  yield { t: "step", ...summary };
  yield { t: "line", n: LINE.done };
  return {
    summary,
    treeEdges,
    total,
    ...(warnings.length === 0 ? {} : { warnings }),
  };
}
