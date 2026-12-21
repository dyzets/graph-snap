import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import { nodeLabel } from "../core/node-label.ts";
import { lastItems } from "./list-tail.ts";
import { rootedTree } from "./rooted-tree.ts";
import type { AlgoResult, Algorithm, StepEvent } from "./types.ts";

export type EulerTourParams = { readonly root: NodeId };

/** Indexes into `pseudocode`. */
const LINE = { enter: 0, down: 2, up: 3 };

/**
 * The Euler tour of 2n − 1 nodes (D73): a node is written when the walk enters it and again
 * each time it comes back from a child. Its own stack, so that a long path cannot overflow.
 */
export const eulerTour: Algorithm<EulerTourParams> = {
  id: "euler-tour",
  name: "algo.eulerTour.name",
  category: "tree",
  pseudocode: [
    "algo.eulerTour.code.enter",
    "algo.eulerTour.code.children",
    "algo.eulerTour.code.down",
    "algo.eulerTour.code.up",
  ],
  requires: { tree: true },
  params: [{ key: "root", name: "algo.param.root", kind: "node" }],
  run,
};

function* run(
  graph: Graph,
  { root }: EulerTourParams,
): Generator<StepEvent, AlgoResult> {
  const n = graph.nodes.size;
  const label = (v: NodeId): string =>
    nodeLabel(graph, graph.nodes.get(v) ?? { id: v });
  const { children } = rootedTree(graph, root);

  const tour: NodeId[] = [];
  const first = Array.from({ length: n }, (): number | null => null);
  const last = Array.from({ length: n }, (): number | null => null);

  /** Writes v into the tour, and the events every step ends with. */
  function* append(v: NodeId): Generator<StepEvent, void> {
    tour.push(v);
    // Places count from 1 (D71).
    first[v] ??= tour.length;
    last[v] = tour.length;
    yield { t: "visit", v };
    yield { t: "table", name: "algo.table.first", values: [...first] };
    yield { t: "table", name: "algo.table.last", values: [...last] };
    yield { t: "ds", name: "algo.ds.tour", items: lastItems(tour.map(label)) };
  }
  const span = (v: NodeId): string => `${String(first[v])}/${String(last[v])}`;

  yield {
    t: "step",
    msg: "algo.eulerTour.step.start",
    args: { root: label(root) },
  };
  yield { t: "line", n: LINE.enter };
  yield { t: "setLabel", v: root, text: "1/" };
  yield* append(root);

  /** `next` is the place in the node's children to go on from. */
  const stack: { readonly v: NodeId; next: number }[] = [{ v: root, next: 0 }];
  /** The edge each node on the stack was entered by. */
  const via: EdgeId[] = [];
  for (let top = stack.at(-1); top !== undefined; top = stack.at(-1)) {
    const u = top.v;
    const child = children[u]?.[top.next];
    if (child !== undefined) {
      top.next++;
      const { e, to } = child;
      stack.push({ v: to, next: 0 });
      via.push(e);
      yield {
        t: "step",
        msg: "algo.eulerTour.step.down",
        args: { u: label(u), v: label(to), at: tour.length + 1 },
      };
      yield { t: "line", n: LINE.down };
      yield { t: "select", e };
      yield { t: "setLabel", v: to, text: `${String(tour.length + 1)}/` };
      yield* append(to);
      continue;
    }

    stack.pop();
    const parent = stack.at(-1)?.v;
    const e = via.pop();
    if (parent === undefined || e === undefined) break;
    yield {
      t: "step",
      msg: "algo.eulerTour.step.up",
      args: { u: label(parent), v: label(u), at: tour.length + 1 },
    };
    yield { t: "line", n: LINE.up };
    yield { t: "examine", e, from: u, to: parent };
    yield { t: "finish", v: u };
    yield { t: "setLabel", v: u, text: span(u) };
    yield* append(parent);
  }

  const summary = {
    msg: "algo.eulerTour.summary",
    args: { root: label(root), length: tour.length },
  };
  yield { t: "step", ...summary };
  yield { t: "finish", v: root };
  yield { t: "setLabel", v: root, text: span(root) };
  return { summary, treeEdges: [...graph.edges.keys()], sequence: tour };
}
