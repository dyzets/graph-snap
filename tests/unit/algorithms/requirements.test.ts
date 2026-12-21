import { expect, it } from "vitest";
import { bfs } from "../../../src/algorithms/bfs.ts";
import { runProblem } from "../../../src/algorithms/requirements.ts";
import { englishOf } from "../../support/algorithm-run.ts";
import { buildGraph, type GraphSpec } from "../../support/build-graph.ts";

const negative: GraphSpec = { n: 2, weighted: true, edges: [[0, 1, -1]] };

it.each<[string, typeof bfs.requires, GraphSpec, string | undefined]>([
  ["no nodes", {}, { n: 0 }, "algo.problem.noNodes"],
  ["no requirement", {}, negative, undefined],
  ["directed", { directed: true }, { n: 1 }, "algo.problem.needsDirected"],
  ["directed, met", { directed: true }, { n: 1, directed: true }, undefined],
  [
    "undirected",
    { directed: false },
    { n: 1, directed: true },
    "algo.problem.needsUndirected",
  ],
  ["undirected, met", { directed: false }, { n: 1 }, undefined],
  ["negative edge", { nonNegative: true }, negative, "algo.problem.negative"],
  [
    "hidden negative edge (D20)",
    { nonNegative: true },
    { ...negative, weighted: false },
    undefined,
  ],
  [
    "weight 0",
    { nonNegative: true },
    { ...negative, edges: [[0, 1, 0]] },
    undefined,
  ],
  ["tree, one node", { tree: true }, { n: 1 }, undefined],
  [
    "tree, path",
    { tree: true },
    {
      n: 3,
      edges: [
        [0, 1],
        [2, 1],
      ],
    },
    undefined,
  ],
  [
    "tree on a directed graph (D70)",
    { tree: true },
    { n: 2, directed: true, edges: [[0, 1]] },
    "algo.problem.needsUndirected",
  ],
  [
    "tree, disconnected",
    { tree: true },
    { n: 3, edges: [[0, 1]] },
    "algo.problem.treeDisconnected",
  ],
  [
    "tree, n − 1 edges but a cycle and an isolated node",
    { tree: true },
    {
      n: 4,
      edges: [
        [0, 1],
        [1, 2],
        [2, 0],
      ],
    },
    "algo.problem.treeDisconnected",
  ],
  [
    "tree, cycle",
    { tree: true },
    {
      n: 3,
      edges: [
        [0, 1],
        [1, 2],
        [2, 0],
      ],
    },
    "algo.problem.treeCycle",
  ],
  [
    "tree, self-loop",
    { tree: true },
    { n: 1, edges: [[0, 0]] },
    "algo.problem.treeCycle",
  ],
  [
    "tree, multi-edge",
    { tree: true },
    {
      n: 2,
      edges: [
        [0, 1],
        [1, 0],
      ],
    },
    "algo.problem.treeCycle",
  ],
  [
    "tree with a negative edge",
    { tree: true, nonNegative: true },
    { n: 2, weighted: true, edges: [[0, 1, -1]] },
    "algo.problem.negative",
  ],
])("%s", (_, requires, graph, expected) => {
  const problem = runProblem(buildGraph(graph), { ...bfs, requires });
  expect(problem).toBe(expected);
  if (problem !== undefined) expect(englishOf(problem)).toBeDefined();
});
