import { describe, expect, it } from "vitest";
import {
  addEdge,
  moveNodes,
  replaceGraph,
  setStyle,
} from "../../../src/core/commands/index.ts";
import type { Drawing } from "../../../src/core/drawing.ts";
import { createEditorStore } from "../../../src/store/editor-store.ts";
import { addNodeAt, labelNode } from "../../../src/ui/canvas/edits.ts";
import { createViewStore } from "../../../src/ui/canvas/view-store.ts";
import { buildGraph } from "../../support/build-graph.ts";

function setup(text = "") {
  const store = createEditorStore();
  const s = () => store.getState();
  s().setText(text);
  return {
    s,
    stores: { store, view: createViewStore(store) },
    text: () => s().textView.text,
    labels: () => [...s().editor.graph.nodes.values()].map((n) => n.label),
  };
}

describe("a text that names its nodes (D64)", () => {
  it("is written again with a name set on the canvas, and undone with it", () => {
    const { s, stores, text } = setup("a b\nb c");
    labelNode(stores, 1, "New York");
    expect(text()).toBe("a New_York\nNew_York c");
    labelNode(stores, 2, "a");
    expect(text()).toBe("a New_York\nNew_York a_2");
    s().undo();
    s().undo();
    expect(text()).toBe("a b\nb c");
  });

  it("names a node added on the canvas, and an empty name becomes a number", () => {
    const { stores, text, labels } = setup("a b");
    addNodeAt(stores, { x: 0, y: 0 });
    expect(labels()).toEqual(["a", "b", "3"]);
    expect(text()).toBe("a b\n3");
    labelNode(stores, 0, null);
    expect(labels()).toEqual(["1", "b", "3"]);
  });

  it("holds names only where the text alone does not show them", () => {
    const { s, stores, labels } = setup("a b\nb c");
    labelNode(stores, 0, "x");
    s().setText("1 2\n2 3");
    expect(s().textView.detection.names).not.toBe(true);
    expect(labels()).toEqual([undefined, undefined, undefined]);

    s().setText("a b");
    labelNode(stores, 0, "1");
    labelNode(stores, 1, "7");
    expect(s().textView.text).toBe("1 7");
    expect(labels()).toEqual(["1", "7"]);
    s().setText("1 7\n7 9");
    expect(labels()).toEqual(["1", "7", "9"]);
  });

  it("keeps place and color by name while the text is edited", () => {
    const { s, labels } = setup("a b\nb c");
    s().dispatch(
      moveNodes(
        s().editor,
        "canvas",
        new Map([
          [0, { x: 1, y: 1 }],
          [2, { x: 9, y: 9 }],
        ]),
      ),
    );
    s().dispatch(
      setStyle(s().editor, "canvas", {
        nodes: new Map([[2, { color: "#112233" }]]),
      }),
    );
    s().setText("c a\nb c");
    expect(labels()).toEqual(["c", "a", "b"]);
    expect(s().editor.layout.get(0)).toMatchObject({ x: 9, y: 9 });
    expect(s().editor.layout.get(1)).toMatchObject({ x: 1, y: 1 });
    expect(s().editor.graph.nodes.get(0)?.color).toBe("#112233");
    // A name that changed is still the same node.
    s().setText("cc a\nb cc");
    expect(s().editor.layout.get(0)).toMatchObject({ x: 9, y: 9 });
  });

  it("takes the labels of the canvas along when names are turned on", () => {
    const { s, text, labels } = setup("2 1\n1 2");
    s().dispatch(
      setStyle(s().editor, "canvas", {
        nodes: new Map([[0, { label: "src" }]]),
      }),
    );
    expect(text()).toBe("2 1\n1 2");
    s().setNames(true);
    expect(text()).toBe("2 1\nsrc 2");
    expect(labels()).toEqual(["src", "2"]);
    s().dispatch(addEdge(s().editor, "canvas", 1, 0));
    expect(text()).toBe("2 2\nsrc 2\n2 src");
  });

  it("opens a graph whose nodes all have names with its names", () => {
    const { s } = setup("a b");
    const { editor } = s();
    const opened = createEditorStore({ initial: editor }).getState();
    expect(opened.textView.text).toBe("2 1\na b");
    expect(opened.textView.detection.names).toBe(true);
  });
});

describe("the drawing (D66)", () => {
  const LINE: Drawing = [{ color: null, points: [{ x: 1, y: 2 }] }];

  it("is one undo step and leaves graph, text and run alone", () => {
    const { s } = setup("2 1\n1 2");
    const { editor, textView, structureVersion } = s();
    s().setDrawing(LINE, "command.draw");
    expect(s()).toMatchObject({ drawing: LINE, structureVersion });
    expect(s().editor).toBe(editor);
    expect(s().textView).toBe(textView);
    s().undo();
    expect(s().drawing).toEqual([]);
    expect(s().editor).toBe(editor);
    s().redo();
    expect(s().drawing).toBe(LINE);
  });

  it("stays while the graph is edited, and goes with an imported one", () => {
    const { s, stores } = setup("2 1\n1 2");
    s().setDrawing(LINE, "command.draw");
    addNodeAt(stores, { x: 0, y: 0 });
    expect(s().drawing).toBe(LINE);
    const next = { graph: buildGraph({ n: 1 }), layout: new Map() };
    s().dispatch(replaceGraph(s().editor, next, "import"));
    expect(s().drawing).toEqual([]);
    s().undo();
    expect(s().drawing).toBe(LINE);
    expect(s().editor.graph.nodes.size).toBe(3);
  });
});
