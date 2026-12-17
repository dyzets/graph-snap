import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Graph } from "../../../src/core/graph.ts";
import { validateGraph } from "../../../src/core/validate-graph.ts";
import { graphArb } from "../../support/arbitraries.ts";

const kinds = (graph: Graph): string[] =>
  validateGraph(graph).map((problem) => problem.kind);

describe("validateGraph on generated graphs", () => {
  // Guards the generator that later tests (commands, algorithms) rely on.
  it("accepts every graph the generator produces", async () => {
    await fc.assert(
      fc.property(graphArb(), (graph) => {
        expect(validateGraph(graph)).toEqual([]);
      }),
    );
  });

  it("catches a node removed without renumbering the ones after it (D16)", async () => {
    const arb = graphArb().chain((graph) =>
      fc.tuple(
        fc.constant(graph),
        fc.nat({ max: Math.max(0, graph.nodes.size - 2) }),
      ),
    );
    await fc.assert(
      fc.property(arb, ([graph, removed]) => {
        fc.pre(graph.nodes.size >= 2);
        const nodes = new Map(graph.nodes);
        nodes.delete(removed);
        expect(kinds({ ...graph, nodes })).toContain("node-key-out-of-range");
      }),
    );
  });

  it("catches an edge left pointing at a removed node", async () => {
    await fc.assert(
      fc.property(graphArb(), (graph) => {
        const last = graph.nodes.size - 1;
        const touchesLast = [...graph.edges.values()].some(
          (e) => e.u === last || e.v === last,
        );
        fc.pre(touchesLast);
        const nodes = new Map(graph.nodes);
        nodes.delete(last);
        expect(kinds({ ...graph, nodes })).toContain("edge-endpoint-missing");
      }),
    );
  });

  it("catches a nextEdgeId that would reuse an existing EdgeId", async () => {
    await fc.assert(
      fc.property(graphArb(), (graph) => {
        fc.pre(graph.edges.size > 0);
        const nextEdgeId = Math.max(...graph.edges.keys());
        expect(kinds({ ...graph, nextEdgeId })).toEqual([
          "next-edge-id-too-small",
        ]);
      }),
    );
  });

  it("catches a weighted graph with a weight removed", async () => {
    await fc.assert(
      fc.property(graphArb({ weighted: true }), (graph) => {
        const first = graph.edges.values().next();
        fc.pre(first.done !== true);
        const { id, u, v } = first.value;
        const edge = { id, u, v };
        const edges = new Map(graph.edges).set(edge.id, edge);
        expect(kinds({ ...graph, edges })).toEqual(["edge-weight-missing"]);
      }),
    );
  });
});
