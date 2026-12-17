import { describe, expect, it } from "vitest";
import {
  addEdge,
  addNode,
  moveNodes,
  replaceGraph,
  setFlags,
  setStyle,
} from "../../../src/core/commands/index.ts";
import { MAX_EDGES, MAX_NODES } from "../../../src/core/limits.ts";
import {
  canRedo,
  canUndo,
  createEditorStore,
  MAX_HISTORY,
  TYPING_PAUSE_MS,
} from "../../../src/store/editor-store.ts";
import { buildGraph } from "../../support/build-graph.ts";

function setup(text?: string) {
  let time = 0;
  const store = createEditorStore({ now: () => time });
  const s = () => store.getState();
  /** One keystroke `after` ms later, and the parse that follows it. */
  const type = (value: string, after = 100) => {
    time += after;
    s().noteKeystroke();
    s().setText(value);
  };
  if (text !== undefined) type(text);
  return {
    s,
    type,
    text: () => s().textView.text,
    size: () => [s().editor.graph.nodes.size, s().editor.graph.edges.size],
    addNode: () => s().dispatch(addNode(s().editor, "canvas")),
    toggle: (flags: Parameters<typeof setFlags>[2]) =>
      s().dispatch(setFlags(s().editor, "toolbar", flags)),
  };
}

describe("text and canvas in sync", () => {
  it("typing changes the graph and leaves the text as typed", () => {
    const { type, text, size } = setup();
    type("# my graph\n3 2\n1 2\n2 3");
    expect(size()).toEqual([3, 2]);
    expect(text()).toBe("# my graph\n3 2\n1 2\n2 3");
  });

  it("a canvas edit writes the text again in the same header style", () => {
    const { addNode, s, text } = setup("3\n1 2\n2 3");
    s().dispatch(addEdge(s().editor, "canvas", 0, 2));
    expect(text()).toBe("3 3\n1 2\n2 3\n1 3");
    addNode();
    expect(text()).toBe("4 3\n1 2\n2 3\n1 3");
  });

  it("uses `n m` for a graph started on an empty canvas", () => {
    const { addNode, text } = setup();
    addNode();
    addNode();
    expect(text()).toBe("2 0");
  });

  it("undo of a canvas edit restores the text verbatim, and redo the new one (D37)", () => {
    const typed = "# my graph\n3 2\n1  2\noops\n2 3";
    const { addNode, s, text } = setup(typed);
    const view = s().textView;
    addNode();
    addNode();
    expect(text()).toBe("5 2\n1 2\n2 3");
    s().undo();
    expect(text()).toBe("4 2\n1 2\n2 3");
    s().undo();
    expect(s().textView).toBe(view);
    expect(s().textView.diagnostics).toHaveLength(1);
    s().redo();
    s().redo();
    expect(text()).toBe("5 2\n1 2\n2 3");
  });

  it("moving a node or changing a color leaves the text alone", () => {
    const { s, text } = setup("2 1 # bad\n1 2");
    const before = text();
    s().dispatch(
      moveNodes(s().editor, "canvas", new Map([[0, { x: 1, y: 1 }]])),
    );
    s().dispatch(
      setStyle(s().editor, "canvas", {
        nodes: new Map([[0, { color: "#111111" }]]),
      }),
    );
    expect(text()).toBe(before);
  });

  it("typing keeps positions, labels and colors (D18, D34)", () => {
    const { s, type } = setup("2 1\n1 2");
    s().updateLayout(new Map([[0, { x: 5, y: 6 }]]));
    s().dispatch(
      setStyle(s().editor, "canvas", { nodes: new Map([[0, { label: "S" }]]) }),
    );
    type("3 2\n1 2\n2 3");
    expect(s().editor.graph.nodes.get(0)).toStrictEqual({ id: 0, label: "S" });
    expect(s().editor.layout.get(0)).toStrictEqual({
      x: 5,
      y: 6,
      pinned: false,
    });
    expect(s().editor.layout.has(2)).toBe(false);
  });
});

describe("undo and redo", () => {
  it("typing without a pause is one step, and undo restores the text verbatim (D18)", () => {
    const { s, type, text, size } = setup("# start\n2 1\n1 2");
    type("# start\n3 2\n1 2", TYPING_PAUSE_MS);
    type("# start\n3 2\n1 2\n2 3");
    expect(s().past).toHaveLength(2);
    s().undo();
    expect([text(), size()]).toEqual(["# start\n2 1\n1 2", [2, 1]]);
    s().redo();
    expect([text(), size()]).toEqual(["# start\n3 2\n1 2\n2 3", [3, 2]]);
    s().undo();
    s().undo();
    expect([text(), size(), canUndo(s())]).toEqual(["", [0, 0], false]);
  });

  it("long typing is still one step when parses are far apart but keys are not", () => {
    const { s, type } = setup("2 1\n1 2");
    // Keys keep coming faster than the 150 ms debounce, so nothing is parsed.
    for (let i = 0; i < 20; i++) {
      type("2 1\n1 2"); // unchanged text: only the keystroke counts
    }
    type("3 1\n1 2");
    expect(s().past).toHaveLength(1);
  });

  it.each([
    [
      "a pause of 1 second",
      (t: ReturnType<typeof setup>) => {
        t.type("3 1\n1 2", 1000);
      },
    ],
    [
      "losing focus",
      (t: ReturnType<typeof setup>) => {
        t.s().closeTyping();
        t.type("3 1\n1 2");
      },
    ],
  ])("%s starts a new step", (_name, act) => {
    const t = setup("2 1\n1 2");
    act(t);
    expect(t.s().past).toHaveLength(2);
  });

  it("another command and an undo both close the typing group", () => {
    const { s, type, addNode } = setup("2 1\n1 2");
    addNode();
    type("4 1\n1 2");
    expect(s().past).toHaveLength(3);
    s().undo();
    type("5 1\n1 2");
    expect(s().past).toHaveLength(3);
  });

  it.each(["undo", "redo"] as const)(
    "typing right after %s does not join the text edit on top",
    (action) => {
      const { s, type, text } = setup("2 1\n1 2");
      type("3 1\n1 2", TYPING_PAUSE_MS);
      s().undo();
      if (action === "redo") s().redo();
      const before = text();
      type("4 1\n1 2");
      s().undo();
      expect(text()).toBe(before);
    },
  );

  it("a new command clears redo", () => {
    const { s, addNode } = setup("2 1\n1 2");
    addNode();
    s().undo();
    expect(canRedo(s())).toBe(true);
    addNode();
    expect(canRedo(s())).toBe(false);
  });

  it("keeps the last 200 entries", () => {
    const { s, addNode, size } = setup();
    for (let i = 0; i < MAX_HISTORY + 5; i++) addNode();
    expect(s().past).toHaveLength(MAX_HISTORY);
    while (canUndo(s())) s().undo();
    expect(size()).toEqual([5, 0]);
  });

  it("does nothing with an empty history", () => {
    const { s } = setup();
    const before = s();
    before.undo();
    before.redo();
    expect(s()).toBe(before);
  });

  it("force layout is not a step and does not touch the text (D17)", () => {
    const { s } = setup("2 1\n1 2");
    const { past, textView } = s();
    s().updateLayout(
      new Map([
        [0, { x: 1, y: 2 }],
        [9, { x: 0, y: 0 }],
      ]),
    );
    expect(s().past).toBe(past);
    expect(s().textView).toBe(textView);
    expect([...s().editor.layout.keys()]).toEqual([0]);
  });
});

describe("toggles and overrides (D33, D34)", () => {
  it("the numbering toggle renumbers the text, and the choice holds while typing", () => {
    const { toggle, text, type, size, s } = setup("3 2\n1 2\n2 3");
    toggle({ indexBase: 0 });
    expect([text(), size()]).toEqual(["3 2\n0 1\n1 2", [3, 2]]);
    type("3 1\n1 2"); // no 0 left in the text
    expect(s().textView.detection.indexBase).toBe(0);
    expect(s().editor.graph.edges.get(0)).toMatchObject({ u: 1, v: 2 });
  });

  it("undoing the toggle numbers the text from 1 again", () => {
    const { toggle, text, s } = setup("3 2\n1 2\n2 3");
    toggle({ indexBase: 0 });
    s().undo();
    expect(text()).toBe("3 2\n1 2\n2 3");
    expect(s().editor.graph.indexBase).toBe(1);
  });

  it("the weighted toggle hides weights and brings them back, also after typing (D20)", () => {
    const { toggle, text, type } = setup("3 2\n1 2 5\n2 3 7");
    toggle({ weighted: false });
    expect(text()).toBe("3 2\n1 2\n2 3");
    type("3 3\n1 2\n2 3\n1 3");
    toggle({ weighted: true });
    expect(text()).toBe("3 3\n1 2 5\n2 3 7\n1 3 1");
  });

  it("undoing the weighted toggle goes back to detecting weights", () => {
    const { toggle, type, s } = setup("2 1\n1 2");
    toggle({ weighted: true });
    expect(s().textView.overrides.weighted).toBe(true);
    s().undo();
    type("2 1\n1 2 4");
    expect(s().textView.detection.weighted).toBe(true);
    type("2 1\n1 2");
    expect(s().textView.detection.weighted).toBe(false);
  });

  it("replacing or clearing the text forgets the choices", () => {
    for (const reset of [true, false]) {
      const { toggle, s } = setup("3 2\n1 2\n2 3");
      toggle({ indexBase: 0 });
      if (!reset) s().setText("  ");
      s().setText("2 1\n1 2", { replaced: reset });
      expect(s().textView.overrides).toEqual({});
      expect(s().textView.detection.indexBase).toBe(1);
    }
  });

  it("keeps the directed flag while typing", () => {
    const { toggle, type, s } = setup("2 1\n1 2");
    toggle({ directed: true });
    type("2 2\n1 2\n2 1");
    expect(s().editor.graph.directed).toBe(true);
  });

  it("the header item reads the same text again and can be undone", () => {
    const { s, text, size } = setup("3 2\n1 2\n2 3");
    s().setHeader("none");
    expect([text(), size()]).toEqual(["3 2\n1 2\n2 3", [3, 3]]);
    s().undo();
    expect([size(), s().textView.detection.header]).toEqual([[3, 2], "n-m"]);
    s().redo();
    s().setHeader(undefined);
    expect([size(), s().textView.overrides]).toEqual([[3, 2], {}]);
  });

  it("an import replaces the graph and forgets the choices", () => {
    const { s, text, toggle } = setup("3 2\n1 2\n2 3");
    toggle({ weighted: true });
    const graph = buildGraph({ n: 2, edges: [[1, 0]] });
    s().dispatch(
      replaceGraph(s().editor, { graph, layout: new Map() }, "import"),
    );
    expect(text()).toBe("2 1\n1 0");
    expect(s().textView.overrides).toEqual({ indexBase: 0 });
  });
});

describe("size limit (D32, D34)", () => {
  it("text over the limit keeps the graph, and undo brings back the last good text", () => {
    const { s, type, text, size } = setup("2 1\n1 2");
    type("200000 200000\n1 2");
    expect(size()).toEqual([2, 1]);
    expect(s().textView.diagnostics).toHaveLength(1);
    expect(s().past).toHaveLength(1);
    s().undo();
    expect([text(), size()]).toEqual(["2 1\n1 2", [2, 1]]);
    s().undo();
    expect(text()).toBe("");
  });

  it("fixing the text after that is undone to the last good text", () => {
    const { s, type, text } = setup("2 1\n1 2");
    type("3000 1\n1 2", 1000);
    type("3 1\n1 2");
    s().undo();
    expect(text()).toBe("2 1\n1 2");
  });

  it("refuses a node or an edge past the limit and changes nothing", () => {
    const line = `${String(MAX_NODES)} ${String(MAX_EDGES)}`;
    const { s, addNode } = setup(
      [line, ...Array<string>(MAX_EDGES).fill("1 2")].join("\n"),
    );
    const before = s();
    expect(addNode()).toStrictEqual({
      ok: false,
      error: {
        msg: "textCp.error.tooManyNodes",
        args: { count: MAX_NODES + 1, max: MAX_NODES },
      },
    });
    expect(s().dispatch(addEdge(s().editor, "canvas", 0, 1)).ok).toBe(false);
    expect(s()).toBe(before);
  });
});
