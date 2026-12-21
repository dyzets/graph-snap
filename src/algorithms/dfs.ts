import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import { nodeLabel } from "../core/node-label.ts";
import { adjacency } from "./adjacency.ts";
import type { AlgoResult, Algorithm, EdgeKind, StepEvent } from "./types.ts";

// A type, because an interface would not fit ParamValues in the registry.
export type DfsParams = { readonly source: NodeId };

/** Indexes into `pseudocode`. */
const LINE = { enter: 0, edges: 1, used: 2, tree: 3, other: 4, leave: 5 };

/**
 * Depth-first search from one node, with entry and exit times and the kind of every edge it
 * meets. The pseudocode is recursive; the code keeps its own stack, so that a long path
 * cannot overflow the call stack.
 */
export const dfs: Algorithm<DfsParams> = {
  id: "dfs",
  name: "algo.dfs.name",
  category: "traversal",
  pseudocode: [
    "algo.dfs.code.enter",
    "algo.dfs.code.edges",
    "algo.dfs.code.used",
    "algo.dfs.code.tree",
    "algo.dfs.code.other",
    "algo.dfs.code.leave",
  ],
  requires: {},
  params: [{ key: "source", name: "algo.param.source", kind: "node" }],
  run,
};

function* run(
  graph: Graph,
  { source }: DfsParams,
): Generator<StepEvent, AlgoResult> {
  const n = graph.nodes.size;
  const label = (v: NodeId): string =>
    nodeLabel(graph, graph.nodes.get(v) ?? { id: v });
  const neighbors = adjacency(graph);

  const entry = Array.from({ length: n }, (): number | null => null);
  const exit = Array.from({ length: n }, (): number | null => null);
  let time = 0;
  let visited = 0;
  const treeEdges: EdgeId[] = [];
  /** Undirected edges come up at both ends, and count at the first one only. */
  const used = new Set<EdgeId>();
  /** `next` is the place in the node's edge list to go on from. */
  const stack: { readonly v: NodeId; next: number }[] = [];

  const stackNow = (): StepEvent => ({
    t: "ds",
    name: "algo.ds.stack",
    items: stack.map(({ v }) => label(v)).reverse(),
  });
  const entryNow = (): StepEvent => ({
    t: "table",
    name: "algo.table.in",
    values: [...entry],
  });
  const exitNow = (): StepEvent => ({
    t: "table",
    name: "algo.table.out",
    values: [...exit],
  });

  function* enter(v: NodeId): Generator<StepEvent, void> {
    entry[v] = ++time;
    visited++;
    stack.push({ v, next: 0 });
    yield {
      t: "step",
      msg: "algo.dfs.step.enter",
      args: { u: label(v), time },
    };
    yield { t: "line", n: LINE.enter };
    yield { t: "visit", v };
    yield { t: "setLabel", v, text: `${String(time)}/` };
    yield entryNow();
    yield exitNow();
    yield stackNow();
  }

  /** For an edge to a node that was entered before. */
  const kindTo = (u: NodeId, v: NodeId): Exclude<EdgeKind, "tree"> => {
    if (exit[v] === null) return "back";
    return (entry[v] ?? 0) > (entry[u] ?? 0) ? "forward" : "cross";
  };

  yield* enter(source);
  for (let top = stack.at(-1); top !== undefined; top = stack.at(-1)) {
    const u = top.v;
    const edge = neighbors[u]?.[top.next];

    if (edge === undefined) {
      stack.pop();
      exit[u] = ++time;
      yield {
        t: "step",
        msg: "algo.dfs.step.leave",
        args: { u: label(u), time },
      };
      yield { t: "line", n: LINE.leave };
      yield { t: "finish", v: u };
      yield {
        t: "setLabel",
        v: u,
        text: `${String(entry[u])}/${String(time)}`,
      };
      yield exitNow();
      yield stackNow();
      continue;
    }

    top.next++;
    const { e, to } = edge;
    if (to === u) continue; // Self-loops are skipped (spec 4.2).
    const args = { u: label(u), v: label(to) };
    const look: StepEvent[] = [
      { t: "visit", v: u },
      { t: "examine", e, from: u, to },
    ];

    if (used.has(e)) {
      yield { t: "step", msg: "algo.dfs.step.used", args };
      yield { t: "line", n: LINE.used };
      yield* look;
      continue;
    }
    if (!graph.directed) used.add(e);

    if (entry[to] === null) {
      treeEdges.push(e);
      yield { t: "step", msg: "algo.dfs.step.tree", args };
      yield { t: "line", n: LINE.tree };
      yield* look;
      yield { t: "select", e };
      yield { t: "edgeKind", e, kind: "tree" };
      yield* enter(to);
      continue;
    }

    const kind = kindTo(u, to);
    yield { t: "step", msg: `algo.dfs.step.${kind}`, args };
    yield { t: "line", n: LINE.other };
    yield* look;
    yield { t: "reject", e, why: `algo.reject.${kind}` };
    yield { t: "edgeKind", e, kind };
  }

  const summary = {
    msg: "algo.dfs.summary",
    args: { source: label(source), visited, n },
  };
  yield { t: "step", ...summary };
  return { summary, treeEdges };
}
