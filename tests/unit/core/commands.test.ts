import { describe, expect, it } from "vitest";
import {
  addEdge,
  addNode,
  type Command,
  moveNodes,
  removeEdge,
  removeNode,
  replaceGraph,
  setFlags,
  setPinned,
  setStyle,
  setWeight,
} from "../../../src/core/commands/index.ts";
import type { EditorState, NodePos } from "../../../src/core/graph.ts";
import { validateGraph } from "../../../src/core/validate-graph.ts";
import en from "../../../src/i18n/en.json" with { type: "json" };
import { buildGraph, type GraphSpec } from "../../support/build-graph.ts";
import { snapshot } from "../../support/editor-state.ts";

const pos = (x: number, y: number, pinned = false): NodePos => ({
  x,
  y,
  pinned,
});

function state(spec: GraphSpec, layout: [number, NodePos][] = []): EditorState {
  return { graph: buildGraph(spec), layout: new Map(layout) };
}

/** Applies, checks the result is valid, then checks undo restores the exact start. */
function run(start: EditorState, command: Command): EditorState {
  const next = command.apply(start);
  expect(validateGraph(next.graph)).toEqual([]);
  expect(snapshot(command.invert().apply(next))).toStrictEqual(snapshot(start));
  return next;
}

const edgeList = (s: EditorState) =>
  [...s.graph.edges.values()].map((e) => [e.id, e.u, e.v, e.w]);

describe("addNode", () => {
  it("adds node n, placed and unpinned when given a position", () => {
    const next = run(
      state({ n: 2 }),
      addNode(state({ n: 2 }), "canvas", { x: 5, y: 7 }),
    );
    expect([...next.graph.nodes.keys()]).toEqual([0, 1, 2]);
    expect(next.layout.get(2)).toStrictEqual(pos(5, 7));
  });

  it("leaves the node unplaced without a position", () => {
    const next = run(state({ n: 0 }), addNode(state({ n: 0 }), "canvas"));
    expect(next.graph.nodes.size).toBe(1);
    expect(next.layout.size).toBe(0);
  });
});

describe("removeNode (D16)", () => {
  const start: EditorState = {
    graph: {
      ...buildGraph({
        n: 4,
        edges: [
          [0, 1],
          [1, 2],
          [2, 3],
          [0, 3],
        ],
      }),
      nodes: new Map([
        [0, { id: 0 }],
        [1, { id: 1 }],
        [2, { id: 2, label: "C" }],
        [3, { id: 3, color: "#B4500A" }],
      ]),
    },
    layout: new Map([
      [0, pos(0, 0)],
      [1, pos(10, 0)],
      [2, pos(20, 0, true)],
      [3, pos(30, 0)],
    ]),
  };

  it("drops the node and its edges and shifts later nodes down", () => {
    const next = run(start, removeNode(start, "canvas", 1));
    expect([...next.graph.nodes.values()]).toStrictEqual([
      { id: 0 },
      { id: 1, label: "C" },
      { id: 2, color: "#B4500A" },
    ]);
    // EdgeIds never change; endpoints follow the renumbering.
    expect(edgeList(next)).toEqual([
      [2, 1, 2, undefined],
      [3, 0, 2, undefined],
    ]);
    expect([...next.layout]).toStrictEqual([
      [0, pos(0, 0)],
      [1, pos(20, 0, true)],
      [2, pos(30, 0)],
    ]);
    expect(next.graph.nextEdgeId).toBe(4);
  });

  it("removes the last node without shifting anything", () => {
    const next = run(start, removeNode(start, "canvas", 3));
    expect(edgeList(next)).toEqual([
      [0, 0, 1, undefined],
      [1, 1, 2, undefined],
    ]);
  });

  it("throws for a node that does not exist", () => {
    expect(() => removeNode(start, "canvas", 4)).toThrow();
  });
});

describe("addEdge", () => {
  it("appends the edge with id nextEdgeId, and undo gives the id back", () => {
    const start = state({ n: 2, edges: [[0, 1]] });
    const next = run(start, addEdge(start, "canvas", 1, 0));
    expect(edgeList(next)).toEqual([
      [0, 0, 1, undefined],
      [1, 1, 0, undefined],
    ]);
    expect(next.graph.nextEdgeId).toBe(2);
  });

  it("gives a new edge w = 1 in a weighted graph (D20)", () => {
    const start = state({ n: 2, weighted: true });
    expect(
      run(start, addEdge(start, "canvas", 0, 1)).graph.edges.get(0)?.w,
    ).toBe(1);
  });

  it("allows self-loops and multi-edges", () => {
    const start = state({ n: 1, edges: [[0, 0]] });
    expect(run(start, addEdge(start, "canvas", 0, 0)).graph.edges.size).toBe(2);
  });

  it("throws for a missing node or a weight that is not finite", () => {
    const start = state({ n: 2 });
    expect(() => addEdge(start, "canvas", 0, 2)).toThrow();
    expect(() => addEdge(start, "canvas", 0, 1, Number.NaN)).toThrow();
  });
});

describe("removeEdge", () => {
  it("removes one of several parallel edges and undo puts it back in place", () => {
    const start = state({
      n: 2,
      edges: [
        [0, 1],
        [0, 1],
        [1, 0],
      ],
    });
    const next = run(start, removeEdge(start, "canvas", 1));
    expect(edgeList(next)).toEqual([
      [0, 0, 1, undefined],
      [2, 1, 0, undefined],
    ]);
    expect(next.graph.nextEdgeId).toBe(3);
  });
});

describe("setWeight", () => {
  it("changes one edge's weight in place", () => {
    const start = state({
      n: 2,
      weighted: true,
      edges: [
        [0, 1, 4],
        [1, 0, 5],
      ],
    });
    expect(edgeList(run(start, setWeight(start, "canvas", 1, -2.5)))).toEqual([
      [0, 0, 1, 4],
      [1, 1, 0, -2.5],
    ]);
  });

  it("throws for a weight that is not finite", () => {
    const start = state({ n: 2, edges: [[0, 1]] });
    expect(() =>
      setWeight(start, "canvas", 0, Number.POSITIVE_INFINITY),
    ).toThrow();
  });
});

describe("setFlags", () => {
  it("turning weighted on gives w = 1 only to edges without one; hidden weights return (D20)", () => {
    const start = state({
      n: 2,
      edges: [
        [0, 1, 7],
        [1, 0],
      ],
    });
    const next = run(start, setFlags(start, "toolbar", { weighted: true }));
    expect(next.graph.weighted).toBe(true);
    expect(edgeList(next)).toEqual([
      [0, 0, 1, 7],
      [1, 1, 0, 1],
    ]);
  });

  it("turning weighted off keeps the weights, hidden (D20)", () => {
    const start = state({ n: 2, weighted: true, edges: [[0, 1, 7]] });
    const next = run(start, setFlags(start, "toolbar", { weighted: false }));
    expect(next.graph.edges.get(0)?.w).toBe(7);
  });

  it("changes directed and indexBase and leaves the other flags alone", () => {
    const start = state({ n: 1, weighted: true });
    const next = run(
      start,
      setFlags(start, "toolbar", { directed: true, indexBase: 1 }),
    );
    expect([
      next.graph.directed,
      next.graph.weighted,
      next.graph.indexBase,
    ]).toEqual([true, true, 1]);
  });
});

describe("moveNodes", () => {
  it("moves nodes, keeps their pinned state, and places unplaced ones unpinned", () => {
    const start = state({ n: 2 }, [[0, pos(1, 1, true)]]);
    const to = new Map([
      [0, { x: 5, y: 5 }],
      [1, { x: 9, y: 9 }],
    ]);
    const next = run(start, moveNodes(start, "canvas", to));
    expect(next.layout.get(0)).toStrictEqual(pos(5, 5, true));
    expect(next.layout.get(1)).toStrictEqual(pos(9, 9));
  });

  it("a drag also pins, and undo goes back to where the drag began (spec 3.2)", () => {
    const start = state({ n: 2 }, [
      [0, pos(1, 1)],
      [1, pos(2, 2)],
    ]);
    const drag = moveNodes(
      start,
      "canvas",
      new Map([[0, { x: 5, y: 5, pinned: true }]]),
    );
    // Force layout moved both nodes while the drag went on.
    const during = state({ n: 2 }, [
      [0, pos(4, 4)],
      [1, pos(3, 3)],
    ]);
    const after = drag.apply(during);
    expect(after.layout.get(0)).toStrictEqual(pos(5, 5, true));
    const undone = drag.invert().apply(after);
    expect(undone.layout.get(0)).toStrictEqual(pos(1, 1));
    expect(undone.layout.get(1)).toStrictEqual(pos(3, 3));
  });
});

describe("setPinned", () => {
  it("pins placed nodes and skips unplaced ones", () => {
    const start = state({ n: 3 }, [
      [0, pos(0, 0)],
      [2, pos(2, 2)],
    ]);
    const next = run(start, setPinned(start, "toolbar", [0, 1, 2], true));
    expect([...next.layout.values()].map((p) => p.pinned)).toEqual([
      true,
      true,
    ]);
    expect(next.layout.has(1)).toBe(false);
  });
});

describe("setStyle", () => {
  it("sets and resets node labels and colors and edge colors", () => {
    const start: EditorState = {
      graph: {
        ...buildGraph({ n: 2, edges: [[0, 1, 3]] }),
        nodes: new Map([
          [0, { id: 0, label: "S", color: "#B4500A" }],
          [1, { id: 1 }],
        ]),
      },
      layout: new Map(),
    };
    const next = run(
      start,
      setStyle(start, "canvas", {
        nodes: new Map([
          [0, { label: null }],
          [1, { label: "T", color: "#2B59E0" }],
        ]),
        edges: new Map([[0, { color: "#2B59E0" }]]),
      }),
    );
    expect([...next.graph.nodes.values()]).toStrictEqual([
      { id: 0, color: "#B4500A" },
      { id: 1, label: "T", color: "#2B59E0" },
    ]);
    expect(next.graph.edges.get(0)).toStrictEqual({
      id: 0,
      u: 0,
      v: 1,
      w: 3,
      color: "#2B59E0",
    });
  });
});

describe("replaceGraph", () => {
  const before = state({ n: 1 });
  const after = state({ n: 3, edges: [[0, 2]] }, [[1, pos(4, 4)]]);

  it("swaps the whole state, and its inverse swaps it back with the text reversed (D18)", () => {
    const command = replaceGraph(before, after, "text", {
      before: "1 0",
      after: "3 1\n0 2",
    });
    expect(command.apply(before)).toBe(after);
    const back = command.invert();
    expect(back.apply(after)).toBe(before);
    expect(back.text).toStrictEqual({ before: "3 1\n0 2", after: "1 0" });
    expect([back.before, back.after]).toEqual([after, before]);
  });

  it("names the change after where it came from", () => {
    expect(replaceGraph(before, after, "text").label).toBe("command.editText");
    expect(replaceGraph(before, after, "import").label).toBe("command.import");
    expect(replaceGraph(before, after, "link").label).toBe("command.openLink");
  });
});

describe("every command", () => {
  const s = state({ n: 2, edges: [[0, 1]] }, [[0, pos(0, 0)]]);
  const commands: [Command, "structure" | "layout" | "style"][] = [
    [addNode(s, "canvas"), "structure"],
    [removeNode(s, "canvas", 0), "structure"],
    [addEdge(s, "canvas", 0, 1), "structure"],
    [removeEdge(s, "canvas", 0), "structure"],
    [setWeight(s, "canvas", 0, 2), "structure"],
    [setFlags(s, "toolbar", { directed: true }), "structure"],
    [replaceGraph(s, s, "text"), "structure"],
    [replaceGraph(s, s, "canvas"), "structure"],
    [replaceGraph(s, s, "import"), "structure"],
    [replaceGraph(s, s, "link"), "structure"],
    [moveNodes(s, "canvas", new Map([[0, { x: 1, y: 1 }]])), "layout"],
    [setPinned(s, "toolbar", [0], true), "layout"],
    [setPinned(s, "toolbar", [0], false), "layout"],
    [
      setStyle(s, "canvas", { nodes: new Map([[0, { color: "#2B59E0" }]]) }),
      "style",
    ],
  ];

  it.each(commands)("$label affects what spec 6.3 says", (command, affects) => {
    expect(command.affects).toBe(affects);
    expect(command.invert().affects).toBe(affects);
  });

  it.each(commands)("$label has a label that exists in en.json", (command) => {
    const [group, key] = command.label.split(".");
    expect(group).toBe("command");
    expect(Object.keys(en.command)).toContain(key);
  });

  it.each(commands)(
    "$label: inverting twice gives the same command back",
    (command) => {
      expect(command.invert().invert()).toBe(command);
    },
  );
});
