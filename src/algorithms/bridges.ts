import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import type { I18nKey } from "../core/i18n-key.ts";
import { nodeLabel } from "../core/node-label.ts";
import { adjacency } from "./adjacency.ts";
import type { AlgoResult, Algorithm, ParamValues, StepEvent } from "./types.ts";

/** Indexes into `pseudocode`. */
const LINE = {
  enter: 0,
  edges: 1,
  tree: 2,
  back: 3,
  up: 4,
  bridge: 5,
  cut: 6,
  root: 7,
};

/**
 * Bridges and cut vertices in one DFS with num[] and low[] (D80). Every component gets a
 * DFS of its own, from its smallest node. The pseudocode is recursive; the code keeps its
 * own stack, like Tarjan's (spec 4.2).
 */
export const bridges: Algorithm<ParamValues> = {
  id: "bridges",
  name: "algo.bridges.name",
  category: "connectivity",
  pseudocode: [
    "algo.bridges.code.enter",
    "algo.bridges.code.edges",
    "algo.bridges.code.tree",
    "algo.bridges.code.back",
    "algo.bridges.code.up",
    "algo.bridges.code.bridge",
    "algo.bridges.code.cut",
    "algo.bridges.code.root",
  ],
  requires: { directed: false },
  params: [],
  run,
};

function* run(graph: Graph): Generator<StepEvent, AlgoResult> {
  const n = graph.nodes.size;
  const label = (v: NodeId): string =>
    nodeLabel(graph, graph.nodes.get(v) ?? { id: v });
  const neighbors = adjacency(graph);

  const num = Array.from({ length: n }, (): number | null => null);
  const low = Array.from({ length: n }, (): number | null => null);
  /** Times count from 1, as DFS times do (D71, D80). */
  let time = 1;
  /** An edge counts at its first end only; the other end sees it as used (spec 4.2). */
  const used = new Set<EdgeId>();
  const isBridge = new Set<EdgeId>();
  const isCut = new Set<NodeId>();
  /** `via` is the tree edge the node was entered by; `next` the place in its edge list. */
  const stack: { readonly v: NodeId; readonly via?: EdgeId; next: number }[] =
    [];

  const numOf = (v: NodeId): number => num[v] ?? 0;
  const lowOf = (v: NodeId): number => low[v] ?? 0;
  const labelNow = (v: NodeId): StepEvent => ({
    t: "setLabel",
    v,
    text: `${String(numOf(v))}/${String(lowOf(v))}`,
  });
  const tablesNow = (): StepEvent[] => [
    { t: "table", name: "algo.table.num", values: [...num] },
    { t: "table", name: "algo.table.low", values: [...low] },
    {
      t: "ds",
      name: "algo.ds.stack",
      items: stack.map(({ v }) => label(v)).reverse(),
    },
  ];

  /** The events of entering v; the step itself is the caller's. */
  function* enter(v: NodeId, via?: EdgeId): Generator<StepEvent, void> {
    num[v] = time;
    low[v] = time;
    time++;
    stack.push(via === undefined ? { v, next: 0 } : { v, via, next: 0 });
    yield { t: "visit", v };
    yield labelNow(v);
    yield* tablesNow();
  }

  for (let start = 0; start < n; start++) {
    if (num[start] !== null) continue;
    yield {
      t: "step",
      msg: "algo.bridges.step.root",
      args: { u: label(start) },
    };
    yield { t: "line", n: LINE.enter };
    yield* enter(start);
    let rootChildren = 0;

    for (let top = stack.at(-1); top !== undefined; top = stack.at(-1)) {
      const u = top.v;
      const edge = neighbors[u]?.[top.next];

      if (edge !== undefined) {
        top.next++;
        const { e, to } = edge;
        if (to === u) continue; // Self-loops are skipped (spec 4.2).
        const args = { u: label(u), v: label(to) };
        const look: StepEvent[] = [
          { t: "visit", v: u },
          { t: "examine", e, from: u, to },
        ];
        if (used.has(e)) {
          yield { t: "step", msg: "algo.bridges.step.used", args };
          yield { t: "line", n: LINE.edges };
          yield* look;
          continue;
        }
        used.add(e);
        if (num[to] === null) {
          if (u === start) rootChildren++;
          yield { t: "step", msg: "algo.bridges.step.tree", args };
          yield { t: "line", n: LINE.tree };
          yield* look;
          yield { t: "edgeKind", e, kind: "tree" };
          yield* enter(to, e);
          continue;
        }
        low[u] = Math.min(lowOf(u), numOf(to));
        yield {
          t: "step",
          msg: "algo.bridges.step.back",
          args: { ...args, num: numOf(to), low: lowOf(u) },
        };
        yield { t: "line", n: LINE.back };
        yield* look;
        yield { t: "edgeKind", e, kind: "back" };
        yield labelNow(u);
        yield* tablesNow();
        continue;
      }

      // All edges of u are done: go back to its parent, or finish the root.
      stack.pop();
      const parent = stack.at(-1)?.v;
      const via = top.via;
      if (parent === undefined || via === undefined) {
        const cut = rootChildren >= 2;
        if (cut) isCut.add(u);
        yield {
          t: "step",
          msg: cut ? "algo.bridges.step.rootCut" : "algo.bridges.step.rootDone",
          args: { u: label(u), children: rootChildren },
        };
        yield { t: "line", n: LINE.root };
        yield { t: "visit", v: u };
        if (cut) yield { t: "finish", v: u };
        yield* tablesNow();
        continue;
      }

      low[parent] = Math.min(lowOf(parent), lowOf(u));
      const bridge = lowOf(u) > numOf(parent);
      const cut = lowOf(u) >= numOf(parent) && parent !== start;
      if (bridge) isBridge.add(via);
      const newCut = cut && !isCut.has(parent);
      if (cut) isCut.add(parent);
      const msg: I18nKey =
        bridge && cut
          ? "algo.bridges.step.bridgeCut"
          : bridge
            ? "algo.bridges.step.bridge"
            : cut
              ? "algo.bridges.step.cut"
              : lowOf(u) >= numOf(parent)
                ? "algo.bridges.step.upRoot"
                : "algo.bridges.step.up";
      yield {
        t: "step",
        msg,
        args: {
          u: label(parent),
          v: label(u),
          low: lowOf(u),
          num: numOf(parent),
        },
      };
      yield {
        t: "line",
        n: bridge ? LINE.bridge : cut ? LINE.cut : LINE.up,
      };
      yield { t: "visit", v: parent };
      yield { t: "examine", e: via, from: u, to: parent };
      if (bridge) yield { t: "select", e: via };
      if (newCut) yield { t: "finish", v: parent };
      yield labelNow(parent);
      yield* tablesNow();
    }
  }

  const found = [...graph.edges.keys()].filter((e) => isBridge.has(e));
  const cuts = [...isCut].sort((a, b) => a - b);
  const summary = {
    msg: "algo.bridges.summary",
    args: { bridges: found.length, cuts: cuts.length },
  };
  yield { t: "step", ...summary };
  return { summary, bridges: found, cutVertices: cuts };
}
