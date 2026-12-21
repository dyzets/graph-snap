import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import type { I18nKey } from "../core/i18n-key.ts";
import { nodeLabel } from "../core/node-label.ts";
import { rootedTree } from "./rooted-tree.ts";
import type { AlgoResult, Algorithm, StepEvent } from "./types.ts";

export type LcaParams = {
  readonly root: NodeId;
  readonly u: NodeId;
  readonly v: NodeId;
};

/** Indexes into `pseudocode`. */
const LINE = {
  init: 0,
  take: 1,
  level: 2,
  swap: 3,
  lift: 4,
  same: 5,
  both: 6,
  found: 7,
};

/** One key per level, so the panel shows the node × k grid (D74). 11 levels fit 2,000 nodes. */
const UP_TABLES: readonly I18nKey[] = Array.from(
  { length: 11 },
  (_, k) => `algo.table.up.${String(k)}`,
);

/**
 * The lowest common ancestor of u and v by binary lifting (D74): a BFS for depths and
 * parents, a table of jumps by powers of two, then a query that climbs by those jumps.
 */
export const lca: Algorithm<LcaParams> = {
  id: "lca",
  name: "algo.lca.name",
  category: "tree",
  pseudocode: [
    "algo.lca.code.init",
    "algo.lca.code.take",
    "algo.lca.code.level",
    "algo.lca.code.swap",
    "algo.lca.code.lift",
    "algo.lca.code.same",
    "algo.lca.code.both",
    "algo.lca.code.found",
  ],
  requires: { tree: true },
  params: [
    { key: "root", name: "algo.param.root", kind: "node" },
    { key: "u", name: "algo.param.u", kind: "node" },
    { key: "v", name: "algo.param.v", kind: "node" },
  ],
  run,
};

/** Bits needed for n − 1, at least 1: jumps of 2⁰ .. 2^(LOG − 1) cover any depth. */
export function levelsFor(n: number): number {
  let log = 1;
  while (2 ** log < n) log++;
  return log;
}

function* run(
  graph: Graph,
  params: LcaParams,
): Generator<StepEvent, AlgoResult> {
  const n = graph.nodes.size;
  const label = (x: NodeId): string =>
    nodeLabel(graph, graph.nodes.get(x) ?? { id: x });
  const { root } = params;
  const { children, parentEdge } = rootedTree(graph, root);
  const LOG = levelsFor(n);

  // ---- Build: BFS from the root for depth[] and up⁰.
  const depth = Array.from({ length: n }, (): number | null => null);
  const up0 = Array.from({ length: n }, (): NodeId | null => null);
  /** up[k][x]: the node 2^k above x, or the root when that is higher. */
  const up: (readonly (NodeId | null)[])[] = [up0];
  const upTable = (k: number): StepEvent => ({
    t: "table",
    name: UP_TABLES[k] ?? "algo.table.up.0",
    values: (up[k] ?? []).map((x) => (x === null ? null : label(x))),
  });
  const depthTable = (): StepEvent => ({
    t: "table",
    name: "algo.table.depth",
    values: [...depth],
  });
  const queue: NodeId[] = [root];
  const queueNow = (): StepEvent => ({
    t: "ds",
    name: "algo.ds.queue",
    items: queue.map(label),
  });

  depth[root] = 0;
  up0[root] = root;
  yield { t: "step", msg: "algo.lca.step.start", args: { root: label(root) } };
  yield { t: "line", n: LINE.init };
  yield { t: "visit", v: root };
  yield { t: "setLabel", v: root, text: "0" };
  yield depthTable();
  yield upTable(0);
  yield queueNow();

  for (let x = queue.shift(); x !== undefined; x = queue.shift()) {
    const below = children[x] ?? [];
    const d = (depth[x] ?? 0) + 1;
    yield {
      t: "step",
      msg: below.length === 0 ? "algo.lca.step.leaf" : "algo.lca.step.take",
      args: below.length === 0 ? { x: label(x) } : { x: label(x), d },
    };
    yield { t: "line", n: LINE.take };
    yield { t: "visit", v: x };
    for (const { e, to } of below) {
      depth[to] = d;
      up0[to] = x;
      queue.push(to);
      yield { t: "examine", e, from: x, to };
      yield { t: "setLabel", v: to, text: String(d) };
    }
    yield { t: "finish", v: x };
    yield depthTable();
    yield upTable(0);
    yield queueNow();
  }

  // ---- Build: every level from the one below it.
  for (let k = 1; k < LOG; k++) {
    const below = up[k - 1] ?? [];
    up.push(below.map((x) => (x === null ? null : (below[x] ?? null))));
    yield {
      t: "step",
      msg: "algo.lca.step.level",
      args: { k, jump: 2 ** k, half: 2 ** (k - 1) },
    };
    yield { t: "line", n: LINE.level };
    yield upTable(k);
  }

  // ---- Query.
  const jump = (k: number, x: NodeId): NodeId => up[k]?.[x] ?? x;
  const depthOf = (x: NodeId): number => depth[x] ?? 0;
  let a = params.u;
  let b = params.v;
  const swapped = depthOf(a) < depthOf(b);
  if (swapped) [a, b] = [b, a];
  yield {
    t: "step",
    msg: swapped ? "algo.lca.step.swap" : "algo.lca.step.query",
    args: {
      u: label(params.u),
      v: label(params.v),
      du: depthOf(params.u),
      dv: depthOf(params.v),
    },
  };
  yield { t: "line", n: LINE.swap };
  yield { t: "visit", v: a };
  yield { t: "visit", v: b };

  const diff = depthOf(a) - depthOf(b);
  for (let k = LOG - 1; k >= 0; k--) {
    if ((diff & (1 << k)) === 0) continue;
    const from = a;
    a = jump(k, a);
    yield {
      t: "step",
      msg: "algo.lca.step.lift",
      args: { from: label(from), to: label(a), jump: 2 ** k, diff },
    };
    yield { t: "line", n: LINE.lift };
    yield { t: "visit", v: a };
    yield { t: "visit", v: b };
  }

  let answer: NodeId;
  if (a === b) {
    answer = a;
    yield {
      t: "step",
      msg: "algo.lca.step.same",
      args: { x: label(a) },
    };
    yield { t: "line", n: LINE.same };
  } else {
    for (let k = LOG - 1; k >= 0; k--) {
      const ja = jump(k, a);
      const jb = jump(k, b);
      if (ja !== jb) {
        yield {
          t: "step",
          msg: "algo.lca.step.both",
          args: { ja: label(ja), jb: label(jb), jump: 2 ** k },
        };
        a = ja;
        b = jb;
      } else {
        yield {
          t: "step",
          msg: "algo.lca.step.keep",
          args: { a: label(a), b: label(b), ja: label(ja), jump: 2 ** k },
        };
      }
      yield { t: "line", n: LINE.both };
      yield { t: "visit", v: a };
      yield { t: "visit", v: b };
    }
    answer = jump(0, a);
    yield {
      t: "step",
      msg: "algo.lca.step.found",
      args: { a: label(a), b: label(b), x: label(answer) },
    };
    yield { t: "line", n: LINE.found };
  }

  /** The edges from x up to the answer, starting at x. */
  const climb = (x: NodeId): EdgeId[] => {
    const edges: EdgeId[] = [];
    for (let y = x; y !== answer; y = jump(0, y)) {
      const e = parentEdge[y];
      if (e === undefined) break;
      edges.push(e);
    }
    return edges;
  };
  const path = [...climb(params.u), ...climb(params.v).reverse()];
  yield { t: "visit", v: answer };
  for (const e of path) yield { t: "select", e };

  const summary = {
    msg: "algo.lca.summary",
    args: {
      u: label(params.u),
      v: label(params.v),
      x: label(answer),
      edges: path.length,
    },
  };
  yield { t: "step", ...summary };
  yield { t: "visit", v: answer };
  return { summary, path, dist: depth.map((d) => d ?? 0) };
}
