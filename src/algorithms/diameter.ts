import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import type { I18nKey } from "../core/i18n-key.ts";
import { nodeLabel } from "../core/node-label.ts";
import { showNumber } from "../core/show-number.ts";
import { adjacency } from "./adjacency.ts";
import type { AlgoResult, Algorithm, ParamValues, StepEvent } from "./types.ts";
import { weightOf } from "./weight.ts";

/** Indexes into `pseudocode`. */
const LINE = { start: 0, take: 1, a: 2, b: 3, path: 4 };

/**
 * The diameter of a tree by two sweeps (D75): the farthest node from node 0 is one end of a
 * longest path, and the farthest node from it is the other. In a tree a node's distance is
 * final when it is first reached, so each sweep is a plain traversal with a queue.
 */
export const diameter: Algorithm<ParamValues> = {
  id: "diameter",
  name: "algo.diameter.name",
  category: "tree",
  pseudocode: [
    "algo.diameter.code.start",
    "algo.diameter.code.take",
    "algo.diameter.code.a",
    "algo.diameter.code.b",
    "algo.diameter.code.path",
  ],
  // With a negative edge, the farthest node from 0 need not end a longest path.
  requires: { tree: true, nonNegative: true },
  params: [],
  run,
};

function* run(graph: Graph): Generator<StepEvent, AlgoResult> {
  const n = graph.nodes.size;
  const label = (v: NodeId): string =>
    nodeLabel(graph, graph.nodes.get(v) ?? { id: v });
  const neighbors = adjacency(graph);
  const tables = new Map<I18nKey, (number | null)[]>();
  const show = (values: readonly (number | null)[]) =>
    values.map((d) => (d === null ? "∞" : showNumber(d)));

  /** One sweep from s; returns the distances and the edge each node was reached by. */
  function* sweep(
    s: NodeId,
    name: I18nKey,
  ): Generator<StepEvent, { dist: (number | null)[]; via: (EdgeId | null)[] }> {
    const dist = Array.from({ length: n }, (): number | null => null);
    const via = Array.from({ length: n }, (): EdgeId | null => null);
    tables.set(name, dist);
    const tablesNow = (): StepEvent[] =>
      [...tables].map(([table, values]) => ({
        t: "table",
        name: table,
        values: show(values),
      }));
    const queue: NodeId[] = [s];
    const queueNow = (): StepEvent => ({
      t: "ds",
      name: "algo.ds.queue",
      items: queue.map(label),
    });

    dist[s] = 0;
    yield { t: "step", msg: "algo.diameter.step.start", args: { s: label(s) } };
    yield { t: "line", n: LINE.start };
    yield { t: "visit", v: s };
    yield { t: "setLabel", v: s, text: "0" };
    yield* tablesNow();
    yield queueNow();

    for (let x = queue.shift(); x !== undefined; x = queue.shift()) {
      const d = dist[x] ?? 0;
      yield {
        t: "step",
        msg: "algo.diameter.step.take",
        args: { x: label(x), d: showNumber(d) },
      };
      yield { t: "line", n: LINE.take };
      yield { t: "visit", v: x };
      for (const { e, to } of neighbors[x] ?? []) {
        if (dist[to] !== null) continue;
        const reached = d + weightOf(graph, e);
        dist[to] = reached;
        via[to] = e;
        queue.push(to);
        yield { t: "examine", e, from: x, to };
        yield { t: "setLabel", v: to, text: showNumber(reached) };
      }
      yield* tablesNow();
      yield queueNow();
    }
    return { dist, via };
  }

  /** The farthest node; the smaller index wins a tie. */
  const farthest = (dist: readonly (number | null)[]): NodeId => {
    let best = 0;
    dist.forEach((d, v) => {
      if ((d ?? -Infinity) > (dist[best] ?? -Infinity)) best = v;
    });
    return best;
  };

  const first = yield* sweep(0, "algo.table.distFirst");
  const a = farthest(first.dist);
  yield {
    t: "step",
    msg: "algo.diameter.step.a",
    args: { a: label(a), d: showNumber(first.dist[a] ?? 0) },
  };
  yield { t: "line", n: LINE.a };
  yield { t: "visit", v: a };

  const second = yield* sweep(a, "algo.table.distSecond");
  const b = farthest(second.dist);
  const length = second.dist[b] ?? 0;
  yield {
    t: "step",
    msg: "algo.diameter.step.b",
    args: { a: label(a), b: label(b), d: showNumber(length) },
  };
  yield { t: "line", n: LINE.b };
  yield { t: "visit", v: a };
  yield { t: "visit", v: b };

  const path: EdgeId[] = [];
  for (let x = b; x !== a;) {
    const e = second.via[x];
    const edge = e === null || e === undefined ? undefined : graph.edges.get(e);
    if (e === null || e === undefined || edge === undefined) break;
    path.push(e);
    x = edge.u === x ? edge.v : edge.u;
  }
  path.reverse();

  const summary = {
    msg: "algo.diameter.summary",
    args: {
      a: label(a),
      b: label(b),
      d: showNumber(length),
      edges: path.length,
    },
  };
  yield { t: "step", ...summary };
  yield { t: "line", n: LINE.path };
  for (const e of path) yield { t: "select", e };
  return {
    summary,
    path,
    total: length,
    dist: second.dist,
    ...(graph.weighted ? {} : { warnings: ["algo.warning.unweighted"] }),
  };
}
