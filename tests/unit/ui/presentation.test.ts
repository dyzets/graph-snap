import { describe, expect, it } from "vitest";
import { createEditorStore } from "../../../src/store/editor-store.ts";
import {
  createViewStore,
  PRESENTATION_SCALE,
  setPresenting,
  viewportOf,
} from "../../../src/ui/canvas/view-store.ts";
import { fitViewport } from "../../../src/ui/canvas/viewport.ts";
import { buildGraph } from "../../support/build-graph.ts";

const SIZE = { width: 800, height: 600 };
const at = (x: number, y: number) => ({ x, y, pinned: false });
const small = new Map([
  [0, at(100, 100)],
  [1, at(200, 300)],
]);

function setup() {
  const store = createEditorStore({
    initial: { graph: buildGraph({ n: 2, edges: [[0, 1]] }), layout: small },
  });
  return createViewStore(store);
}

describe("fitViewport in presentation mode", () => {
  it("lets a small graph grow to the presentation size", () => {
    expect(fitViewport(small, SIZE, 1.25)).toEqual({
      center: { x: 150, y: 200 },
      scale: 1.25,
    });
  });

  it("still fits a graph that does not have room for it", () => {
    const wide = new Map([
      [0, at(0, 0)],
      [1, at(1_000, 0)],
    ]);
    expect(fitViewport(wide, SIZE, 1.25)).toEqual(fitViewport(wide, SIZE));
  });

  it("gives an empty graph the presentation size", () => {
    expect(fitViewport(new Map(), SIZE, 1.25).scale).toBe(1.25);
  });
});

describe("setPresenting", () => {
  it("fits at the larger size while the view follows the graph", () => {
    const view = setup();
    setPresenting(view, true);
    expect(view.getState()).toMatchObject({
      presenting: true,
      manual: undefined,
    });
    expect(viewportOf(view.getState(), small, SIZE).scale).toBe(
      PRESENTATION_SCALE,
    );
    setPresenting(view, false);
    expect(viewportOf(view.getState(), small, SIZE).scale).toBe(1);
  });

  it("enlarges a view zoomed by hand around its center, and gives it back", () => {
    const view = setup();
    const manual = { center: { x: 5, y: -7 }, scale: 0.8 };
    view.setState({ manual });
    setPresenting(view, true);
    expect(view.getState().manual).toEqual({ center: manual.center, scale: 1 });
    setPresenting(view, false);
    expect(view.getState().manual?.scale).toBeCloseTo(0.8, 9);
    expect(view.getState().manual?.center).toEqual(manual.center);
  });

  it("does nothing when the mode is already the one asked for", () => {
    const view = setup();
    view.setState({ manual: { center: { x: 0, y: 0 }, scale: 2 } });
    setPresenting(view, false);
    expect(view.getState().manual?.scale).toBe(2);
    setPresenting(view, true);
    setPresenting(view, true);
    expect(view.getState().manual?.scale).toBe(2.5);
  });
});
