import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import type { I18nMessage } from "../core/i18n-key.ts";
import { nodeLabel } from "../core/node-label.ts";
import { showNumber } from "../core/show-number.ts";
import { adjacency } from "./adjacency.ts";
import { enqueue, type QueueEntry } from "./priority-queue.ts";
import type { AlgoResult, Algorithm, StepEvent } from "./types.ts";
import { TOLERANCE, weightOf } from "./weight.ts";

// A type, because an interface would not fit ParamValues in the registry.
export type DijkstraParams = {
  readonly source: NodeId;
  readonly target?: NodeId | undefined;
};

/** Indexes into `pseudocode`. */
const LINE = {
  init: 0,
  loop: 1,
  take: 2,
  outdated: 3,
  target: 4,
  compare: 6,
  relax: 7,
};

/**
 * Shortest paths from one node, for weights of 0 or more. A node that is found again at a
 * lower cost enters the queue once more; its older entry is skipped when it comes up.
 */
export const dijkstra: Algorithm<DijkstraParams> = {
  id: "dijkstra",
  name: "algo.dijkstra.name",
  category: "shortestPath",
  pseudocode: [
    "algo.dijkstra.code.init",
    "algo.dijkstra.code.loop",
    "algo.dijkstra.code.take",
    "algo.dijkstra.code.outdated",
    "algo.dijkstra.code.target",
    "algo.dijkstra.code.edges",
    "algo.dijkstra.code.compare",
    "algo.dijkstra.code.relax",
  ],
  requires: { nonNegative: true },
  params: [
    { key: "source", name: "algo.param.source", kind: "node" },
    { key: "target", name: "algo.param.target", kind: "node", optional: true },
  ],
  run,
};

function* run(
  graph: Graph,
  { source, target }: DijkstraParams,
): Generator<StepEvent, AlgoResult> {
  const n = graph.nodes.size;
  const label = (v: NodeId): string =>
    nodeLabel(graph, graph.nodes.get(v) ?? { id: v });
  const neighbors = adjacency(graph);

  const dist = Array.from({ length: n }, (): number | null => null);
  /** How each reached node was found, on the best way so far. */
  const found = new Map<
    NodeId,
    { readonly e: EdgeId; readonly from: NodeId }
  >();
  const queue: QueueEntry[] = [];
  let targetTaken = false;

  const queueNow = (): StepEvent => ({
    t: "ds",
    name: "algo.ds.priorityQueue",
    items: queue.map(({ cost, v }) => `(${showNumber(cost)}, ${label(v)})`),
  });
  const distNow = (): StepEvent => ({
    t: "table",
    name: "algo.table.dist",
    values: dist.map((d) => (d === null ? "∞" : showNumber(d))),
  });

  dist[source] = 0;
  enqueue(queue, { cost: 0, v: source, e: undefined });
  yield {
    t: "step",
    msg: "algo.dijkstra.step.start",
    args: { source: label(source) },
  };
  yield { t: "line", n: LINE.init };
  yield { t: "setLabel", v: source, text: "0" };
  yield distNow();
  yield queueNow();

  for (let entry = queue.shift(); entry; entry = queue.shift()) {
    const { cost, v: u } = entry;
    const best = dist[u] ?? 0;

    if (cost > best) {
      yield {
        t: "step",
        msg: "algo.dijkstra.step.outdated",
        args: { u: label(u), x: showNumber(cost), d: showNumber(best) },
      };
      yield { t: "line", n: LINE.outdated };
      yield queueNow();
      if (entry.e !== undefined) {
        yield { t: "reject", e: entry.e, why: "algo.reject.longer" };
      }
      continue;
    }

    yield {
      t: "step",
      msg: "algo.dijkstra.step.take",
      args: { u: label(u), d: showNumber(cost) },
    };
    yield { t: "line", n: LINE.take };
    yield { t: "visit", v: u };
    yield { t: "finish", v: u };
    yield queueNow();
    if (u === target) {
      targetTaken = true;
      break;
    }

    for (const { e, to } of neighbors[u] ?? []) {
      if (to === u) continue; // Self-loops are skipped (spec 4.2).
      const w = weightOf(graph, e);
      const sum = cost + w;
      const old = dist[to] ?? Infinity;
      const args = {
        u: label(u),
        v: label(to),
        d: showNumber(cost),
        w: showNumber(w),
        sum: showNumber(sum),
      };

      if (sum >= old - TOLERANCE) {
        yield {
          t: "step",
          msg: "algo.dijkstra.step.keep",
          args: { ...args, old: showNumber(old) },
        };
        yield { t: "line", n: LINE.compare };
        yield { t: "visit", v: u };
        yield { t: "examine", e, from: u, to };
        // Undirected: the edge that found u leads back, and stays in the tree (D38).
        if (found.get(u)?.e !== e) {
          yield { t: "reject", e, why: "algo.reject.longer" };
        }
        continue;
      }

      const previous = found.get(to);
      dist[to] = sum;
      found.set(to, { e, from: u });
      enqueue(queue, { cost: sum, v: to, e });
      yield previous === undefined
        ? { t: "step", msg: "algo.dijkstra.step.reach", args }
        : {
            t: "step",
            msg: "algo.dijkstra.step.improve",
            args: { ...args, old: showNumber(old), p: label(previous.from) },
          };
      yield { t: "line", n: LINE.relax };
      yield { t: "visit", v: u };
      yield { t: "relax", e, from: u, to, old, new: sum };
      if (previous !== undefined) {
        yield { t: "reject", e: previous.e, why: "algo.reject.longer" };
      }
      yield { t: "select", e };
      yield { t: "setLabel", v: to, text: showNumber(sum) };
      yield distNow();
      yield queueNow();
    }
  }

  const treeEdges = [...found.values()].map(({ e }) => e);
  const warnings = graph.weighted
    ? {}
    : { warnings: ["algo.warning.unweighted"] };

  if (target !== undefined && targetTaken) {
    const path: EdgeId[] = [];
    const nodes = [target];
    for (let at = found.get(target); at; at = found.get(at.from)) {
      path.unshift(at.e);
      nodes.unshift(at.from);
    }
    const summary = {
      msg: "algo.dijkstra.path",
      args: {
        source: label(source),
        target: label(target),
        path: nodes.map(label).join(" → "),
        d: showNumber(dist[target] ?? 0),
      },
    };
    yield { t: "step", ...summary };
    yield { t: "line", n: LINE.target };
    // Only the answer stays marked.
    for (const e of treeEdges) {
      if (!path.includes(e)) {
        yield { t: "reject", e, why: "algo.reject.notOnPath" };
      }
    }
    return { summary, path, dist, ...warnings };
  }

  const summary: I18nMessage =
    target === undefined
      ? {
          msg: "algo.dijkstra.summary",
          args: {
            source: label(source),
            reached: dist.filter((d) => d !== null).length,
            n,
          },
        }
      : {
          msg: "algo.dijkstra.noPath",
          args: { source: label(source), target: label(target) },
        };
  yield { t: "step", ...summary };
  yield { t: "line", n: LINE.loop };
  return { summary, treeEdges, dist, ...warnings };
}
