import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { replaceGraph } from "../../../src/core/commands/index.ts";
import type { EditorState } from "../../../src/core/graph.ts";
import { parseCpText } from "../../../src/core/text-cp/index.ts";
import {
  canRedo,
  canUndo,
  createEditorStore,
  type EditorStore,
  TYPING_PAUSE_MS,
} from "../../../src/store/editor-store.ts";
import { editorStateArb } from "../../support/arbitraries.ts";
import { snapshot, stepArb, toCommand } from "../../support/editor-state.ts";

const textArb = fc
  .array(
    fc
      .array(
        fc.oneof(
          fc.nat({ max: 5 }).map(String),
          fc.constantFrom("x", "-1", "9999"),
        ),
        {
          maxLength: 4,
        },
      )
      .map((tokens) => tokens.join(" ")),
    { maxLength: 7 },
  )
  .map((lines) => lines.join("\n"));

const actionArb = fc.oneof(
  {
    weight: 4,
    arbitrary: stepArb.map((step) => ({ type: "command" as const, step })),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      type: fc.constant("text" as const),
      text: textArb,
      replaced: fc.boolean(),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      type: fc.constant("header" as const),
      header: fc.constantFrom("n-m", "n", "none", undefined),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      type: fc.constantFrom("undo" as const, "redo" as const),
    }),
  },
);
type Action = typeof actionArb extends fc.Arbitrary<infer T> ? T : never;

function act(store: EditorStore, action: Action): void {
  const s = store.getState();
  switch (action.type) {
    case "command": {
      const command = toCommand(s.editor, action.step);
      if (command !== undefined) s.dispatch(command);
      break;
    }
    case "text":
      s.setText(action.text, { replaced: action.replaced });
      break;
    case "header":
      s.setHeader(action.header);
      break;
    default:
      s[action.type]();
  }
}

/** A store that starts from a random graph, with an empty history. */
function storeWith(start: EditorState): EditorStore {
  const store = createEditorStore();
  const s = store.getState();
  s.dispatch(replaceGraph(s.editor, start, "import"));
  store.setState({ past: [] });
  return store;
}

const structure = ({ graph }: EditorState) => ({
  flags: [graph.directed, graph.weighted, graph.indexBase],
  n: graph.nodes.size,
  edges: [...graph.edges.values()].map(({ u, v, w }) =>
    graph.weighted && w !== undefined ? [u, v, w + 0] : [u, v],
  ),
});

const sequenceArb = fc.tuple(
  editorStateArb(),
  fc.array(actionArb, { maxLength: 25 }),
);

describe("editor store", () => {
  it("always shows text that reads back as the graph on the canvas", async () => {
    await fc.assert(
      fc.property(sequenceArb, ([start, actions]) => {
        const store = storeWith(start);
        for (const action of actions) {
          act(store, action);
          const { editor, committedView } = store.getState();
          const { graph } = parseCpText(committedView.text, {
            directed: editor.graph.directed,
            overrides: committedView.overrides,
          });
          if (graph === undefined)
            throw new Error("committed text gives no graph");
          expect(structure({ graph, layout: new Map() })).toEqual(
            structure(editor),
          );
        }
      }),
    );
  });

  it("undo all returns to the start and redo all returns to the end", async () => {
    await fc.assert(
      fc.property(sequenceArb, ([start, actions]) => {
        const store = storeWith(start);
        const startView = store.getState().textView;
        for (const action of actions) act(store, action);
        while (canRedo(store.getState())) store.getState().redo();
        // Text that gives no graph is not part of the history; undo drops it first.
        const { textView, committedView } = store.getState();
        if (textView !== committedView) store.getState().undo();
        const end = store.getState();

        while (canUndo(store.getState())) store.getState().undo();
        expect(snapshot(store.getState().editor)).toStrictEqual(
          snapshot(start),
        );
        expect(store.getState().textView).toEqual(startView);
        while (canRedo(store.getState())) store.getState().redo();
        expect(snapshot(store.getState().editor)).toStrictEqual(
          snapshot(end.editor),
        );
        expect(store.getState().textView).toEqual(end.textView);
      }),
    );
  });

  it("one undo after a run of typing returns to the state before it (D18)", async () => {
    await fc.assert(
      fc.property(
        editorStateArb(),
        fc.array(fc.tuple(textArb, fc.nat({ max: TYPING_PAUSE_MS - 1 })), {
          minLength: 1,
          maxLength: 10,
        }),
        (start, texts) => {
          let time = 0;
          const store = createEditorStore({ now: () => time });
          store
            .getState()
            .dispatch(replaceGraph(store.getState().editor, start, "import"));
          const before = store.getState();
          for (const [text, pause] of texts) {
            time += pause;
            store.getState().noteKeystroke();
            store.getState().setText(text);
          }
          const { past, textView, committedView } = store.getState();
          expect(past.length - before.past.length).toBeLessThanOrEqual(1);
          if (textView !== committedView) store.getState().undo();
          if (store.getState().past.length > before.past.length)
            store.getState().undo();
          expect(snapshot(store.getState().editor)).toStrictEqual(
            snapshot(start),
          );
          expect(store.getState().textView).toEqual(before.textView);
        },
      ),
    );
  });
});
