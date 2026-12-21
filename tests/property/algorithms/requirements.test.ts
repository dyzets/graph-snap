import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { bfs } from "../../../src/algorithms/bfs.ts";
import { runProblem } from "../../../src/algorithms/requirements.ts";
import { validateGraph } from "../../../src/core/validate-graph.ts";
import { treeParents } from "../../oracles/tree-parents.ts";
import { graphArb } from "../../support/arbitraries.ts";
import { TREE_SHAPES, treeArb } from "../../support/trees.ts";

const needsTree = { ...bfs, requires: { tree: true } } as const;

describe("requires.tree (D70)", () => {
  it("accepts exactly the connected graphs with n − 1 edges", async () => {
    await fc.assert(
      fc.property(
        graphArb({ directed: false, maxEdges: 14 }).filter(
          (graph) => graph.nodes.size > 0,
        ),
        (graph) => {
          const reached = treeParents(graph, 0).depth.every((d) => d >= 0);
          const isTree = reached && graph.edges.size === graph.nodes.size - 1;
          expect(runProblem(graph, needsTree) === undefined).toBe(isTree);
        },
      ),
    );
  });

  it("accepts every random tree, and each is a valid graph", async () => {
    await fc.assert(
      fc.property(treeArb(), (graph) => {
        expect(validateGraph(graph)).toEqual([]);
        expect(runProblem(graph, needsTree)).toBeUndefined();
      }),
    );
  });

  it.each(TREE_SHAPES)("accepts the %s", (_, graph) => {
    expect(validateGraph(graph)).toEqual([]);
    expect(runProblem(graph, needsTree)).toBeUndefined();
  });
});
