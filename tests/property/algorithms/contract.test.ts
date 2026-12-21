import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { algorithms } from "../../../src/algorithms/registry.ts";
import type {
  AnyAlgorithm,
  ParamValues,
} from "../../../src/algorithms/types.ts";
import type { Graph } from "../../../src/core/graph.ts";
import { showNumber } from "../../../src/core/show-number.ts";
import { INITIAL_STATE, reduce } from "../../../src/player/state.ts";
import { createTimeline } from "../../../src/player/timeline.ts";
import {
  collect,
  englishOf,
  messageProblem,
  type Run,
} from "../../support/algorithm-run.ts";
import { graphArb } from "../../support/arbitraries.ts";
import { treeArb } from "../../support/trees.ts";

const withoutNegative = (graph: Graph): Graph => ({
  ...graph,
  edges: new Map(
    [...graph.edges].map(([id, edge]) => [
      id,
      edge.w === undefined ? edge : { ...edge, w: Math.abs(edge.w) },
    ]),
  ),
});

/** A graph the algorithm accepts, with a node for every parameter. */
function inputArb({
  requires: { directed, nonNegative = false, tree },
  params,
}: AnyAlgorithm): fc.Arbitrary<[Graph, ParamValues]> {
  // Any other graph would be refused before the run (D70).
  const graphs =
    tree === true
      ? treeArb()
      : graphArb(directed === undefined ? {} : { directed });
  return graphs
    .filter((graph) => graph.nodes.size > 0)
    .map((graph) =>
      nonNegative && graph.weighted ? withoutNegative(graph) : graph,
    )
    .chain((graph) => {
      const node = fc.nat({ max: graph.nodes.size - 1 });
      const values = params.map(({ key, optional = false }) =>
        (optional ? fc.option(node, { nil: undefined }) : node).map(
          (value): [string, number | undefined] => [key, value],
        ),
      );
      return fc
        .tuple(...values)
        .map((pairs): [Graph, ParamValues] => [
          graph,
          Object.fromEntries(pairs),
        ]);
    });
}

/** Everything in a run that does not fit the graph or the rules of spec 4.3. */
function problems(
  graph: Graph,
  { pseudocode }: AnyAlgorithm,
  { events, result }: Run,
): string[] {
  const n = graph.nodes.size;
  const found: string[] = [];
  const check = (ok: boolean, what: string) => {
    if (!ok) found.push(what);
  };
  const message = (problem: string | null) => {
    if (problem !== null) found.push(problem);
  };
  const keyExists = (key: string) => {
    check(englishOf(key) !== undefined, `${key} is not in en.json`);
  };

  check(events[0]?.t === "step", "the first event is not a step");
  for (const event of events) {
    const at = JSON.stringify(event);
    if ("v" in event) check(graph.nodes.has(event.v), `no such node: ${at}`);
    if ("e" in event) {
      const edge = graph.edges.get(event.e);
      check(edge !== undefined, `no such edge: ${at}`);
      if ("from" in event && edge !== undefined) {
        const along = event.from === edge.u && event.to === edge.v;
        const against = event.from === edge.v && event.to === edge.u;
        check(along || (against && !graph.directed), `wrong ends: ${at}`);
      }
    }
    if (event.t === "step") message(messageProblem(event));
    if (event.t === "line") check(event.n in pseudocode, `no such line: ${at}`);
    if (event.t === "reject") keyExists(event.why);
    if (event.t === "ds" || event.t === "table") keyExists(event.name);
    if (event.t === "table") check(event.values.length === n, `length: ${at}`);
  }
  message(messageProblem(result.summary));
  for (const warning of result.warnings ?? []) keyExists(warning);
  check((result.dist?.length ?? n) === n, "dist has a wrong length");
  check((result.groups?.length ?? n) === n, "groups has a wrong length");
  return found;
}

describe("the algorithm registry", () => {
  it("has a different id for every algorithm", () => {
    const ids = algorithms.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// Holds for every registered algorithm, so a new one is checked without new code here.
describe.each(algorithms)("$id follows the rules of spec 4.3", (algorithm) => {
  it("has its name, pseudocode and parameters in en.json", () => {
    const { name, pseudocode, params } = algorithm;
    const keys = [name, ...pseudocode, ...params.map((param) => param.name)];
    expect(keys.filter((key) => englishOf(key) === undefined)).toEqual([]);
  });

  it("emits a well-formed sequence, the same every time, as plain data", async () => {
    await fc.assert(
      fc.property(inputArb(algorithm), ([graph, params]) => {
        const before = structuredClone(graph);
        const run = collect(algorithm.run(graph, params));
        expect(problems(graph, algorithm, run)).toEqual([]);
        expect(collect(algorithm.run(graph, params))).toStrictEqual(run);
        // The worker sends the run through structured clone (D3, D22).
        expect(structuredClone(run)).toStrictEqual(run);
        expect(graph).toStrictEqual(before);
      }),
    );
  });

  it("shows the result at the last step, also after jumping back (spec 8.2)", async () => {
    await fc.assert(
      fc.property(inputArb(algorithm), fc.nat(), ([graph, params], jump) => {
        const { events, result } = collect(algorithm.run(graph, params));
        const { steps, stateAt } = createTimeline(events);
        const k = jump % steps;
        const nextStep = events
          .map(({ t }, i) => (t === "step" ? i : -1))
          .filter((i) => i >= 0)[k + 1];
        expect(stateAt(k)).toStrictEqual(
          events.slice(0, nextStep).reduce(reduce, INITIAL_STATE),
        );

        const last = stateAt(steps - 1);
        expect(last).toStrictEqual(events.reduce(reduce, INITIAL_STATE));
        const { path, treeEdges, dist, groups, order, cycle } = result;
        const marked = path ?? cycle ?? treeEdges;
        if (marked !== undefined) {
          const selected = [...last.edges]
            .filter(([, status]) => status === "selected")
            .map(([e]) => e);
          expect(new Set(selected)).toEqual(new Set(marked));
        }
        if (dist !== undefined) {
          const reached = dist.flatMap((d, v): [number, string][] =>
            d === null ? [] : [[v, showNumber(d)]],
          );
          expect(last.labels).toEqual(new Map(reached));
        }
        if (order !== undefined) {
          expect(last.labels).toEqual(
            new Map(order.map((v, i) => [v, String(i + 1)])),
          );
        }
        if (groups !== undefined) {
          expect(last.groups).toEqual(new Map(groups.entries()));
        }
      }),
    );
  });
});
