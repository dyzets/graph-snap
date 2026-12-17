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
])("%s", (_, requires, graph, expected) => {
  const problem = runProblem(buildGraph(graph), { ...bfs, requires });
  expect(problem).toBe(expected);
  if (problem !== undefined) expect(englishOf(problem)).toBeDefined();
});
