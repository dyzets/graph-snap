import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import type { I18nKey, I18nMessage } from "../core/i18n-key.ts";
import { nodeLabel } from "../core/node-label.ts";
import { showNumber } from "../core/show-number.ts";
import type { AlgoResult, Algorithm, ParamValues, StepEvent } from "./types.ts";
import { weightOf } from "./weight.ts";

/** Indexes into `pseudocode`. */
const LINE = { init: 0, sort: 1, same: 3, union: 4, done: 5 };

/**
 * How many of the next edges are listed. The list is sent again at every step, so a whole
 * list of m edges would take m² / 2 entries: 50 million for the largest graph.
 */
const LISTED = 50;

/** A set of the DSU: the nodes of one tree of the forest so far. */
interface NodeSet {
  readonly id: number;
  /** In increasing order. */
  readonly nodes: readonly NodeId[];
  readonly text: string;
}

/**
 * Minimum spanning forest: takes the edges from light to heavy, and keeps each one that
 * joins two trees. Every edge is looked at, so that each gets its mark and its reason.
 */
export const kruskal: Algorithm<ParamValues> = {
  id: "kruskal",
  name: "algo.kruskal.name",
  pseudocode: [
    "algo.kruskal.code.init",
    "algo.kruskal.code.sort",
    "algo.kruskal.code.loop",
    "algo.kruskal.code.same",
    "algo.kruskal.code.union",
    "algo.kruskal.code.done",
  ],
  requires: { directed: false },
  params: [],
  run,
};

function* run(graph: Graph): Generator<StepEvent, AlgoResult> {
  const label = (v: NodeId): string =>
    nodeLabel(graph, graph.nodes.get(v) ?? { id: v });
  const makeSet = (id: number, nodes: readonly NodeId[]): NodeSet => ({
    id,
    nodes,
    text: `{${nodes.map(label).join(", ")}}`,
  });

  /** The set made last comes first, where the panel marks it. */
  let sets = [...graph.nodes.keys()].map((v) => makeSet(v, [v]));
  const setOf = new Map(sets.map((set, v): [NodeId, NodeSet] => [v, set]));
  const treeEdges: EdgeId[] = [];
  let total = 0;

  const setsNow = (): StepEvent => ({
    t: "ds",
    name: "algo.ds.sets",
    items: sets.map(({ text }) => text),
  });

  yield { t: "step", msg: "algo.kruskal.step.init" };
  yield { t: "line", n: LINE.init };
  for (const v of graph.nodes.keys()) yield { t: "group", v, group: v };
  yield setsNow();

  // The sort is stable, so equal weights keep the order of the input (spec 4.2).
  const sorted = [...graph.edges.values()]
    .map(({ id: e, u, v }) => ({ e, u, v, w: weightOf(graph, e) }))
    .sort((a, b) => a.w - b.w);
  const nextEdges = (from: number): StepEvent => ({
    t: "ds",
    name: "algo.ds.nextEdges",
    items: [
      ...sorted
        .slice(from, from + LISTED)
        .map(({ u, v, w }) => `(${showNumber(w)}, ${label(u)}–${label(v)})`),
      ...(sorted.length > from + LISTED ? ["…"] : []),
    ],
  });

  yield { t: "step", msg: "algo.kruskal.step.sort" };
  yield { t: "line", n: LINE.sort };
  yield nextEdges(0);

  for (const [i, { e, u, v, w }] of sorted.entries()) {
    const a = setOf.get(u);
    const b = setOf.get(v);
    const joins = a !== undefined && b !== undefined && a !== b;
    if (joins) total += w;

    const args = { u: label(u), v: label(v), w: showNumber(w) };
    if (joins) {
      yield {
        t: "step",
        msg: "algo.kruskal.step.choose",
        args: { ...args, total: showNumber(total) },
      };
    } else if (u === v) {
      yield {
        t: "step",
        msg: "algo.kruskal.step.selfLoop",
        args: { u: args.u, w: args.w },
      };
    } else {
      yield { t: "step", msg: "algo.kruskal.step.cycle", args };
    }
    yield { t: "line", n: joins ? LINE.union : LINE.same };
    yield { t: "visit", v: u };
    yield { t: "visit", v };
    yield { t: "examine", e, from: u, to: v };
    yield nextEdges(i + 1);

    if (!joins) {
      const why: I18nKey =
        u === v ? "algo.reject.selfLoop" : "algo.reject.cycle";
      yield { t: "reject", e, why };
      continue;
    }

    treeEdges.push(e);
    yield { t: "select", e };
    // The smaller set moves, so that a node changes its set at most log n times.
    const [kept, moved] = a.nodes.length >= b.nodes.length ? [a, b] : [b, a];
    const joined = makeSet(
      kept.id,
      [...kept.nodes, ...moved.nodes].sort((x, y) => x - y),
    );
    for (const node of joined.nodes) setOf.set(node, joined);
    sets = [joined, ...sets.filter((set) => set !== a && set !== b)];
    for (const node of moved.nodes) {
      yield { t: "group", v: node, group: kept.id };
    }
    yield setsNow();
  }

  const connected = sets.length <= 1;
  const args = { edges: treeEdges.length, total: showNumber(total) };
  const summary: I18nMessage = connected
    ? { msg: "algo.kruskal.tree", args }
    : { msg: "algo.kruskal.forest", args: { ...args, trees: sets.length } };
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
