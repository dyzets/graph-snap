import { componentName } from "../core/component-name.ts";
import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import { nodeLabel } from "../core/node-label.ts";
import { adjacency } from "./adjacency.ts";
import type { AlgoResult, Algorithm, ParamValues, StepEvent } from "./types.ts";

/** Indexes into `pseudocode`. */
const LINE = { all: 0, enter: 1, down: 3, back: 4, other: 5, low: 6, pop: 8 };

/** A node whose edges are being gone through. */
interface Call {
  readonly v: NodeId;
  /** The edge that led here; undefined for a node the search started from. */
  readonly via: EdgeId | undefined;
  /** The place in the node's edge list to go on from. */
  next: number;
}

/**
 * Strongly connected components (Tarjan). The pseudocode is recursive; the code keeps its
 * own stack of calls, so that a long path cannot overflow the call stack.
 *
 * In the end the selected edges are those inside a component, and the rejected ones are
 * those between two. A tree edge is selected on the way down, before that is known, and is
 * rejected on the way back when the component below it was complete.
 */
export const scc: Algorithm<ParamValues> = {
  id: "scc",
  name: "algo.scc.name",
  category: "connectivity",
  pseudocode: [
    "algo.scc.code.all",
    "algo.scc.code.enter",
    "algo.scc.code.edges",
    "algo.scc.code.down",
    "algo.scc.code.back",
    "algo.scc.code.other",
    "algo.scc.code.low",
    "algo.scc.code.root",
    "algo.scc.code.pop",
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

  /** In the order of entering, from 1; 0 for a node that is new. */
  const num = Array.from({ length: n }, () => 0);
  /** The smallest num known to be reachable inside the component. */
  const low = Array.from({ length: n }, () => 0);
  /** -1 until the component of the node is complete. */
  const groups = Array.from({ length: n }, () => -1);
  const components: string[] = [];
  let time = 0;
  /** Nodes that were entered and are in no component yet. */
  const stack: NodeId[] = [];
  const calls: Call[] = [];

  const tableNow = (name: string, values: readonly number[]): StepEvent => ({
    t: "table",
    name,
    values: values.map((x) => (x === 0 ? null : x)),
  });
  const stackNow = (): StepEvent => ({
    t: "ds",
    name: "algo.ds.stack",
    items: stack.map(label).reverse(),
  });
  const labelNow = (v: NodeId): StepEvent => ({
    t: "setLabel",
    v,
    text: `${String(num[v])}/${String(low[v])}`,
  });

  function* enter(v: NodeId, via?: EdgeId): Generator<StepEvent, void> {
    num[v] = low[v] = ++time;
    stack.push(v);
    calls.push({ v, via, next: 0 });
    yield {
      t: "step",
      msg: "algo.scc.step.enter",
      args: { u: label(v), num: time },
    };
    yield { t: "line", n: LINE.enter };
    yield { t: "visit", v };
    yield labelNow(v);
    yield tableNow("algo.table.num", num);
    yield tableNow("algo.table.low", low);
    yield stackNow();
  }

  /** Inside the current step. */
  function* lower(u: NodeId, to: number): Generator<StepEvent, void> {
    if (to >= (low[u] ?? 0)) return;
    low[u] = to;
    yield labelNow(u);
    yield tableNow("algo.table.low", low);
  }

  function* pop(root: NodeId): Generator<StepEvent, void> {
    const group = components.length;
    const nodes = stack.splice(stack.lastIndexOf(root)).sort((a, b) => a - b);
    for (const v of nodes) groups[v] = group;
    const set = `{${nodes.map(label).join(", ")}}`;
    components.push(`${componentName(group)} ${set}`);
    yield {
      t: "step",
      msg: "algo.scc.step.pop",
      args: { u: label(root), num: num[root] ?? 0, c: componentName(group) },
    };
    yield { t: "line", n: LINE.pop };
    yield { t: "visit", v: root };
    for (const v of nodes) {
      yield { t: "finish", v };
      yield { t: "group", v, group };
    }
    yield stackNow();
    yield { t: "ds", name: "algo.ds.components", items: [...components] };
  }

  /** Back in u, after everything below its tree edge e to v. */
  function* back(u: NodeId, e: EdgeId, v: NodeId): Generator<StepEvent, void> {
    const inside = groups[v] === -1;
    const args = { u: label(u), v: label(v) };
    const old = low[u] ?? 0;
    const other = low[v] ?? 0;
    yield inside
      ? {
          t: "step",
          msg: "algo.scc.step.back",
          args: { ...args, old, other, low: Math.min(old, other) },
        }
      : { t: "step", msg: "algo.scc.step.out", args };
    yield { t: "line", n: LINE.back };
    yield { t: "visit", v: u };
    yield { t: "examine", e, from: u, to: v };
    if (inside) yield* lower(u, other);
    else yield { t: "reject", e, why: "algo.reject.component" };
  }

  for (const start of graph.nodes.keys()) {
    if (num[start] !== 0) continue;
    yield* enter(start);

    for (let call = calls.at(-1); call !== undefined; call = calls.at(-1)) {
      const { v: u, via } = call;
      const edge = neighbors[u]?.[call.next];
      if (edge === undefined) {
        calls.pop();
        if (low[u] === num[u]) yield* pop(u);
        const parent = calls.at(-1);
        if (parent !== undefined && via !== undefined) {
          yield* back(parent.v, via, u);
        }
        continue;
      }

      call.next++;
      const { e, to: v } = edge;
      const args = { u: label(u), v: label(v) };
      const look: StepEvent[] = [
        { t: "visit", v: u },
        { t: "examine", e, from: u, to: v },
      ];

      if (num[v] === 0) {
        yield { t: "step", msg: "algo.scc.step.down", args };
        yield { t: "line", n: LINE.down };
        yield* look;
        yield { t: "select", e };
        yield* enter(v, e);
      } else if (groups[v] === -1) {
        // v can reach u, or its component would be complete: both are in the same one.
        const old = low[u] ?? 0;
        const other = num[v] ?? 0;
        yield {
          t: "step",
          msg: "algo.scc.step.low",
          args: { ...args, old, other, low: Math.min(old, other) },
        };
        yield { t: "line", n: LINE.low };
        yield* look;
        yield { t: "select", e };
        yield* lower(u, other);
      } else {
        yield { t: "step", msg: "algo.scc.step.done", args };
        yield { t: "line", n: LINE.other };
        yield* look;
        yield { t: "reject", e, why: "algo.reject.component" };
      }
    }
  }

  const summary = {
    msg: "algo.scc.summary",
    args: { count: components.length },
  };
  yield { t: "step", ...summary };
  yield { t: "line", n: LINE.all };
  yield {
    t: "ds",
    name: "algo.ds.condensation",
    items: condensation(graph, groups),
  };
  return { summary, groups };
}

/** The edges between components, each pair once, in the order of the input. */
function condensation(graph: Graph, groups: readonly number[]): string[] {
  const pairs = new Set<string>();
  for (const { u, v } of graph.edges.values()) {
    const from = groups[u] ?? -1;
    const to = groups[v] ?? -1;
    if (from !== to) pairs.add(`${componentName(from)} → ${componentName(to)}`);
  }
  return [...pairs];
}
