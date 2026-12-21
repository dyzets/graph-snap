import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { eulerTour } from "../../../src/algorithms/euler-tour.ts";
import type { Graph, NodeId } from "../../../src/core/graph.ts";
import { treeParents } from "../../oracles/tree-parents.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import {
  isAncestor,
  lastTable,
  treeWithNodeArb,
} from "../../support/tree-input.ts";
import { TREE_SHAPES } from "../../support/trees.ts";

/** The checks of spec 8.2, with parents from the BFS oracle and no DFS. */
function check(graph: Graph, root: NodeId): void {
  const run = collect(eulerTour.run(graph, { root }));
  const tour = run.result.sequence ?? [];
  const n = graph.nodes.size;
  const { parent } = treeParents(graph, root);

  expect(tour.length).toBe(2 * n - 1);
  expect(tour[0]).toBe(root);
  expect(tour.at(-1)).toBe(root);

  // Neighbors in the tour are joined by an edge, and every edge is crossed twice.
  const crossings = new Map<number, number>();
  for (let i = 1; i < tour.length; i++) {
    const a = tour[i - 1];
    const b = tour[i];
    const joining = [...graph.edges.values()].filter(
      ({ u, v }) => (u === a && v === b) || (u === b && v === a),
    );
    expect(joining).toHaveLength(1);
    const id = joining[0]?.id ?? -1;
    crossings.set(id, (crossings.get(id) ?? 0) + 1);
  }
  expect([...crossings.keys()].sort((a, b) => a - b)).toEqual(
    [...graph.edges.keys()].sort((a, b) => a - b),
  );
  expect([...crossings.values()].every((count) => count === 2)).toBe(true);

  // first and last are the first and last places, from 1 (D71), and their ranges give
  // the ancestors.
  const first = lastTable(run, "algo.table.first");
  const last = lastTable(run, "algo.table.last");
  for (let v = 0; v < n; v++) {
    expect(first[v]).toBe(tour.indexOf(v) + 1);
    expect(last[v]).toBe(tour.lastIndexOf(v) + 1);
  }
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      const inside =
        Number(first[a]) <= Number(first[b]) &&
        Number(first[b]) <= Number(last[a]);
      expect(inside).toBe(isAncestor(parent, a, b));
    }
  }

  // Each node's children come in edge order (spec 4.2).
  for (let v = 0; v < n; v++) {
    const visited = tour.filter(
      (x, i) => parent[x] === v && tour[i - 1] === v && first[x] === i + 1,
    );
    const inEdgeOrder: NodeId[] = [];
    for (const { u, v: w } of graph.edges.values()) {
      if (u === v && parent[w] === v) inEdgeOrder.push(w);
      if (w === v && parent[u] === v) inEdgeOrder.push(u);
    }
    expect(visited).toEqual(inEdgeOrder);
  }

  // The canvas labels are first/last, and every edge is chosen once.
  const labels = new Map(
    eventsOf(run, "setLabel").map(({ v, text }) => [v, text]),
  );
  for (let v = 0; v < n; v++) {
    expect(labels.get(v)).toBe(`${String(first[v])}/${String(last[v])}`);
  }
  expect(eventsOf(run, "select")).toHaveLength(n - 1);
}

describe("euler tour (2n − 1)", () => {
  it("passes the oracle checks on random trees", async () => {
    await fc.assert(
      fc.property(treeWithNodeArb(), ({ graph, root }) => {
        check(graph, root);
      }),
    );
  });

  it.each(TREE_SHAPES)("passes them on a %s from every root", (_, graph) => {
    for (const root of graph.nodes.keys()) check(graph, root);
  });
});
