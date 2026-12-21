import { describe, expect, it } from "vitest";
import type { StepEvent } from "../../../src/algorithms/types.ts";
import {
  INITIAL_STATE,
  reduce,
  stateOfResult,
} from "../../../src/player/state.ts";

const play = (...events: StepEvent[]) => events.reduce(reduce, INITIAL_STATE);
const step = (msg: string): StepEvent => ({ t: "step", msg });

describe("reduce", () => {
  it("a new step clears only the line and what is being examined (D25)", () => {
    const first = play(
      { t: "step", msg: "one", args: { u: "1" } },
      { t: "line", n: 2 },
      { t: "visit", v: 0 },
      { t: "examine", e: 5, from: 0, to: 1 },
      { t: "relax", e: 6, from: 0, to: 2, old: 9, new: 4 },
      { t: "select", e: 5 },
      { t: "reject", e: 7, why: "why" },
      { t: "edgeKind", e: 5, kind: "tree" },
      { t: "finish", v: 0 },
      { t: "setLabel", v: 1, text: "1" },
      { t: "group", v: 1, group: 3 },
      { t: "ds", name: "queue", items: ["2"] },
      { t: "table", name: "d", values: [0, 1, null] },
    );
    const kept = {
      visited: new Set([0]),
      finished: new Set([0]),
      edges: new Map([
        [5, "selected"],
        [7, "rejected"],
      ]),
      edgeKinds: new Map([[5, "tree"]]),
      groups: new Map([[1, 3]]),
      labels: new Map([[1, "1"]]),
      structures: new Map([["queue", ["2"]]]),
      tables: new Map([["d", [0, 1, null]]]),
    };
    expect(first).toStrictEqual({
      ...kept,
      description: { msg: "one", args: { u: "1" } },
      line: 2,
      examinedNodes: new Set([0]),
      examinedEdges: new Set([5, 6]),
    });
    expect(reduce(first, step("two"))).toStrictEqual({
      ...kept,
      description: { msg: "two" },
      line: undefined,
      examinedNodes: new Set(),
      examinedEdges: new Set(),
    });
  });

  it("replaces a structure or table of the same name, and keeps the others", () => {
    const state = play(
      { t: "ds", name: "queue", items: ["1", "2"] },
      { t: "ds", name: "stack", items: ["3"] },
      { t: "ds", name: "queue", items: [] },
      { t: "table", name: "num", values: [1] },
      { t: "table", name: "low", values: [1] },
      { t: "table", name: "low", values: [0] },
    );
    expect([...state.structures]).toEqual([
      ["queue", []],
      ["stack", ["3"]],
    ]);
    expect([...state.tables]).toEqual([
      ["num", [1]],
      ["low", [0]],
    ]);
  });

  it("shows the latest decision about an edge", () => {
    const changed = play({ t: "select", e: 1 }, { t: "reject", e: 1, why: "" });
    expect([...changed.edges]).toEqual([[1, "rejected"]]);
  });

  it("gives back the same parts when an event repeats what is known", () => {
    const events: StepEvent[] = [
      { t: "visit", v: 1 },
      { t: "reject", e: 2, why: "" },
    ];
    const once = play(...events);
    const twice = events.reduce(reduce, once);
    expect(twice.visited).toBe(once.visited);
    expect(twice.edges).toBe(once.edges);
  });
});

describe("stateOfResult", () => {
  it("shows the tree and the distances of reached nodes", () => {
    const summary = { msg: "done" };
    expect(
      stateOfResult({ summary, treeEdges: [4, 2], dist: [1, null, 0] }),
    ).toStrictEqual({
      ...INITIAL_STATE,
      edges: new Map([
        [4, "selected"],
        [2, "selected"],
      ]),
      labels: new Map([
        [0, "1"],
        [2, "0"],
      ]),
    });
    expect(stateOfResult({ summary })).toStrictEqual(INITIAL_STATE);
  });

  it("shows bridges as chosen and cut vertices as finished (D80)", () => {
    const state = stateOfResult({
      summary: { msg: "done" },
      bridges: [3, 1],
      cutVertices: [2],
    });
    expect(state.edges).toEqual(
      new Map([
        [3, "selected"],
        [1, "selected"],
      ]),
    );
    expect(state.finished).toEqual(new Set([2]));
  });

  it("shows a path rather than a tree", () => {
    const summary = { msg: "done" };
    const { edges } = stateOfResult({ summary, path: [7], treeEdges: [7, 8] });
    expect([...edges.keys()]).toEqual([7]);
  });

  it("shows the components", () => {
    const summary = { msg: "done" };
    expect(stateOfResult({ summary, groups: [1, 0] }).groups).toEqual(
      new Map([
        [0, 1],
        [1, 0],
      ]),
    );
  });

  it("shows the places of an order, or a cycle", () => {
    const summary = { msg: "done" };
    expect(stateOfResult({ summary, order: [2, 0] }).labels).toEqual(
      new Map([
        [2, "1"],
        [0, "2"],
      ]),
    );
    expect(stateOfResult({ summary, cycle: [3] }).edges).toEqual(
      new Map([[3, "selected"]]),
    );
  });
});
