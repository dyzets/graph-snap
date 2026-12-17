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

  it("opens a saved layout exactly as it was", () => {
    const saved = setup();
    saved.frames.settle();
    const state = saved.s().editor;
    const { frames, s } = setup(state);
    expect(frames.pending()).toBe(0);
    expect(s().editor).toBe(state);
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
    frames.tick();
    expect(writes).toBe(1);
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
    const full = frames.settle();
    s().dispatch(addNode(s().editor, "canvas"));
    s().dispatch(addEdge(s().editor, "canvas", 3, 4));
    expect(layout().has(4)).toBe(true);
    const light = frames.settle();
    expect(light).toBeGreaterThan(0);
    expect(light).toBeLessThan(full);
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

    s().dispatch(setPinned(s().editor, "canvas", [0], true));
    force.endDrag();
    frames.settle();
    expect(layout().get(0)).toEqual({ x: 600, y: 0, pinned: true });
    expect(s().layoutRunning).toBe(false);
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
