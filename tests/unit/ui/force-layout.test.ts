import { describe, expect, it } from "vitest";
import {
  addEdge,
  addNode,
  moveNodes,
  removeNode,
  replaceGraph,
  setFlags,
  setPinned,
  setStyle,
} from "../../../src/core/commands/index.ts";
import type { EditorState, Layout } from "../../../src/core/graph.ts";
import { createEditorStore } from "../../../src/store/editor-store.ts";
import { problems } from "../../../src/ui/layout/arrange.ts";
import { startForceLayout } from "../../../src/ui/layout/force-layout.ts";
import { buildGraph } from "../../support/build-graph.ts";
import { fakeFrames } from "../../support/fake-frames.ts";

const PATH = buildGraph({
  n: 4,
  edges: [
    [0, 1],
    [1, 2],
    [2, 3],
  ],
});

function setup(initial: EditorState = { graph: PATH, layout: new Map() }) {
  const frames = fakeFrames();
  const store = createEditorStore({ initial });
  const s = () => store.getState();
  const force = startForceLayout(store, {
    ...frames,
    viewCenter: () => ({ x: 300, y: 200 }),
  });
  return { frames, s, force, layout: () => s().editor.layout };
}

const closest = (layout: Layout): number => {
  const points = [...layout.values()];
  return Math.min(
    ...points.flatMap((a, i) =>
      points.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)),
    ),
  );
};

describe("force layout", () => {
  it("places every node at once, then spreads them out and stops", () => {
    const { frames, s, layout } = setup();
    expect(layout().size).toBe(4);
    expect(s().layoutRunning).toBe(true);
    expect(frames.settle()).toBeLessThan(80);
    expect(s().layoutRunning).toBe(false);
    expect(closest(layout())).toBeGreaterThan(50);
    expect(s().past).toEqual([]);
  });

  it("places the nodes of the same graph when it comes back without positions", () => {
    const { frames, s, layout } = setup();
    frames.settle();
    const after = { graph: PATH, layout: new Map() };
    s().dispatch(replaceGraph(s().editor, after, "import"));
    expect(layout().size).toBe(4);
    frames.settle();
    expect(closest(layout())).toBeGreaterThan(50);
  });

  it("opens a saved layout exactly as it was", () => {
    const saved = setup();
    saved.frames.settle();
    const state = saved.s().editor;
    const { frames, s } = setup(state);
    expect(frames.pending()).toBe(0);
    expect(s().editor).toBe(state);
  });

  it("keeps the positions that come with a link, and finds those that do not", () => {
    const sent: Layout = new Map(
      [0, 1, 2].map((id) => [id, { x: id * 10, y: 5, pinned: false }]),
    );
    const graph = buildGraph({ n: 3, edges: [[0, 2]] });
    const { frames, s, layout } = setup();
    // The layout of the old graph is still running.
    s().dispatch(replaceGraph(s().editor, { graph, layout: sent }, "link"));
    frames.settle();
    expect(layout()).toEqual(sent);
    expect(s().layoutRunning).toBe(false);

    const without = { graph: PATH, layout: new Map() };
    s().dispatch(replaceGraph(s().editor, without, "link"));
    frames.settle();
    expect(closest(layout())).toBeGreaterThan(50);
  });

  it("keeps the arrangement made in an import's draft (D53)", () => {
    const arranged: Layout = new Map(
      [0, 1, 2, 3].map((id) => [id, { x: id * 40, y: id % 2, pinned: false }]),
    );
    const { frames, s, layout } = setup();
    frames.settle();
    // Another graph, so that the layout does not keep it only for being the same.
    const graph = buildGraph({
      n: 4,
      edges: [
        [0, 2],
        [1, 3],
      ],
    });
    s().dispatch(
      replaceGraph(s().editor, { graph, layout: arranged }, "import"),
    );
    frames.settle();
    expect(layout()).toEqual(arranged);
  });

  it("writes the store once per frame", () => {
    const frames = fakeFrames();
    const store = createEditorStore({
      initial: { graph: PATH, layout: new Map() },
    });
    startForceLayout(store, frames);
    let writes = 0;
    store.subscribe((now, before) => {
      if (now.editor !== before.editor) writes++;
    });
    let most = 0;
    while (frames.pending() > 0) {
      writes = 0;
      frames.tick();
      most = Math.max(most, writes);
    }
    expect(most).toBe(1);
  });

  it("gives the same result for the same graph", () => {
    const [a, b] = [setup(), setup()];
    a.frames.settle();
    b.frames.settle();
    expect(a.layout()).toEqual(b.layout());
  });

  it("keeps the drawing where it is", () => {
    const { frames, layout } = setup();
    frames.settle();
    const xs = [...layout().values()].map(({ x }) => x);
    expect(Math.abs(xs.reduce((a, b) => a + b) / 4 - 300)).toBeLessThan(30);
  });

  it("runs lightly when the structure changes", () => {
    const { frames, s, layout } = setup();
    frames.settle();
    const before = layout();
    s().dispatch(addNode(s().editor, "canvas"));
    s().dispatch(addEdge(s().editor, "canvas", 3, 4));
    expect(layout().has(4)).toBe(true);
    expect(frames.settle()).toBeGreaterThan(0);
    for (const [id, { x, y }] of before) {
      const now = layout().get(id);
      expect(Math.hypot(x - (now?.x ?? NaN), y - (now?.y ?? NaN))).toBeLessThan(
        100,
      );
    }
  });

  it("leaves a node added at a point where it is, until an edge reaches it", () => {
    const { frames, s, layout } = setup();
    frames.settle();
    s().dispatch(addNode(s().editor, "canvas", { x: 310, y: 210 }));
    expect(frames.pending()).toBe(0);
    expect(layout().get(4)).toMatchObject({ x: 310, y: 210 });
    s().dispatch(addEdge(s().editor, "canvas", 0, 4));
    frames.settle();
    expect(layout().get(4)).not.toMatchObject({ x: 310, y: 210 });
  });

  it("does not run for colors, flags, pins or moved nodes", () => {
    const { frames, s, layout } = setup();
    frames.settle();
    const editor = () => s().editor;
    s().dispatch(
      setStyle(editor(), "canvas", {
        nodes: new Map([[0, { color: "#111111" }]]),
      }),
    );
    s().dispatch(setFlags(editor(), "toolbar", { directed: true }));
    s().dispatch(setPinned(editor(), "toolbar", [0], true));
    s().dispatch(moveNodes(editor(), "canvas", new Map([[1, { x: 7, y: 8 }]])));
    expect(frames.pending()).toBe(0);
    expect(layout().get(1)).toMatchObject({ x: 7, y: 8 });
  });

  it("pinned nodes stay put on re-layout, and moved nodes start from their new place", () => {
    const { frames, s, force, layout } = setup();
    frames.settle();
    s().dispatch(
      moveNodes(s().editor, "canvas", new Map([[1, { x: 900, y: 900 }]])),
    );
    s().dispatch(setPinned(s().editor, "toolbar", [1], true));
    const before = layout().get(0);
    force.relayout();
    frames.settle();
    expect(layout().get(1)).toEqual({ x: 900, y: 900, pinned: true });
    expect(layout().get(0)).not.toEqual(before);
  });

  it("holds a dragged node at the pointer and keeps running until it is released", () => {
    const { frames, s, force, layout } = setup();
    frames.settle();
    const neighbor = layout().get(1);
    force.dragTo(0, { x: 600, y: 0 });
    for (let i = 0; i < 300; i++) frames.tick();
    expect(layout().get(0)).toMatchObject({ x: 600, y: 0 });
    expect(layout().get(1)).not.toEqual(neighbor);
    expect(frames.pending()).toBe(1);

    // Dropped without a pin: it stays there while the others make room (D40).
    s().dispatch(
      moveNodes(s().editor, "canvas", new Map([[0, { x: 610, y: 5 }]])),
    );
    force.endDrag();
    expect(frames.settle()).toBeGreaterThan(1);
    expect(layout().get(0)).toEqual({ x: 610, y: 5, pinned: false });
    expect(s().layoutRunning).toBe(false);
  });

  it("lets a node move again when it is unpinned", () => {
    const { frames, s, layout } = setup();
    frames.settle();
    const far = { x: 2000, y: 0, pinned: true };
    s().dispatch(moveNodes(s().editor, "canvas", new Map([[3, far]])));
    expect(frames.pending()).toBe(0);
    s().dispatch(setPinned(s().editor, "canvas", [3], false));
    frames.settle();
    expect(layout().get(3)?.x).toBeLessThan(1500);
  });

  it("a pin set while nodes glide to their places holds from there", () => {
    const { frames, s, force, layout } = setup();
    frames.settle();
    s().dispatch(
      moveNodes(s().editor, "canvas", new Map([[1, { x: 900, y: 900 }]])),
    );
    force.relayout();
    const start = layout().get(1);
    while (layout().get(1) === start || layout().get(1)?.x === 900)
      frames.tick();
    s().dispatch(setPinned(s().editor, "canvas", [1], true));
    const held = layout().get(1);
    frames.settle();
    expect(layout().get(1)).toEqual(held);
  });

  it("typing untangles the drawing, and leaves a clear one nearly as it was", () => {
    const { frames, s, layout } = setup();
    frames.settle();
    const before = layout();
    s().setText("5 4\n0 1\n1 2\n2 3\n3 4");
    frames.settle();
    for (const [id, { x, y }] of before) {
      const now = layout().get(id);
      expect(Math.hypot(x - (now?.x ?? NaN), y - (now?.y ?? NaN))).toBeLessThan(
        150,
      );
    }

    // Two paths that cross, as they might after many edits.
    const tangled = new Map(
      [
        [0, 0],
        [300, 300],
        [300, 0],
        [0, 300],
        [600, 150],
      ].map(([x = 0, y = 0], id) => [id, { x, y }]),
    );
    s().dispatch(moveNodes(s().editor, "canvas", tangled));
    s().setText("5 4\n0 1\n2 3\n1 2\n1 4");
    frames.settle();
    expect(problems(s().editor.graph, layout())).toBe(0);
  });

  it("drops the drag when the graph changes under it", () => {
    const { frames, s, force, layout } = setup();
    frames.settle();
    force.dragTo(3, { x: 600, y: 0 });
    s().dispatch(removeNode(s().editor, "canvas", 3));
    frames.settle();
    expect(layout().size).toBe(3);
    expect(s().layoutRunning).toBe(false);
  });

  it("stops when the graph becomes empty or the layout is disposed", () => {
    const empty = setup();
    const { s } = empty;
    s().dispatch(
      replaceGraph(
        s().editor,
        { graph: buildGraph({ n: 0 }), layout: new Map() },
        "import",
      ),
    );
    expect(empty.frames.pending()).toBe(0);
    expect(s().layoutRunning).toBe(false);

    const disposed = setup();
    disposed.force.dispose();
    expect(disposed.frames.pending()).toBe(0);
    expect(disposed.s().layoutRunning).toBe(false);
  });
});
