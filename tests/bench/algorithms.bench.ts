import { expect, it } from "vitest";
import { algorithms } from "../../src/algorithms/registry.ts";
import { collect } from "../support/algorithm-run.ts";
import { buildGraph, type EdgeSpec } from "../support/build-graph.ts";

/** Spec 8.1: generating the events for 200 nodes and 1,000 edges. */
const LIMIT_MS = 500;
const N = 200;
const EDGES = Array.from({ length: 1_000 }, (_, i): EdgeSpec => {
  const u = i % N;
  return [u, (u + 1 + 7 * Math.floor(i / N)) % N, i % 97];
});

/** For algorithms that need a tree (D70): parents spread over the earlier nodes. */
const TREE_EDGES = Array.from({ length: N - 1 }, (_, i): EdgeSpec => [
  Math.floor((i + 1) * 0.6),
  i + 1,
  i % 97,
]);

for (const algorithm of algorithms) {
  it(algorithm.id, async ({ bench }) => {
    const graph = buildGraph({
      n: N,
      edges: algorithm.requires.tree === true ? TREE_EDGES : EDGES,
      weighted: true,
      directed: algorithm.requires.directed ?? false,
    });
    const params = Object.fromEntries(
      // Without the optional ones, such as a target, which would end the run early.
      algorithm.params
        .filter(({ optional = false }) => !optional)
        .map(({ key }, i) => [key, i]),
    );
    const { latency } = await bench(algorithm.id, () => {
      collect(algorithm.run(graph, params));
    }).run();
    expect(latency.p99).toBeLessThan(LIMIT_MS);
  });
}
