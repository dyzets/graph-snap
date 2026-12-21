import { describe, expect, it } from "vitest";
import { bridges } from "../../../src/algorithms/bridges.ts";
import { collect, eventsOf } from "../../support/algorithm-run.ts";
import { buildGraph, type GraphSpec } from "../../support/build-graph.ts";

const run = (spec: GraphSpec) => collect(bridges.run(buildGraph(spec), {}));

describe("bridges and cut vertices", () => {
  it("finds the bridge and the cut vertices between two triangles", () => {
    // Triangles 0–1–2 and 3–4–5, joined by 2–3. Edges 0..6 in this order.
    const { result, events } = run({
      n: 6,
      edges: [
        [0, 1],
        [1, 2],
        [2, 0],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 3],
      ],
    });
    expect(result.bridges).toEqual([3]);
    expect(result.cutVertices).toEqual([2, 3]);
    expect(result.summary).toEqual({
      msg: "algo.bridges.summary",
      args: { bridges: 1, cuts: 2 },
    });
    const labels = new Map(
      events.flatMap((e) => (e.t === "setLabel" ? [[e.v, e.text]] : [])),
    );
    expect(labels.get(3)).toBe("3/3");
    expect(labels.get(5)).toBe("5/3");
  });

  it("never takes a parallel edge for a bridge", () => {
    const { result } = run({
      n: 3,
      edges: [
        [0, 1],
        [0, 1],
        [1, 2],
      ],
    });
    expect(result.bridges).toEqual([2]);
    expect(result.cutVertices).toEqual([1]);
  });

  it("makes a root a cut vertex only with two children", () => {
    // 0 in the middle of the path 1–0–2.
    const middle = run({
      n: 3,
      edges: [
        [0, 1],
        [0, 2],
      ],
    });
    expect(middle.result.cutVertices).toEqual([0]);
    expect(
      eventsOf(middle, "step")
        .map(({ msg }) => msg)
        .at(-2),
    ).toBe("algo.bridges.step.rootCut");
    // 0 at the end of the path 0–1–2.
    const end = run({
      n: 3,
      edges: [
        [0, 1],
        [1, 2],
      ],
    });
    expect(end.result.cutVertices).toEqual([1]);
  });

  it("covers every component and skips self-loops", () => {
    const { result } = run({
      n: 5,
      edges: [
        [0, 0],
        [0, 1],
        [3, 4],
      ],
    });
    expect(result.bridges).toEqual([1, 2]);
    expect(result.cutVertices).toEqual([]);
    const { events } = run({
      n: 5,
      edges: [
        [0, 0],
        [0, 1],
        [3, 4],
      ],
    });
    const roots = events.flatMap((e) =>
      e.t === "step" && e.msg === "algo.bridges.step.root"
        ? [e.args?.["u"]]
        : [],
    );
    expect(roots).toEqual(["0", "2", "3"]);
  });
});
