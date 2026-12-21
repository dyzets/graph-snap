import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import type { I18nMessage } from "../core/i18n-key.ts";
import { nodeLabel } from "../core/node-label.ts";
import { lastItems } from "./list-tail.ts";
import { postorder, rootedTree } from "./rooted-tree.ts";
import type { AlgoResult, Algorithm, StepEvent } from "./types.ts";

export type HldParams = {
  readonly root: NodeId;
  readonly u?: NodeId | undefined;
  readonly v?: NodeId | undefined;
};

/** Indexes into `pseudocode`. */
const LINE = {
  size: 0,
  enter: 1,
  heavy: 2,
  light: 3,
  query: 4,
  segment: 5,
  last: 6,
};

/**
 * Heavy-light decomposition (D78): every node continues the chain of its parent through
 * its largest child, so a path from the root crosses at most log₂ n light edges. Positions
 * follow the chains, so each chain and each subtree is a range of the base array. With
 * both u and v, the path between them is split into segments of chains.
 */
export const hld: Algorithm<HldParams> = {
  id: "hld",
  name: "algo.hld.name",
  category: "tree",
  pseudocode: [
    "algo.hld.code.size",
    "algo.hld.code.enter",
    "algo.hld.code.heavy",
    "algo.hld.code.light",
    "algo.hld.code.query",
    "algo.hld.code.segment",
    "algo.hld.code.last",
  ],
  requires: { tree: true },
  params: [
    { key: "root", name: "algo.param.root", kind: "node" },
    { key: "u", name: "algo.param.u", kind: "node", optional: true },
    { key: "v", name: "algo.param.v", kind: "node", optional: true },
  ],
  run,
};

function* run(
  graph: Graph,
  { root, u, v }: HldParams,
): Generator<StepEvent, AlgoResult> {
  const n = graph.nodes.size;
  const label = (x: NodeId): string =>
    nodeLabel(graph, graph.nodes.get(x) ?? { id: x });
  const tree = rootedTree(graph, root);
  const { children, parent, parentEdge } = tree;
  const depthOf = (x: NodeId): number => tree.depth[x] ?? 0;

  // ---- Sizes and heavy children, in post-order.
  const size = Array.from({ length: n }, (): number | null => null);
  const depth = Array.from({ length: n }, (): number | null => null);
  const heavy = Array.from({ length: n }, (): NodeId | null => null);
  const head = Array.from({ length: n }, (): NodeId | null => null);
  const pos = Array.from({ length: n }, (): number | null => null);
  const show = (values: readonly (NodeId | null)[]) =>
    values.map((x) => (x === null ? null : label(x)));
  const tablesNow = (): StepEvent[] => [
    { t: "table", name: "algo.table.size", values: [...size] },
    { t: "table", name: "algo.table.depth", values: [...depth] },
    { t: "table", name: "algo.table.heavy", values: show(heavy) },
    { t: "table", name: "algo.table.head", values: show(head) },
    { t: "table", name: "algo.table.pos", values: [...pos] },
  ];

  for (const x of postorder(tree)) {
    let s = 1;
    let best: NodeId | null = null;
    for (const { to } of children[x] ?? []) {
      const sub = size[to] ?? 0;
      s += sub;
      // Strictly larger: a tie goes to the earlier child (D78).
      if (best === null || sub > (size[best] ?? 0)) best = to;
    }
    size[x] = s;
    depth[x] = depthOf(x);
    heavy[x] = best;
    yield {
      t: "step",
      msg: best === null ? "algo.hld.step.leaf" : "algo.hld.step.size",
      args:
        best === null
          ? { x: label(x) }
          : { x: label(x), size: s, heavy: label(best), sub: size[best] ?? 0 },
    };
    yield { t: "line", n: LINE.size };
    yield { t: "visit", v: x };
    yield* tablesNow();
  }

  // ---- Decompose: heavy child first, so each chain gets consecutive positions.
  const base: NodeId[] = [];
  const chainOf = Array.from({ length: n }, () => 0);
  const heavyEdges: EdgeId[] = [];
  let chains = 0;
  /** `chain` is left out for a light child: it starts a new chain when it is entered. */
  const stack: { readonly x: NodeId; readonly top: NodeId; chain?: number }[] =
    [{ x: root, top: root }];
  for (let item = stack.pop(); item !== undefined; item = stack.pop()) {
    const { x, top } = item;
    // Chains are numbered in the order their heads are entered.
    const chain = item.chain ?? chains++;
    head[x] = top;
    base.push(x);
    // Positions count from 1 (D71).
    pos[x] = base.length;
    chainOf[x] = chain;

    const e = parentEdge[x];
    const p = parent[x];
    if (e === undefined || p === undefined) {
      yield { t: "step", msg: "algo.hld.step.root", args: { x: label(x) } };
      yield { t: "line", n: LINE.enter };
    } else if (top !== x) {
      heavyEdges.push(e);
      yield {
        t: "step",
        msg: "algo.hld.step.heavy",
        args: {
          p: label(p),
          x: label(x),
          top: label(top),
          pos: base.length,
        },
      };
      yield { t: "line", n: LINE.heavy };
      yield { t: "select", e };
    } else {
      yield {
        t: "step",
        msg: "algo.hld.step.light",
        args: { p: label(p), x: label(x), pos: base.length },
      };
      yield { t: "line", n: LINE.light };
      yield { t: "reject", e, why: "algo.reject.light" };
    }
    yield { t: "visit", v: x };
    yield { t: "finish", v: x };
    yield { t: "group", v: x, group: chain };
    yield { t: "setLabel", v: x, text: String(base.length) };
    yield* tablesNow();
    yield { t: "ds", name: "algo.ds.base", items: lastItems(base.map(label)) };

    const below = children[x] ?? [];
    for (let i = below.length - 1; i >= 0; i--) {
      const child = below[i];
      if (child !== undefined && child.to !== heavy[x]) {
        stack.push({ x: child.to, top: child.to });
      }
    }
    // Pushed last, so taken first: the heavy child continues the chain.
    const h = heavy[x] ?? null;
    if (h !== null) stack.push({ x: h, top, chain });
  }

  // ---- Query.
  const warnings: I18nMessage["msg"][] = [];
  let summary: I18nMessage = { msg: "algo.hld.summary", args: { chains } };
  if (u !== undefined && v !== undefined) {
    const headOf = (x: NodeId): NodeId => head[x] ?? x;
    /** Edges from x up to the ancestor `to` on the same chain, and the nodes passed. */
    const along = (x: NodeId, to: NodeId) => {
      const edges: { e: EdgeId; from: NodeId; to: NodeId }[] = [];
      for (let y = x; y !== to;) {
        const e = parentEdge[y];
        const py = parent[y];
        if (e === undefined || py === undefined) break;
        edges.push({ e, from: y, to: py });
        y = py;
      }
      return edges;
    };
    const pathEdges: { e: EdgeId; from: NodeId; to: NodeId }[] = [];
    let a = u;
    let b = v;
    let segments = 0;
    yield {
      t: "step",
      msg: "algo.hld.step.query",
      args: { u: label(u), v: label(v) },
    };
    yield { t: "line", n: LINE.query };
    yield { t: "visit", v: a };
    yield { t: "visit", v: b };

    while (headOf(a) !== headOf(b)) {
      // The one whose head is deeper moves; on a tie, the one that started at u.
      const moveA = depthOf(headOf(a)) >= depthOf(headOf(b));
      const x = moveA ? a : b;
      const h = headOf(x);
      const up = parent[h] ?? h;
      const climbed = along(x, h);
      const light = parentEdge[h];
      segments++;
      yield {
        t: "step",
        msg: "algo.hld.step.segment",
        args: {
          x: label(x),
          head: label(h),
          from: pos[h] ?? 0,
          to: pos[x] ?? 0,
          up: label(up),
        },
      };
      yield { t: "line", n: LINE.segment };
      yield { t: "visit", v: x };
      for (const edge of climbed) yield { t: "examine", ...edge };
      if (light !== undefined) {
        const step = { e: light, from: h, to: up };
        pathEdges.push(...climbed, step);
        yield { t: "examine", ...step };
      }
      if (moveA) a = up;
      else b = up;
    }

    const [low, high] = depthOf(a) >= depthOf(b) ? [a, b] : [b, a];
    const last = along(low, high);
    pathEdges.push(...last);
    segments++;
    yield {
      t: "step",
      msg: "algo.hld.step.last",
      args: {
        a: label(a),
        b: label(b),
        from: Math.min(pos[a] ?? 0, pos[b] ?? 0),
        to: Math.max(pos[a] ?? 0, pos[b] ?? 0),
        lca: label(high),
      },
    };
    yield { t: "line", n: LINE.last };
    yield { t: "visit", v: a };
    yield { t: "visit", v: b };
    for (const edge of last) yield { t: "examine", ...edge };

    summary = {
      msg: "algo.hld.summaryQuery",
      args: { chains, u: label(u), v: label(v), segments, lca: label(high) },
    };
    yield { t: "step", ...summary };
    yield { t: "line", n: LINE.last };
    const onPath = new Set<NodeId>([u, v]);
    for (const edge of pathEdges) {
      onPath.add(edge.from).add(edge.to);
      yield { t: "examine", ...edge };
    }
    for (const x of onPath) yield { t: "visit", v: x };
  } else {
    if (u !== undefined || v !== undefined) {
      warnings.push("algo.warning.hldQueryNeedsBoth");
    }
    yield { t: "step", ...summary };
  }

  return {
    summary,
    treeEdges: heavyEdges,
    groups: chainOf,
    sequence: base,
    ...(warnings.length === 0 ? {} : { warnings }),
  };
}
