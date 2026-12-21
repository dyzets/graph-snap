import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import { nodeLabel } from "../core/node-label.ts";
import { adjacency } from "./adjacency.ts";
import type { AlgoResult, Algorithm, StepEvent } from "./types.ts";

// A type, because an interface would not fit ParamValues in the registry.
export type BfsParams = { readonly source: NodeId };

/** Indexes into `pseudocode`. */
const LINE = {
  init: 0,
  loop: 1,
  take: 2,
  edges: 3,
  seen: 4,
  reach: 5,
} as const;

/** Breadth-first search from one node; d[v] is the least number of edges to v. */
export const bfs: Algorithm<BfsParams> = {
  id: "bfs",
  name: "algo.bfs.name",
  category: "traversal",
  pseudocode: [
    "algo.bfs.code.init",
    "algo.bfs.code.loop",
    "algo.bfs.code.take",
    "algo.bfs.code.edges",
    "algo.bfs.code.seen",
    "algo.bfs.code.reach",
  ],
  requires: {},
  params: [{ key: "source", name: "algo.param.source", kind: "node" }],
  run,
};

function* run(
  graph: Graph,
  { source }: BfsParams,
): Generator<StepEvent, AlgoResult> {
  const n = graph.nodes.size;
  const label = (v: NodeId): string =>
    nodeLabel(graph, graph.nodes.get(v) ?? { id: v });
  const neighbors = adjacency(graph);

  const dist = Array.from({ length: n }, (): number | null => null);
  const treeEdges: EdgeId[] = [];
  const inTree = new Set<EdgeId>();
  const queue: NodeId[] = [source];
  let head = 0;
  dist[source] = 0;

  const queueNow = (): StepEvent => ({
    t: "ds",
    name: "algo.ds.queue",
    items: queue.slice(head).map(label),
  });
  const distNow = (): StepEvent => ({
    t: "table",
    name: "algo.table.d",
    values: dist.map((d) => d ?? "∞"),
  });

  yield {
    t: "step",
    msg: "algo.bfs.step.start",
    args: { source: label(source) },
  };
  yield { t: "line", n: LINE.init };
  yield { t: "setLabel", v: source, text: "0" };
  yield distNow();
  yield queueNow();

  for (let u = queue[head]; u !== undefined; u = queue[head]) {
    const d = dist[u] ?? 0;
    head++;
    yield {
      t: "step",
      msg: "algo.bfs.step.take",
      args: { u: label(u), d },
    };
    yield { t: "line", n: LINE.take };
    yield { t: "visit", v: u };
    yield queueNow();

    for (const { e, to } of neighbors[u] ?? []) {
      if (to === u) continue; // Self-loops are skipped (spec 4.2).
      const args = { u: label(u), v: label(to), d: d + 1 };

      if (dist[to] === null) {
        dist[to] = d + 1;
        queue.push(to);
        treeEdges.push(e);
        inTree.add(e);
        yield { t: "step", msg: "algo.bfs.step.reach", args };
        yield { t: "line", n: LINE.reach };
        yield { t: "visit", v: u };
        yield { t: "examine", e, from: u, to };
        yield { t: "select", e };
        yield { t: "setLabel", v: to, text: String(d + 1) };
        yield distNow();
        yield queueNow();
        continue;
      }

      yield {
        t: "step",
        msg: "algo.bfs.step.seen",
        args: { u: label(u), v: label(to) },
      };
      yield { t: "line", n: LINE.seen };
      yield { t: "visit", v: u };
      yield { t: "examine", e, from: u, to };
      // Undirected: the edge that reached u leads back, and stays in the tree.
      if (!inTree.has(e)) yield { t: "reject", e, why: "algo.reject.reached" };
    }

    yield { t: "step", msg: "algo.bfs.step.finish", args: { u: label(u) } };
    yield { t: "line", n: LINE.edges };
    yield { t: "finish", v: u };
  }

  const summary = {
    msg: "algo.bfs.summary",
    args: { source: label(source), reached: queue.length, n },
  };
  yield { t: "step", ...summary };
  yield { t: "line", n: LINE.loop };
  return { summary, treeEdges, dist };
}
