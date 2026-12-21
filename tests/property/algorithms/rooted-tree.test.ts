import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { postorder, rootedTree } from "../../../src/algorithms/rooted-tree.ts";
import { treeParents } from "../../oracles/tree-parents.ts";
import { TREE_SHAPES, treeArb } from "../../support/trees.ts";
import type { Graph, NodeId } from "../../../src/core/graph.ts";

const inputArb = treeArb().chain((graph) =>
  fc.record({
    graph: fc.constant(graph),
    root: fc.nat({ max: graph.nodes.size - 1 }),
  }),
);

/** Every property the helper must have, checked against the BFS oracle. */
function check(graph: Graph, root: NodeId): void {
  const tree = rootedTree(graph, root);
  const oracle = treeParents(graph, root);
  const n = graph.nodes.size;
  expect(tree.parent).toEqual(oracle.parent);
  expect(tree.depth).toEqual(oracle.depth);

  // Children: the neighbors other than the parent, in edge order (spec 4.2).
  for (let v = 0; v < n; v++) {
    const expected: NodeId[] = [];
    for (const { u, v: w } of graph.edges.values()) {
      if (u === v && oracle.parent[w] === v) expected.push(w);
      if (w === v && oracle.parent[u] === v) expected.push(u);
    }
    expect(tree.children[v]?.map(({ to }) => to)).toEqual(expected);
  }
  for (const [v, edge] of tree.parentEdge.entries()) {
    if (v === root) continue;
    const ends = edge === undefined ? undefined : graph.edges.get(edge);
    expect([ends?.u, ends?.v].sort()).toEqual([v, oracle.parent[v]].sort());
  }

  // Preorder: a permutation where each subtree is a contiguous range that starts at its
  // root, with children in order. This pins it down to the one DFS preorder.
  const place = new Map(tree.preorder.map((v, i) => [v, i]));
  expect(place.size).toBe(n);
  expect(tree.preorder[0]).toBe(root);
  for (let v = 0; v < n; v++) {
    const inside: number[] = [];
    for (let w = 0; w < n; w++) {
      let up: NodeId | undefined = w;
      while (up !== undefined && up !== v) up = oracle.parent[up];
      if (up === v) inside.push(place.get(w) ?? -1);
    }
    const start = place.get(v) ?? -1;
    expect(Math.min(...inside)).toBe(start);
    expect(Math.max(...inside)).toBe(start + inside.length - 1);
    const childPlaces = (tree.children[v] ?? []).map(
      ({ to }) => place.get(to) ?? -1,
    );
    expect(childPlaces).toEqual([...childPlaces].sort((a, b) => a - b));
  }

  // Post-order: each subtree is a contiguous range that ends at its root, children in order.
  const post = postorder(tree);
  const after = new Map(post.map((v, i) => [v, i]));
  expect(after.size).toBe(n);
  for (let v = 0; v < n; v++) {
    const inside: number[] = [];
    for (let w = 0; w < n; w++) {
      let up: NodeId | undefined = w;
      while (up !== undefined && up !== v) up = oracle.parent[up];
      if (up === v) inside.push(after.get(w) ?? -1);
    }
    const end = after.get(v) ?? -1;
    expect(Math.max(...inside)).toBe(end);
    expect(Math.min(...inside)).toBe(end - inside.length + 1);
    const childEnds = (tree.children[v] ?? []).map(
      ({ to }) => after.get(to) ?? -1,
    );
    expect(childEnds).toEqual([...childEnds].sort((a, b) => a - b));
  }
}

describe("rootedTree", () => {
  it("matches the BFS oracle on random trees", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, root }) => {
        check(graph, root);
      }),
    );
  });

  it.each(TREE_SHAPES)(
    "matches the oracle on a %s from every root",
    (_, graph) => {
      for (const root of graph.nodes.keys()) check(graph, root);
    },
  );
});
