import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { dfs } from "../../../src/algorithms/dfs.ts";
import type { Graph, NodeId } from "../../../src/core/graph.ts";
import { floydWarshall } from "../../oracles/floyd-warshall.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { graphArb } from "../../support/arbitraries.ts";

const inputArb = graphArb()
  .filter((graph) => graph.nodes.size > 0)
  .chain((graph) =>
    fc.record({
      graph: fc.constant(graph),
      source: fc.nat({ max: graph.nodes.size - 1 }),
    }),
  );

/** The run, and its final times as [in, out] of every visited node. */
function search(graph: Graph, source: NodeId) {
  const run = collect(dfs.run(graph, { source }));
  const last = (name: string) =>
    eventsOf(run, "table").findLast((table) => table.name === name)?.values ??
    [];
  const [entry, exit] = [last("algo.table.in"), last("algo.table.out")];
  const times = new Map<NodeId, readonly [number, number]>();
  for (const v of graph.nodes.keys()) {
    const [a, b] = [entry[v], exit[v]];
    if (typeof a === "number" && typeof b === "number") times.set(v, [a, b]);
    else expect([a, b]).toEqual([null, null]);
  }
  const timesOf = (v: NodeId): readonly [number, number] =>
    times.get(v) ?? [NaN, NaN];
  /** Whether u's time spans v's: u is an ancestor of v in the tree. */
  const spans = (u: NodeId, v: NodeId): boolean =>
    timesOf(u)[0] < timesOf(v)[0] && timesOf(v)[1] < timesOf(u)[1];
  return { run, times, timesOf, spans, treeEdges: run.result.treeEdges ?? [] };
}

describe("dfs on random graphs", () => {
  it("visits exactly the nodes that can be reached", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, source }) => {
        const { times } = search(graph, source);
        const distance = floydWarshall(graph, () => 1);
        expect([...times.keys()]).toEqual(
          [...graph.nodes.keys()].filter(
            (v) => distance(source, v) !== Infinity,
          ),
        );
      }),
    );
  });

  it("gives every time once, and times of two nodes nest or lie apart", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, source }) => {
        const { times, spans } = search(graph, source);
        const all = [...times.values()].flat().sort((a, b) => a - b);
        expect(all).toEqual(all.map((_, i) => i + 1));
        for (const [u, [inU, outU]] of times) {
          expect(inU).toBeLessThan(outU);
          for (const [v, [inV, outV]] of times) {
            if (u === v) continue;
            expect(spans(u, v) || spans(v, u) || outU < inV || outV < inU).toBe(
              true,
            );
          }
        }
      }),
    );
  });

  it("has a tree rooted at the source, and parents span their children", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, source }) => {
        const { run, times, spans, treeEdges } = search(graph, source);
        const children = eventsOf(run, "select").map(({ e }) => {
          const seen = eventsOf(run, "examine").find((event) => event.e === e);
          if (seen === undefined) throw new Error("selected but not examined");
          expect(spans(seen.from, seen.to)).toBe(true);
          return seen.to;
        });
        expect(children.length).toBe(treeEdges.length);
        // One edge into each visited node but the source: no cycle is possible.
        expect([source, ...children].sort((a, b) => a - b)).toEqual([
          ...times.keys(),
        ]);
      }),
    );
  });

  it("names edges as the definition by times does", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, source }) => {
        const { run, times, timesOf, spans, treeEdges } = search(graph, source);
        const named = eventsOf(run, "edgeKind");
        const kinds = new Map(named.map(({ e, kind }) => [e, kind]));
        // Each edge gets its kind once.
        expect(named.length).toBe(kinds.size);

        for (const { id, u, v } of graph.edges.values()) {
          if (u === v || !times.has(u)) {
            expect(kinds.has(id)).toBe(false);
          } else if (treeEdges.includes(id)) {
            expect(kinds.get(id)).toBe("tree");
          } else if (!graph.directed) {
            expect(kinds.get(id)).toBe("back");
            // Depth-first: an edge never joins two separate branches.
            expect(spans(u, v) || spans(v, u)).toBe(true);
          } else if (spans(v, u)) {
            expect(kinds.get(id)).toBe("back");
          } else if (spans(u, v)) {
            expect(kinds.get(id)).toBe("forward");
          } else {
            expect(kinds.get(id)).toBe("cross");
            // Depth-first: u would have entered v itself if v had still been new.
            expect(timesOf(v)[1]).toBeLessThan(timesOf(u)[0]);
          }
        }
      }),
    );
  });

  it("replaying the events ends in the result", async () => {
    await fc.assert(
      fc.property(inputArb, ({ graph, source }) => {
        const { run, times, treeEdges } = search(graph, source);
        expect(eventsOf(run, "select").map(({ e }) => e)).toEqual(treeEdges);
        expect(eventsOf(run, "ds").at(-1)?.items).toEqual([]);
        const labels = new Map(
          eventsOf(run, "setLabel").map(({ v, text }) => [v, text]),
        );
        expect(labels).toEqual(
          new Map([...times].map(([v, pair]) => [v, pair.join("/")])),
        );
        const finished = eventsOf(run, "finish").map(({ v }) => v);
        expect(finished).toEqual(
          [...times].sort(([, [, a]], [, [, b]]) => a - b).map(([v]) => v),
        );
      }),
    );
  });
});
