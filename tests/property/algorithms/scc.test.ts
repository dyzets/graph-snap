import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { scc } from "../../../src/algorithms/scc.ts";
import { strongComponents } from "../../oracles/transitive-closure.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { graphArb } from "../../support/arbitraries.ts";

// Dense graphs are mostly one component, so half of them have few edges.
const inputArb = fc.oneof(
  graphArb({ directed: true }),
  graphArb({ directed: true, maxEdges: 14 }),
);

describe("scc on random graphs", () => {
  it("gives the same components as the transitive closure", async () => {
    await fc.assert(
      fc.property(inputArb, (graph) => {
        const { groups = [], summary } = collect(scc.run(graph, {})).result;
        // Named after their smallest node, like those of the oracle.
        expect(groups.map((group) => groups.indexOf(group))).toEqual(
          strongComponents(graph),
        );
        const numbers = [...new Set(groups)].sort((a, b) => a - b);
        expect(numbers).toEqual(numbers.map((_, i) => i));
        expect(summary.args).toEqual({ count: numbers.length });
      }),
    );
  });

  it("ends with edges inside components selected and the others rejected", async () => {
    await fc.assert(
      fc.property(inputArb, (graph) => {
        const run = collect(scc.run(graph, {}));
        const decided = new Map(
          run.events.flatMap((event) =>
            event.t === "select" || event.t === "reject"
              ? [[event.e, event.t] as const]
              : [],
          ),
        );
        const component = strongComponents(graph);
        expect(decided).toEqual(
          new Map(
            [...graph.edges.values()].map(({ id, u, v }) => [
              id,
              component[u] === component[v] ? "select" : "reject",
            ]),
          ),
        );
      }),
    );
  });

  it("completes a component after all those it leads to", async () => {
    await fc.assert(
      fc.property(inputArb, (graph) => {
        const { groups = [] } = collect(scc.run(graph, {})).result;
        for (const { u, v } of graph.edges.values()) {
          expect(groups[u]).toBeGreaterThanOrEqual(groups[v] ?? NaN);
        }
      }),
    );
  });

  it("enters and finishes every node once", async () => {
    await fc.assert(
      fc.property(inputArb, (graph) => {
        const run = collect(scc.run(graph, {}));
        const all = [...graph.nodes.keys()];
        const finished = eventsOf(run, "finish").map(({ v }) => v);
        expect(finished.sort((a, b) => a - b)).toEqual(all);
        const num = eventsOf(run, "table").findLast(
          ({ name }) => name === "algo.table.num",
        );
        const numbers = (num?.values ?? []).map(Number);
        expect(numbers.sort((a, b) => a - b)).toEqual(all.map((v) => v + 1));
      }),
    );
  });
});
