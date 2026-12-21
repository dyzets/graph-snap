import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { centroidDecomposition } from "../../../src/algorithms/centroid-decomposition.ts";
import type { Graph, NodeId } from "../../../src/core/graph.ts";
import { bruteCentroids } from "../../oracles/largest-part.ts";
import { treePath } from "../../oracles/tree-path.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { TREE_SHAPES, treeArb } from "../../support/trees.ts";

/** The nodes joined to `start` without passing a node in `gone`, by BFS. */
function partOf(graph: Graph, start: NodeId, gone: ReadonlySet<NodeId>) {
  const part = new Set([start]);
  const queue = [start];
  for (let x = queue.shift(); x !== undefined; x = queue.shift()) {
    for (const { u, v } of graph.edges.values()) {
      const other = u === x ? v : v === x ? u : undefined;
      if (other !== undefined && !gone.has(other) && !part.has(other)) {
        part.add(other);
        queue.push(other);
      }
    }
  }
  return part;
}

function check(graph: Graph): void {
  const run = collect(centroidDecomposition.run(graph, {}));
  const order = run.result.sequence ?? [];
  const level = run.result.groups ?? [];
  const n = graph.nodes.size;
  expect([...order].sort((a, b) => a - b)).toEqual([...graph.nodes.keys()]);

  // Each chosen node is a centroid of the part it was chosen in.
  const gone = new Set<NodeId>();
  for (const c of order) {
    expect(bruteCentroids(graph, partOf(graph, c, gone))).toContain(c);
    gone.add(c);
  }

  // The defining property: a path holds exactly one node of its smallest level.
  for (const u of graph.nodes.keys()) {
    for (const v of graph.nodes.keys()) {
      if (u >= v) continue;
      const nodes = new Set([u, v]);
      for (const e of treePath(graph, u, v)) {
        const edge = graph.edges.get(e);
        if (edge !== undefined) nodes.add(edge.u).add(edge.v);
      }
      const levels = [...nodes].map((x) => level[x] ?? -1);
      const lowest = Math.min(...levels);
      expect(levels.filter((l) => l === lowest)).toHaveLength(1);
    }
  }

  expect(Math.max(...level)).toBeLessThanOrEqual(Math.floor(Math.log2(n)));
  const rejected = eventsOf(run, "reject").map(({ e }) => e);
  expect(rejected.sort((a, b) => a - b)).toEqual(
    [...graph.edges.keys()].sort((a, b) => a - b),
  );
}

describe("centroid decomposition", () => {
  it("chooses centroids, with levels that separate every path", async () => {
    await fc.assert(
      fc.property(treeArb({ maxNodes: 16 }), (graph) => {
        check(graph);
      }),
    );
  });

  it.each(TREE_SHAPES)("agrees on a %s", (_, graph) => {
    check(graph);
  });
});
