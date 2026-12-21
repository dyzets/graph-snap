import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { hld } from "../../../src/algorithms/hld.ts";
import type { Graph, NodeId } from "../../../src/core/graph.ts";
import { treeParents } from "../../oracles/tree-parents.ts";
import { treePath } from "../../oracles/tree-path.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { isAncestor, lastTable } from "../../support/tree-input.ts";
import { TREE_SHAPES, treeArb } from "../../support/trees.ts";

const inputArb = treeArb({ maxNodes: 16 }).chain((graph) => {
  const node = fc.nat({ max: graph.nodes.size - 1 });
  return fc.record({
    graph: fc.constant(graph),
    root: node,
    query: fc.option(fc.tuple(node, node), { nil: undefined }),
  });
});

function check(
  graph: Graph,
  root: NodeId,
  query: readonly [NodeId, NodeId] | undefined,
): void {
  const run = collect(hld.run(graph, { root, u: query?.[0], v: query?.[1] }));
  const n = graph.nodes.size;
  const { parent } = treeParents(graph, root);
  const nodes = [...graph.nodes.keys()];
  const subtree = (v: NodeId) => nodes.filter((w) => isAncestor(parent, v, w));
  const pos = lastTable(run, "algo.table.pos").map(Number);
  const chain = run.result.groups ?? [];

  // The heavy child has the largest subtree; a tie goes to the earlier edge.
  const heavyOf = new Map<NodeId, NodeId>();
  for (const v of nodes) {
    let best: NodeId | undefined;
    for (const { u, v: w } of graph.edges.values()) {
      const child =
        u === v && parent[w] === v
          ? w
          : w === v && parent[u] === v
            ? u
            : undefined;
      if (child === undefined) continue;
      if (best === undefined || subtree(child).length > subtree(best).length) {
        best = child;
      }
    }
    if (best !== undefined) heavyOf.set(v, best);
  }
  for (const v of nodes) {
    const p = parent[v];
    const sameChain = p !== undefined && heavyOf.get(p) === v;
    expect(sameChain ? chain[v] === chain[p] : true).toBe(true);
    if (p !== undefined && !sameChain) expect(chain[v]).not.toBe(chain[p]);
  }

  // Each chain is a range of positions that starts at its head, the highest node.
  for (const c of new Set(chain)) {
    const members = nodes.filter((v) => chain[v] === c);
    const places = members.map((v) => pos[v] ?? -1).sort((a, b) => a - b);
    expect(places).toEqual(places.map((_, i) => (places[0] ?? 0) + i));
    const top = members.find((v) => pos[v] === places[0]);
    expect(members.every((v) => isAncestor(parent, top ?? -1, v))).toBe(true);
  }
  // Each subtree is the range pos[v] .. pos[v] + size − 1.
  for (const v of nodes) {
    const places = subtree(v)
      .map((w) => pos[w] ?? -1)
      .sort((a, b) => a - b);
    expect(places).toEqual(places.map((_, i) => (pos[v] ?? 0) + i));
  }
  // At most ⌊log₂ n⌋ light edges from the root to any node.
  for (const v of nodes) {
    let light = 0;
    for (let x = v, p = parent[v]; p !== undefined; x = p, p = parent[p]) {
      if (chain[x] !== chain[p]) light++;
    }
    expect(light).toBeLessThanOrEqual(Math.floor(Math.log2(n)));
  }
  expect(eventsOf(run, "select")).toHaveLength(
    run.result.treeEdges?.length ?? -1,
  );

  // A query examines exactly the tree path in its last step.
  if (query !== undefined) {
    const lastStep = run.events.findLastIndex(({ t }) => t === "step");
    const examined = run.events
      .slice(lastStep)
      .flatMap((event) => (event.t === "examine" ? [event.e] : []));
    expect(examined.sort((a, b) => a - b)).toEqual(
      treePath(graph, query[0], query[1]).sort((a, b) => a - b),
    );
  }
}

describe("heavy-light decomposition", () => {
  it("passes the oracle checks on random trees", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, root, query }) => {
        check(graph, root, query);
      }),
    );
  });

  it.each(TREE_SHAPES)(
    "passes them on a %s for every root and pair",
    (_, graph) => {
      for (const root of graph.nodes.keys()) {
        check(graph, root, undefined);
        for (const u of graph.nodes.keys()) {
          for (const v of graph.nodes.keys()) check(graph, root, [u, v]);
        }
      }
    },
  );
});
