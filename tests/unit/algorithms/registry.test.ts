import { describe, expect, it } from "vitest";
import {
  CATEGORIES,
  categoryName,
} from "../../../src/algorithms/categories.ts";
import {
  algorithmGroups,
  algorithms,
} from "../../../src/algorithms/registry.ts";
import { englishOf } from "../../support/algorithm-run.ts";

describe("algorithm groups (D81)", () => {
  it("name every category in en.json", () => {
    expect(
      CATEGORIES.filter((c) => englishOf(categoryName(c)) === undefined),
    ).toEqual([]);
  });

  it("hold every algorithm once, in category order and then registry order", () => {
    const groups = algorithmGroups();
    expect(groups.flatMap((g) => g.algorithms)).toEqual(
      [...algorithms].sort(
        (a, b) =>
          CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category),
      ),
    );
    expect(groups.every((g) => g.algorithms.length > 0)).toBe(true);
  });

  it("put the algorithms where the spec says", () => {
    expect(
      algorithmGroups().map(({ category, algorithms: members }) => [
        category,
        members.map(({ id }) => id),
      ]),
    ).toEqual([
      ["traversal", ["bfs", "dfs"]],
      ["shortestPath", ["dijkstra"]],
      ["order", ["topo"]],
      ["connectivity", ["scc", "bridges"]],
      ["spanningTree", ["kruskal", "prim"]],
      [
        "tree",
        [
          "euler-tour",
          "euler-tour-n",
          "lca",
          "diameter",
          "centroid",
          "centroid-decomposition",
          "hld",
        ],
      ],
    ]);
  });
});
