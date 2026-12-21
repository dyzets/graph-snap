import { describe, expect, it } from "vitest";
import { rootedTree } from "../../../src/algorithms/rooted-tree.ts";
import { buildGraph } from "../../support/build-graph.ts";

describe("rootedTree", () => {
  // 1 is the root; its children in edge order are 3, 0, 4. Edge ids: 0:1–3, 1:0–1, 2:3–2, 3:4–1.
  const graph = buildGraph({
    n: 5,
    edges: [
      [1, 3],
      [0, 1],
      [3, 2],
      [4, 1],
    ],
  });

  it("takes children in edge order, and visits in preorder", () => {
    const tree = rootedTree(graph, 1);
    expect(tree.root).toBe(1);
    expect(tree.parent).toEqual([1, undefined, 3, 1, 1]);
    expect(tree.parentEdge).toEqual([1, undefined, 2, 0, 3]);
    expect(tree.depth).toEqual([1, 0, 2, 1, 1]);
    expect(tree.children.map((list) => list.map(({ to }) => to))).toEqual([
      [],
      [3, 0, 4],
      [],
      [2],
      [],
    ]);
    expect(tree.preorder).toEqual([1, 3, 2, 0, 4]);
  });

  it("roots a single node", () => {
    const tree = rootedTree(buildGraph({ n: 1 }), 0);
    expect(tree.parent).toEqual([undefined]);
    expect(tree.depth).toEqual([0]);
    expect(tree.preorder).toEqual([0]);
  });

  it("does not overflow the stack on a path of 2,000 nodes", () => {
    const path = buildGraph({
      n: 2000,
      edges: Array.from({ length: 1999 }, (_, i) => [i, i + 1] as const),
    });
    const tree = rootedTree(path, 0);
    expect(tree.depth[1999]).toBe(1999);
    expect(tree.preorder).toEqual(Array.from({ length: 2000 }, (_, i) => i));
  });
});
