import { describe, expect, it, vi } from "vitest";
import { removeNode } from "../../../src/core/commands/index.ts";
import type { EditorState, NodePos } from "../../../src/core/graph.ts";
import { importers } from "../../../src/importers/registry.ts";
import type {
  ImporterEntry,
  ImportInput,
  ImportResult,
} from "../../../src/importers/types.ts";
import { createEditorStore } from "../../../src/store/editor-store.ts";
import { createViewStore } from "../../../src/ui/canvas/view-store.ts";
import {
  createImportFlow,
  type ImportFlow,
  type ImportStage,
} from "../../../src/ui/import/import-flow.ts";
import { nodeNow } from "../../../src/ui/import/import-draft.ts";
import type { ImporterRunner } from "../../../src/ui/import/importer-runner.ts";
import type { AlgorithmRunner } from "../../../src/ui/player/algorithm-runner.ts";
import { buildGraph } from "../../support/build-graph.ts";
import { fakeFrames } from "../../support/fake-frames.ts";

const textCp = importers.find(({ id }) => id === "text-cp");
if (textCp === undefined) throw new Error("text-cp is not registered");

const OPEN: EditorState = {
  graph: buildGraph({ n: 2, edges: [[0, 1]] }),
  layout: new Map([
    [0, { x: 0, y: 0, pinned: false }],
    [1, { x: 50, y: 0, pinned: false }],
  ]),
};

const noAlgorithms: AlgorithmRunner = {
  run: () => Promise.resolve(undefined),
  cancel: () => undefined,
};

/** Runs importers on this thread; `hold` keeps the next import waiting until released. */
function fakeRunner(answer?: (input: ImportInput) => Promise<ImportResult>) {
  let gate: Promise<void> | undefined;
  const cancel = vi.fn();
  const runner: ImporterRunner = {
    run: async (id, input, onProgress) => {
      const waiting = gate;
      gate = undefined;
      await waiting;
      onProgress?.(0.5);
      if (answer !== undefined) return answer(input);
      const entry = importers.find((e) => e.id === id);
      if (entry === undefined) throw new Error(`no ${id}`);
      return (await entry.get()).import(input, new AbortController().signal);
    },
    cancel,
  };
  const hold = (): (() => void) => {
    let open: () => void = () => undefined;
    gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    return open;
  };
  return { runner, hold, cancel };
}

function setup({ runner, hold, cancel } = fakeRunner()) {
  const store = createEditorStore({ initial: OPEN });
  const view = createViewStore(store);
  const textSync = { edited: vi.fn(), flush: vi.fn(), left: vi.fn() };
  const frames = fakeFrames();
  const flow = createImportFlow({ store, view, textSync }, runner, {
    layout: frames,
    runner: noAlgorithms,
  });
  return { store, view, textSync, frames, flow, hold, cancel };
}

const stageOf = (flow: ImportFlow): ImportStage => flow.state.getState().stage;

function draftOf(flow: ImportFlow) {
  const stage = stageOf(flow);
  if (stage.kind !== "draft") throw new Error(`stage is ${stage.kind}`);
  return stage.draft;
}

const text = (t: string): ImportInput => ({ kind: "text", text: t });

describe("import flow", () => {
  it("goes from the input to a draft, leaving the open graph alone", async () => {
    const { flow, store, frames } = setup();
    flow.choose(textCp);
    expect(stageOf(flow)).toEqual({ kind: "input", entry: textCp });
    await flow.submit(text("3 2\n1 2\n2 3"));
    const draft = draftOf(flow);
    frames.settle();
    expect(draft.session.store.getState().editor.graph.edges.size).toBe(2);
    expect(draft.session.store.getState().editor.layout.size).toBe(3);
    expect(store.getState().editor).toBe(OPEN);
    expect(store.getState().past).toEqual([]);
  });

  it("shows progress while the importer works", async () => {
    const { flow, hold } = setup();
    flow.choose(textCp);
    const release = hold();
    const done = flow.submit(text("1 2"));
    expect(stageOf(flow)).toMatchObject({
      kind: "loading",
      progress: undefined,
    });
    release();
    await done;
    expect(stageOf(flow).kind).toBe("draft");
  });

  it("keeps the dialog open with the reason when the input gives no graph", async () => {
    const { flow } = setup();
    flow.choose(textCp);
    await flow.submit(text("x y\n1.5 2"));
    expect(stageOf(flow)).toEqual({
      kind: "input",
      entry: textCp,
      failure: { reason: { msg: "importers.error.noValidLine" }, line: 1 },
    });
    await flow.submit(text("1 2"));
    expect(stageOf(flow).kind).toBe("draft");
  });

  it("says that the import failed when the importer breaks", async () => {
    const { flow } = setup(fakeRunner(() => Promise.reject(new Error("boom"))));
    flow.choose(textCp);
    await flow.submit(text("1 2"));
    expect(stageOf(flow)).toMatchObject({
      kind: "input",
      failure: { reason: { msg: "importers.error.failed" } },
    });
  });

  it("asks for a reload when it breaks after a new version took over", async () => {
    vi.resetModules();
    const update = await import("../../../src/ui/app-update.ts");
    const flowModule = await import("../../../src/ui/import/import-flow.ts");
    const listeners: (() => void)[] = [];
    update.watchForNewVersion({
      controller: {},
      addEventListener: (_type, listener) => listeners.push(listener),
    });
    for (const listener of listeners) listener();
    // Fresh modules, so that the import flow sees this page as outdated and the other
    // tests do not.
    const store = createEditorStore({ initial: OPEN });
    const textSync = { edited: vi.fn(), flush: vi.fn(), left: vi.fn() };
    const flow = flowModule.createImportFlow(
      { store, view: createViewStore(store), textSync },
      fakeRunner(() => Promise.reject(new Error("no worker"))).runner,
      { layout: fakeFrames(), runner: noAlgorithms },
    );
    flow.choose(textCp);
    await flow.submit(text("1 2"));
    expect(flow.state.getState().stage).toMatchObject({
      failure: { reason: { msg: "app.updated" } },
    });
  });

  it("cancel stops the import and goes back to the input; again closes", async () => {
    const { flow, hold, cancel } = setup();
    flow.choose(textCp);
    const release = hold();
    const done = flow.submit(text("1 2"));
    flow.cancel();
    expect(cancel).toHaveBeenCalled();
    expect(stageOf(flow)).toEqual({ kind: "input", entry: textCp });
    release();
    await done;
    // The answer of the cancelled import is not used.
    expect(stageOf(flow)).toEqual({ kind: "input", entry: textCp });
    flow.cancel();
    expect(stageOf(flow)).toEqual({ kind: "closed" });
  });

  it("use replaces the open graph with the draft as edited, in one undo step", async () => {
    const { flow, store, view, textSync, frames } = setup();
    view.setState({ selection: { kind: "node", id: 1 } });
    flow.choose(textCp);
    await flow.submit(text("3 2\n1 2\n2 3"));
    const draft = draftOf(flow);
    frames.settle();
    const drafted = draft.session.store;
    drafted
      .getState()
      .dispatch(removeNode(drafted.getState().editor, "canvas", 0));
    // Draft edits have an undo of their own and stay out of the open graph's.
    expect(drafted.getState().past.length).toBe(1);
    expect(store.getState().past).toEqual([]);

    flow.use();
    expect(textSync.flush).toHaveBeenCalled();
    expect(store.getState().editor).toBe(drafted.getState().editor);
    expect(store.getState().editor.graph.nodes.size).toBe(2);
    expect(store.getState().past.map((e) => e.command.label)).toEqual([
      "command.import",
    ]);
    expect(view.getState().selection).toBeUndefined();
    expect(stageOf(flow)).toEqual({ kind: "closed" });

    store.getState().undo();
    expect(store.getState().editor).toBe(OPEN);
  });

  it("discard closes the draft and changes nothing", async () => {
    const { flow, store } = setup();
    flow.choose(textCp);
    await flow.submit(text("1 2"));
    flow.discard();
    expect(stageOf(flow)).toEqual({ kind: "closed" });
    expect(store.getState().editor).toBe(OPEN);
    expect(store.getState().past).toEqual([]);
  });

  it("opens nothing else while an import is open", async () => {
    const { flow } = setup();
    flow.choose(textCp);
    const other: ImporterEntry = { ...textCp, id: "other" };
    flow.choose(other);
    expect(stageOf(flow)).toEqual({ kind: "input", entry: textCp });
    await flow.submit(text("1 2"));
    flow.choose(other);
    expect(stageOf(flow).kind).toBe("draft");
  });

  it("keeps the lines of the input for warnings, also from a file", async () => {
    const { flow } = setup();
    flow.choose(textCp);
    const file = new File(["2 1\n1 2\nx"], "g.txt");
    await flow.submit({ kind: "file", file });
    const draft = draftOf(flow);
    expect(draft.warnings.map((w) => w.target?.line)).toEqual([3]);
    expect(draft.lines?.[2]).toBe("x");
  });
});

describe("import draft", () => {
  const placed = (n: number) =>
    new Map<number, NodePos>(
      Array.from({ length: n }, (_, id) => [
        id,
        { x: id * 60, y: 0, pinned: false },
      ]),
    );
  const uncertain: ImportResult = {
    graph: buildGraph({
      n: 4,
      edges: [
        [0, 1],
        [2, 3],
      ],
    }),
    layout: placed(4),
    confidence: {
      nodes: new Map([
        [1, 0.5],
        [3, 0.79],
        [2, 0.8],
      ]),
      edges: new Map([
        [0, 0.9],
        [1, 0.2],
      ]),
    },
    warnings: [{ msg: "x", target: { node: 3 } }],
  };

  it("marks what is less certain than 0.8 and keeps marks on their nodes", async () => {
    const { flow, frames } = setup(
      fakeRunner(() => Promise.resolve(uncertain)),
    );
    flow.choose(textCp);
    await flow.submit(text(""));
    const { session, marks } = draftOf(flow);
    frames.settle();
    expect(marks.getState().doubt).toEqual({
      nodes: new Set([1, 3]),
      edges: new Set([1]),
    });

    // Node 0 goes: the others move down, and so do their marks and warnings.
    const { store } = session;
    const remove = removeNode(store.getState().editor, "canvas", 0);
    store.getState().dispatch(remove);
    expect(marks.getState().doubt).toEqual({
      nodes: new Set([0, 2]),
      edges: new Set([1]),
    });
    expect(nodeNow(marks.getState().origins, 3)).toBe(2);
    expect(nodeNow(marks.getState().origins, 0)).toBeUndefined();

    store.getState().undo();
    expect(marks.getState().doubt.nodes).toEqual(new Set([1, 3]));
  });

  it("drops the mark of a deleted edge", async () => {
    const { flow } = setup(fakeRunner(() => Promise.resolve(uncertain)));
    flow.choose(textCp);
    await flow.submit(text(""));
    const { session, marks } = draftOf(flow);
    const { store } = session;
    store.getState().dispatch(removeNode(store.getState().editor, "canvas", 3));
    expect(marks.getState().doubt.edges).toEqual(new Set());
  });
});
