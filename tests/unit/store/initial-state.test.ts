import { describe, expect, it } from "vitest";
import en from "../../../src/i18n/en.json" with { type: "json" };
import { validateGraph } from "../../../src/core/validate-graph.ts";
import { canUndo, createEditorStore } from "../../../src/store/editor-store.ts";
import { initialState } from "../../../src/store/initial-state.ts";
import { buildGraph } from "../../support/build-graph.ts";

describe("initial state", () => {
  it("opens the saved graph, even an empty one", () => {
    const state = { graph: buildGraph({ n: 0 }), layout: new Map() };
    expect(initialState({ kind: "loaded", state })).toEqual({ state });
  });

  it("opens the sample graph on the first visit, without a notice", () => {
    const { state, notice } = initialState({ kind: "none" });
    expect(validateGraph(state.graph)).toEqual([]);
    expect(state.graph.nodes.size).toBeGreaterThan(0);
    expect(notice).toBeUndefined();
  });

  it("opens the sample graph with a notice when the saved data is corrupt", () => {
    const { state, notice } = initialState({ kind: "corrupt" });
    expect(state).toEqual(initialState({ kind: "none" }).state);
    expect(notice).toEqual({ msg: "autosave.error.corrupt" });
    expect(en.autosave.error.corrupt).toBeTruthy();
  });
});

describe("a store with an initial state", () => {
  it("shows the graph's text and has nothing to undo", () => {
    const graph = buildGraph({ n: 3, edges: [[1, 2]], indexBase: 0 });
    const s = createEditorStore({
      initial: { graph, layout: new Map() },
    }).getState();
    expect(s.editor.graph).toBe(graph);
    expect(s.textView.text).toBe("3 1\n1 2");
    expect(s.textView.overrides.indexBase).toBe(0);
    expect(canUndo(s)).toBe(false);
  });

  it("keeps numbering and weights through the next keystroke (D33, D34)", () => {
    const graph = buildGraph({ n: 3, weighted: true, indexBase: 0 });
    const store = createEditorStore({ initial: { graph, layout: new Map() } });
    store.getState().setText("3 0\n");
    expect(store.getState().editor.graph).toMatchObject({
      weighted: true,
      indexBase: 0,
    });
  });
});
