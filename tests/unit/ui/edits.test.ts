import { describe, expect, it } from "vitest";
import { MAX_NODES } from "../../../src/core/limits.ts";
import { createEditorStore } from "../../../src/store/editor-store.ts";
import {
  addNodeAt,
  changeWeight,
  connect,
  deleteSelection,
} from "../../../src/ui/canvas/edits.ts";
import { createViewStore } from "../../../src/ui/canvas/view-store.ts";
import { buildGraph, type GraphSpec } from "../../support/build-graph.ts";

const TRIANGLE: GraphSpec = {
  n: 3,
  edges: [
    [0, 1, 5],
    [1, 2, 6],
    [2, 0, 7],
  ],
  weighted: true,
};

function setup(spec: GraphSpec = TRIANGLE) {
  const store = createEditorStore({
    initial: { graph: buildGraph(spec), layout: new Map() },
  });
  const view = createViewStore(store);
  return {
    stores: { store, view },
    view: () => view.getState(),
    select: (kind: "node" | "edge", id: number) => {
      view.setState({ selection: { kind, id } });
    },
    s: () => store.getState(),
    graph: () => store.getState().editor.graph,
  };
}

describe("canvas edits", () => {
  it("adds node n at the given point", () => {
    const { stores, s, graph } = setup();
    addNodeAt(stores, { x: 4, y: 5 });
    expect(graph().nodes.size).toBe(4);
    expect(s().editor.layout.get(3)).toEqual({ x: 4, y: 5, pinned: false });
  });

  it("a new edge in a weighted graph gets 1 and opens its editor (D20)", () => {
    const { stores, view, graph } = setup();
    connect(stores, 1, 1);
    expect(graph().edges.get(3)).toEqual({ id: 3, u: 1, v: 1, w: 1 });
    expect(view().editedEdge).toBe(3);
    expect(view().selection).toEqual({ kind: "edge", id: 3 });
  });

  it("a new edge in an unweighted graph has no weight and no editor", () => {
    const { stores, view, graph } = setup({ n: 2 });
    connect(stores, 0, 1);
    expect(graph().edges.get(0)).toEqual({ id: 0, u: 0, v: 1 });
    expect(view().editedEdge).toBeUndefined();
  });

  it("changes a weight in one undo step, and not at all when it is the same", () => {
    const { stores, s, graph } = setup();
    changeWeight(stores, 0, 5);
    expect(s().past).toHaveLength(0);
    changeWeight(stores, 0, -2.5);
    expect(s().past).toHaveLength(1);
    expect(graph().edges.get(0)?.w).toBe(-2.5);
  });

  it("deletes the selected node with its edges, or the selected edge", () => {
    const { stores, select, view, graph } = setup();
    select("edge", 1);
    deleteSelection(stores);
    expect([...graph().edges.keys()]).toEqual([0, 2]);
    expect(view().selection).toBeUndefined();

    select("node", 0);
    deleteSelection(stores);
    expect(graph().nodes.size).toBe(2);
    expect(graph().edges.size).toBe(0);
    expect(view().selection).toBeUndefined();

    deleteSelection(stores);
    expect(graph().nodes.size).toBe(2);
  });

  it("shows why an edit was refused, until one succeeds (D34)", () => {
    const { stores, view, s, graph } = setup({ n: MAX_NODES });
    addNodeAt(stores, { x: 0, y: 0 });
    expect(graph().nodes.size).toBe(MAX_NODES);
    expect(view().notice?.msg).toBe("textCp.error.tooManyNodes");
    expect(s().past).toHaveLength(0);
    connect(stores, 0, 1);
    expect(view().notice).toBeUndefined();
  });
});

describe("selection", () => {
  it("is kept by edits that leave it alone", () => {
    const { stores, select, view } = setup();
    select("node", 2);
    connect(stores, 0, 1);
    select("node", 2);
    changeWeight(stores, 0, 9);
    expect(view().selection).toEqual({ kind: "node", id: 2 });
  });

  it("is dropped when nodes are renumbered by undo", () => {
    const { stores, select, view, s } = setup();
    select("node", 0);
    deleteSelection(stores);
    select("node", 1);
    s().undo();
    expect(view().selection).toBeUndefined();
  });

  it("is dropped when its edge id now belongs to another edge", () => {
    const { select, view, s } = setup();
    select("edge", 1);
    s().setText("3 2\n1 2 5\n3 1 7");
    expect(view().selection).toBeUndefined();
  });

  it("the weight editor closes when its edge is undone or weights are hidden", () => {
    const { stores, view, s } = setup();
    connect(stores, 0, 1);
    s().undo();
    expect(view().editedEdge).toBeUndefined();

    connect(stores, 0, 1);
    s().setText("3 1\n1 2");
    expect(view().editedEdge).toBeUndefined();
  });
});
