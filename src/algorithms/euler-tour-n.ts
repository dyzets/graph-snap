import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import { nodeLabel } from "../core/node-label.ts";
import { lastItems } from "./list-tail.ts";
import { rootedTree } from "./rooted-tree.ts";
import type { AlgoResult, Algorithm, StepEvent } from "./types.ts";

export type EulerTourNParams = { readonly root: NodeId };

/** Indexes into `pseudocode`. */
const LINE = { enter: 0, children: 1, leave: 2 };

/**
 * The Euler tour of n nodes, or subtree flattening (D73): the preorder of a DFS, where the
 * subtree of v is exactly the places tin[v] .. tout[v]. Its own stack, as in the 2n − 1 tour.
 */
export const eulerTourN: Algorithm<EulerTourNParams> = {
  id: "euler-tour-n",
  name: "algo.eulerTourN.name",
  category: "tree",
  pseudocode: [
    "algo.eulerTourN.code.enter",
    "algo.eulerTourN.code.children",
    "algo.eulerTourN.code.leave",
  ],
  requires: { tree: true },
  params: [{ key: "root", name: "algo.param.root", kind: "node" }],
  run,
};

function* run(
  graph: Graph,
  { root }: EulerTourNParams,
): Generator<StepEvent, AlgoResult> {
  const n = graph.nodes.size;
  const label = (v: NodeId): string =>
    nodeLabel(graph, graph.nodes.get(v) ?? { id: v });
  const { children, parent, parentEdge } = rootedTree(graph, root);

  const order: NodeId[] = [];
  const tin = Array.from({ length: n }, (): number | null => null);
  const tout = Array.from({ length: n }, (): number | null => null);

  const tables = (): StepEvent[] => [
    { t: "table", name: "algo.table.tin", values: [...tin] },
    { t: "table", name: "algo.table.tout", values: [...tout] },
    { t: "ds", name: "algo.ds.preorder", items: lastItems(order.map(label)) },
  ];

  /** The step of entering v, by the edge e from its parent unless v is the root. */
  function* enter(v: NodeId, e?: EdgeId): Generator<StepEvent, void> {
    order.push(v);
    // Places count from 1 (D71).
    const at = order.length;
    tin[v] = at;
    const p = parent[v];
    if (e === undefined || p === undefined) {
      yield {
        t: "step",
        msg: "algo.eulerTourN.step.start",
        args: { root: label(v) },
      };
    } else {
      yield {
        t: "step",
        msg: "algo.eulerTourN.step.enter",
        args: { u: label(p), v: label(v), at },
      };
    }
    yield { t: "line", n: LINE.enter };
    if (e !== undefined) yield { t: "select", e };
    yield { t: "visit", v };
    yield { t: "setLabel", v, text: `${String(at)}/` };
    yield* tables();
  }

  yield* enter(root);
  const stack: { readonly v: NodeId; next: number }[] = [{ v: root, next: 0 }];
  for (let top = stack.at(-1); top !== undefined; top = stack.at(-1)) {
    const v = top.v;
    const child = children[v]?.[top.next];
    if (child !== undefined) {
      top.next++;
      stack.push({ v: child.to, next: 0 });
      yield* enter(child.to, child.e);
      continue;
    }

    stack.pop();
    const last = order.length;
    tout[v] = last;
    yield {
      t: "step",
      msg: "algo.eulerTourN.step.leave",
      args: { v: label(v), tin: tin[v] ?? 0, tout: last },
    };
    yield { t: "line", n: LINE.leave };
    const p = parent[v];
    const e = parentEdge[v];
    if (p !== undefined && e !== undefined) {
      yield { t: "examine", e, from: v, to: p };
    }
    yield { t: "finish", v };
    yield { t: "setLabel", v, text: `${String(tin[v])}/${String(last)}` };
    yield* tables();
  }

  const summary = {
    msg: "algo.eulerTourN.summary",
    args: { root: label(root), n },
  };
  yield { t: "step", ...summary };
  return { summary, treeEdges: [...graph.edges.keys()], sequence: order };
}
