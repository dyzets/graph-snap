import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import { nodeLabel } from "../core/node-label.ts";
import { adjacency } from "./adjacency.ts";
import type { AlgoResult, Algorithm, ParamValues, StepEvent } from "./types.ts";

/** Indexes into `pseudocode`. */
const LINE = {
  count: 0,
  start: 1,
  take: 3,
  decrease: 5,
  enqueue: 6,
  cycle: 7,
  done: 8,
};

/**
 * Topological order (Kahn): takes nodes without incoming edges, and removes the edges that
 * leave them. Nodes that are never freed have a cycle among them, which is then shown.
 */
export const topo: Algorithm<ParamValues> = {
  id: "topo",
  name: "algo.topo.name",
  category: "order",
  pseudocode: [
    "algo.topo.code.count",
    "algo.topo.code.start",
    "algo.topo.code.loop",
    "algo.topo.code.take",
    "algo.topo.code.edges",
    "algo.topo.code.decrease",
    "algo.topo.code.enqueue",
    "algo.topo.code.cycle",
    "algo.topo.code.done",
  ],
  requires: { directed: true },
  params: [],
  run,
};

function* run(graph: Graph): Generator<StepEvent, AlgoResult> {
  const n = graph.nodes.size;
  const label = (v: NodeId): string =>
    nodeLabel(graph, graph.nodes.get(v) ?? { id: v });
  const neighbors = adjacency(graph);

  // A self-loop counts too, so its node is never free: it is a cycle (spec 4.2).
  const inDegree = Array.from({ length: n }, () => 0);
  for (const { v } of graph.edges.values()) {
    inDegree[v] = (inDegree[v] ?? 0) + 1;
  }
  /**
   * Every node that was ever in the queue. They leave in the order they came, so the place
   * in this list is also the place in the result.
   */
  const order: NodeId[] = [];
  let taken = 0;

  const degreesNow = (): StepEvent => ({
    t: "table",
    name: "algo.table.inDegree",
    values: [...inDegree],
  });
  const queueNow = (): StepEvent => ({
    t: "ds",
    name: "algo.ds.queue",
    items: order.slice(taken).map(label),
  });
  const orderNow = (): StepEvent => ({
    t: "ds",
    name: "algo.ds.order",
    items: order.slice(0, taken).map(label),
  });
  const enqueue = (v: NodeId): StepEvent => ({
    t: "setLabel",
    v,
    text: String(order.push(v)),
  });

  yield { t: "step", msg: "algo.topo.step.count" };
  yield { t: "line", n: LINE.count };
  yield degreesNow();

  const free = [...graph.nodes.keys()].filter((v) => inDegree[v] === 0);
  yield {
    t: "step",
    msg: "algo.topo.step.start",
    args: { count: free.length },
  };
  yield { t: "line", n: LINE.start };
  for (const v of free) yield enqueue(v);
  yield queueNow();

  for (let u = order[taken]; u !== undefined; u = order[taken]) {
    taken++;
    yield {
      t: "step",
      msg: "algo.topo.step.take",
      args: { u: label(u), place: taken },
    };
    yield { t: "line", n: LINE.take };
    yield { t: "visit", v: u };
    yield { t: "finish", v: u };
    yield queueNow();
    yield orderNow();

    for (const { e, to: v } of neighbors[u] ?? []) {
      const left = (inDegree[v] ?? 0) - 1;
      inDegree[v] = left;
      const args = { u: label(u), v: label(v) };
      yield left === 0
        ? { t: "step", msg: "algo.topo.step.free", args }
        : {
            t: "step",
            msg: "algo.topo.step.decrease",
            args: { ...args, left },
          };
      yield { t: "line", n: left === 0 ? LINE.enqueue : LINE.decrease };
      yield { t: "visit", v: u };
      yield { t: "examine", e, from: u, to: v };
      yield { t: "reject", e, why: "algo.reject.removed" };
      yield degreesNow();
      if (left === 0) {
        yield enqueue(v);
        yield queueNow();
      }
    }
  }

  if (taken === n) {
    const summary = { msg: "algo.topo.order", args: { n } };
    yield { t: "step", ...summary };
    yield { t: "line", n: LINE.done };
    return { summary, order };
  }

  yield {
    t: "step",
    msg: "algo.topo.step.left",
    args: { taken, n },
  };
  yield { t: "line", n: LINE.cycle };
  const { edges: cycle, nodes } = findCycle(graph, inDegree);
  const summary = {
    msg: "algo.topo.cycle",
    args: { cycle: [...nodes, ...nodes.slice(0, 1)].map(label).join(" → ") },
  };
  yield { t: "step", ...summary };
  yield { t: "line", n: LINE.cycle };
  for (const v of nodes) yield { t: "visit", v };
  for (const e of cycle) yield { t: "select", e };
  return { summary, cycle };
}

/**
 * A cycle among the nodes that are left. Each has an edge from another one of them, or from
 * itself, so going back along such edges must meet a node again. Starts at the smallest
 * node of the cycle.
 */
function findCycle(
  graph: Graph,
  inDegree: readonly number[],
): { readonly edges: EdgeId[]; readonly nodes: NodeId[] } {
  /** For each node that is left, the first edge into it from another one. */
  const into = new Map<NodeId, { readonly e: EdgeId; readonly from: NodeId }>();
  for (const { id: e, u, v } of graph.edges.values()) {
    if (inDegree[u] !== 0 && !into.has(v)) into.set(v, { e, from: u });
  }

  let at = inDegree.findIndex((degree) => degree > 0);
  const seen = new Set<NodeId>();
  while (!seen.has(at)) {
    seen.add(at);
    at = into.get(at)?.from ?? at;
  }

  // `at` is on the cycle; the nodes on it are those that come up until it is back.
  const around: NodeId[] = [];
  for (let v = at; around.length === 0 || v !== at;) {
    around.push(v);
    v = into.get(v)?.from ?? at;
  }
  around.reverse();
  const first = around.indexOf(around.reduce((a, b) => Math.min(a, b)));
  const nodes = [...around.slice(first), ...around.slice(0, first)];
  const edges = [...nodes.slice(1), ...nodes.slice(0, 1)].flatMap((v) => {
    const edge = into.get(v);
    return edge === undefined ? [] : [edge.e];
  });
  return { edges, nodes };
}
