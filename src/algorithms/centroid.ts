import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import type { I18nMessage } from "../core/i18n-key.ts";
import { nodeLabel } from "../core/node-label.ts";
import { postorder, rootedTree } from "./rooted-tree.ts";
import type { AlgoResult, Algorithm, ParamValues, StepEvent } from "./types.ts";

/** Indexes into `pseudocode`. */
const LINE = { size: 0, part: 1, pick: 2 };

/**
 * The centroids of a tree (D76): the nodes whose removal leaves no part of more than n / 2
 * nodes. There are one or two, and two are joined by an edge.
 */
export const centroid: Algorithm<ParamValues> = {
  id: "centroid",
  name: "algo.centroid.name",
  category: "tree",
  pseudocode: [
    "algo.centroid.code.size",
    "algo.centroid.code.part",
    "algo.centroid.code.pick",
  ],
  requires: { tree: true },
  params: [],
  run,
};

function* run(graph: Graph): Generator<StepEvent, AlgoResult> {
  const n = graph.nodes.size;
  const label = (v: NodeId): string =>
    nodeLabel(graph, graph.nodes.get(v) ?? { id: v });
  const tree = rootedTree(graph, 0);
  const { children } = tree;

  const size = Array.from({ length: n }, (): number | null => null);
  const maxPart = Array.from({ length: n }, (): number | null => null);
  const tablesNow = (): StepEvent[] => [
    { t: "table", name: "algo.table.size", values: [...size] },
    { t: "table", name: "algo.table.maxPart", values: [...maxPart] },
  ];

  for (const v of postorder(tree)) {
    const below = children[v] ?? [];
    const s = 1 + below.reduce((sum, { to }) => sum + (size[to] ?? 0), 0);
    size[v] = s;
    yield {
      t: "step",
      msg:
        below.length === 0
          ? "algo.centroid.step.leaf"
          : "algo.centroid.step.size",
      args:
        below.length === 0
          ? { v: label(v) }
          : { v: label(v), size: s, children: below.length },
    };
    yield { t: "line", n: LINE.size };
    yield { t: "visit", v };
    yield* tablesNow();
  }

  for (let v = 0; v < n; v++) {
    const above = n - (size[v] ?? 0);
    const largestChild = Math.max(
      0,
      ...(children[v] ?? []).map(({ to }) => size[to] ?? 0),
    );
    const part = Math.max(above, largestChild);
    maxPart[v] = part;
    yield {
      t: "step",
      msg: "algo.centroid.step.part",
      args: { v: label(v), above, below: largestChild, part },
    };
    yield { t: "line", n: LINE.part };
    yield { t: "visit", v };
    yield { t: "setLabel", v, text: String(part) };
    yield* tablesNow();
  }

  const found = [...graph.nodes.keys()].filter(
    (v) => 2 * (maxPart[v] ?? n) <= n,
  );
  const [a, b] = found;
  const between: EdgeId | undefined =
    a === undefined || b === undefined
      ? undefined
      : [...graph.edges.values()].find(
          ({ u, v }) => (u === a && v === b) || (u === b && v === a),
        )?.id;

  const summary: I18nMessage =
    a !== undefined && b !== undefined
      ? {
          msg: "algo.centroid.summaryTwo",
          args: { a: label(a), b: label(b), half: n / 2 },
        }
      : {
          msg: "algo.centroid.summary",
          args: { a: label(a ?? 0), half: n / 2 },
        };
  yield { t: "step", ...summary };
  yield { t: "line", n: LINE.pick };
  for (const v of found) yield { t: "finish", v };
  if (between !== undefined) yield { t: "select", e: between };
  return { summary, sequence: found };
}
