import { createStore, type StoreApi } from "zustand/vanilla";
import { carryOver } from "../core/carry-over.ts";
import {
  type Command,
  isTextEdit,
  replaceGraph,
} from "../core/commands/index.ts";
import type { EditorState, Graph, NodeId, NodePos } from "../core/graph.ts";
import type { I18nKey, I18nMessage } from "../core/i18n-key.ts";
import type { Drawing } from "../core/drawing.ts";
import { commandPair } from "../core/commands/command.ts";
import { limitProblem } from "../core/limits.ts";
import { isNamed } from "../core/node-name.ts";
import type { DetectionOverrides, HeaderStyle } from "../core/text-cp/index.ts";
import { namedText, readText, type TextView, writeText } from "./text-view.ts";

export const MAX_HISTORY = 200;
/** Typing that pauses this long starts a new undo step (D18). */
export const TYPING_PAUSE_MS = 1_000;

interface HistoryEntry {
  readonly command: Command;
  /** The text box before and after the command; undo and redo show it verbatim (D37). */
  readonly viewBefore: TextView;
  readonly viewAfter: TextView;
  /** Only for a step that changed the drawing (D66). */
  readonly drawing?: { readonly before: Drawing; readonly after: Drawing };
}

export interface DispatchOptions {
  /** Join the top undo entry if it is a text edit and its typing group is still open. */
  readonly merge?: "text";
}

export type DispatchResult =
  { readonly ok: true } | { readonly ok: false; readonly error: I18nMessage };

export interface EditorStoreState {
  readonly editor: EditorState;
  /** Drawn by hand over the graph, which it does not change (D66). */
  readonly drawing: Drawing;
  readonly textView: TextView;
  /** The last text that gave a graph; differs from textView only when over the limit. */
  readonly committedView: TextView;
  readonly past: readonly HistoryEntry[];
  readonly future: readonly HistoryEntry[];
  readonly typingOpen: boolean;
  /** Goes up with every structure command, undo and redo: a shown run is then over (D25). */
  readonly structureVersion: number;
  /** Force layout is moving nodes; autosave waits for it to stop (spec 7.3). */
  readonly layoutRunning: boolean;

  /** The only way to change the graph. Refuses a result over the size limit (D34). */
  dispatch(command: Command, options?: DispatchOptions): DispatchResult;
  /** One undo step, in the same history as the graph. */
  setDrawing(drawing: Drawing, label: I18nKey): void;
  undo(): void;
  redo(): void;

  /** Called on every keystroke, before the debounced setText. */
  noteKeystroke(): void;
  /** Called when the text box loses focus. */
  closeTyping(): void;
  /** Reads the text box. `replaced` means the whole text was replaced, as by a paste. */
  setText(text: string, options?: { readonly replaced?: boolean }): void;
  /** Reads the same text with another header, or detects it again (D34). */
  setHeader(header: HeaderStyle | undefined): void;

  /** Reads the nodes of the text as names or as numbers (D64). */
  setNames(names: boolean): void;

  /** Force layout only: no command, no history (D17). Keeps each node's pinned state. */
  updateLayout(
    positions: ReadonlyMap<NodeId, { readonly x: number; readonly y: number }>,
  ): void;
  setLayoutRunning(running: boolean): void;
}

export type EditorStore = StoreApi<EditorStoreState>;

export const canUndo = (s: EditorStoreState): boolean =>
  s.past.length > 0 || s.textView !== s.committedView;
export const canRedo = (s: EditorStoreState): boolean => s.future.length > 0;

const EMPTY: EditorState = {
  graph: {
    directed: false,
    weighted: false,
    indexBase: 1,
    nodes: new Map(),
    edges: new Map(),
    nextEdgeId: 0,
  },
  layout: new Map(),
};

export interface EditorStoreOptions {
  /** What the editor opens with; not an undo step. Empty when left out. */
  readonly initial?: EditorState;
  readonly drawing?: Drawing;
  /** Milliseconds; replaceable in tests. */
  readonly now?: () => number;
}

export function createEditorStore({
  initial = EMPTY,
  drawing: initialDrawing = [],
  now = Date.now,
}: EditorStoreOptions = {}): EditorStore {
  let lastKeystroke = -Infinity;

  return createStore<EditorStoreState>()((set, get) => {
    const versionAfter = ({ affects }: Command): number =>
      get().structureVersion + (affects === "structure" ? 1 : 0);

    /** The text box after `command` led to `after`. */
    const viewAfter = (
      command: Command,
      after: EditorState,
      overrides: DetectionOverrides,
    ): TextView => {
      const { editor, textView } = get();
      const named = bringsNewGraph(command)
        ? isNamed(after.graph)
        : textView.detection.names === true;
      // A name is part of a text with names, so a new one on the canvas is written there.
      const renamed =
        named &&
        command.affects === "style" &&
        hasOtherLabels(editor.graph, after.graph);
      if (command.affects !== "structure" && !renamed) return textView;
      if (isTextEdit(command)) {
        return readText(command.text.after, overrides, after.graph.directed)
          .view;
      }
      return writeText(after.graph, textView, overrides, named);
    };

    const commit = (
      command: Command,
      overrides: DetectionOverrides,
      merge: boolean,
    ): DispatchResult => {
      const { editor, drawing, textView, committedView, past, typingOpen } =
        get();
      const after = command.apply(editor);
      const error = limitProblem(after.graph);
      if (error !== undefined) return { ok: false, error };

      const view = viewAfter(
        command,
        after,
        nextOverrides(command, editor.graph, after.graph, overrides),
      );
      // It was drawn over another graph.
      const wiped = drawing.length > 0 && bringsNewGraph(command);
      const entry: HistoryEntry = {
        ...(wiped ? { drawing: { before: drawing, after: [] } } : {}),
        command,
        viewBefore: committedView,
        viewAfter: view === textView ? committedView : view,
      };
      const top = past.at(-1);
      const merged =
        merge && typingOpen && top !== undefined
          ? mergeTextEdits(top, entry)
          : undefined;
      set({
        editor: after,
        ...(wiped ? { drawing: [] } : {}),
        // Layout and style commands leave the text box as it is, readable or not.
        ...(view === textView ? {} : { textView: view, committedView: view }),
        past:
          merged === undefined
            ? [...past, entry].slice(-MAX_HISTORY)
            : [...past.slice(0, -1), merged],
        future: [],
        typingOpen: merge,
        structureVersion: versionAfter(command),
      });
      return { ok: true };
    };

    const editText = (
      text: string,
      overrides: DetectionOverrides,
      merge: boolean,
    ): void => {
      const { editor, committedView } = get();
      const wasNamed = committedView.detection.names === true;
      const { view, graph } = readText(text, overrides, editor.graph.directed);
      if (graph === undefined) {
        // Over the limit: show the text and its error, keep the graph (D32).
        set({ textView: view });
        return;
      }
      commit(
        replaceGraph(editor, carryOver(editor, graph, wasNamed), "text", {
          before: committedView.text,
          after: text,
        }),
        overrides,
        merge,
      );
    };

    /** Applies a command from history, which needs no limit check or new entry. */
    const replay = (
      command: Command,
      view: TextView,
    ): Partial<EditorStoreState> => ({
      editor: command.apply(get().editor),
      // The same view for layout and style commands, which leave the text box alone.
      ...(view === get().committedView
        ? {}
        : { textView: view, committedView: view }),
      typingOpen: false,
      structureVersion: versionAfter(command),
    });

    const emptyView = readText("", {}, false).view;
    const initialView =
      initial === EMPTY
        ? emptyView
        : writeText(initial.graph, emptyView, {}, isNamed(initial.graph));
    return {
      editor: initial,
      drawing: initialDrawing,
      textView: initialView,
      committedView: initialView,
      past: [],
      future: [],
      typingOpen: false,
      structureVersion: 0,
      layoutRunning: false,

      dispatch: (command, options) =>
        commit(
          command,
          get().textView.overrides,
          options?.merge === "text" && isTextEdit(command),
        ),

      setDrawing: (drawing, label) => {
        const { drawing: before, past, committedView } = get();
        const same = (s: EditorState) => s;
        const entry: HistoryEntry = {
          command: commandPair(
            { label, origin: "canvas", affects: "layout" },
            same,
            same,
          ),
          viewBefore: committedView,
          viewAfter: committedView,
          drawing: { before, after: drawing },
        };
        set({
          drawing,
          past: [...past, entry].slice(-MAX_HISTORY),
          future: [],
          typingOpen: false,
        });
      },

      undo: () => {
        const { past, future, textView, committedView } = get();
        if (textView !== committedView) {
          set({ textView: committedView, typingOpen: false });
          return;
        }
        const entry = past.at(-1);
        if (entry === undefined) return;
        set({
          ...replay(entry.command.invert(), entry.viewBefore),
          ...(entry.drawing && { drawing: entry.drawing.before }),
          past: past.slice(0, -1),
          future: [...future, entry],
        });
      },

      redo: () => {
        const { past, future } = get();
        const entry = future.at(-1);
        if (entry === undefined) return;
        set({
          ...replay(entry.command, entry.viewAfter),
          ...(entry.drawing && { drawing: entry.drawing.after }),
          past: [...past, entry],
          future: future.slice(0, -1),
        });
      },

      noteKeystroke: () => {
        const time = now();
        if (time - lastKeystroke >= TYPING_PAUSE_MS) get().closeTyping();
        lastKeystroke = time;
      },

      closeTyping: () => {
        if (get().typingOpen) set({ typingOpen: false });
      },

      setText: (text, options) => {
        const { textView } = get();
        if (text === textView.text) return;
        const cleared = options?.replaced === true || text.trim() === "";
        editText(text, cleared ? {} : textView.overrides, true);
      },

      setHeader: (header) => {
        const { text, overrides } = get().textView;
        const { indexBase, weighted, names } = overrides;
        editText(
          text,
          {
            ...(indexBase === undefined ? {} : { indexBase }),
            ...(weighted === undefined ? {} : { weighted }),
            ...(names === undefined ? {} : { names }),
            ...(header === undefined ? {} : { header }),
          },
          false,
        );
      },

      setNames: (names) => {
        const { editor, textView } = get();
        // Labels set on the canvas become the names, instead of being lost.
        const labeled = [...editor.graph.nodes.values()].some(
          ({ label }) => label !== undefined,
        );
        const text =
          names && labeled && textView.detection.names !== true
            ? namedText(editor.graph, textView)
            : textView.text;
        editText(text, { ...textView.overrides, names }, false);
      },

      updateLayout: (positions) => {
        const { editor } = get();
        const layout = new Map<NodeId, NodePos>(editor.layout);
        for (const [id, { x, y }] of positions) {
          if (!editor.graph.nodes.has(id)) continue;
          layout.set(id, { x, y, pinned: layout.get(id)?.pinned ?? false });
        }
        set({ editor: { ...editor, layout } });
      },

      setLayoutRunning: (running) => {
        if (get().layoutRunning !== running) set({ layoutRunning: running });
      },
    };
  });
}

const hasOtherLabels = (before: Graph, after: Graph): boolean =>
  [...after.nodes].some(
    ([id, { label }]) => label !== before.nodes.get(id)?.label,
  );

/** An imported, linked or random graph, as opposed to an edit of the open one. */
const bringsNewGraph = (command: Command): boolean =>
  command.label === "command.replaceGraph" ||
  command.origin === "import" ||
  command.origin === "link";

/** The overrides once a new command has run. */
function nextOverrides(
  command: Command,
  before: Graph,
  after: Graph,
  overrides: DetectionOverrides,
): DetectionOverrides {
  if (command.origin === "text") return overrides;
  // The choices made for the old text no longer apply.
  if (bringsNewGraph(command)) return {};
  // Pressing the Weighted toggle is a choice that holds (D34).
  return before.weighted === after.weighted
    ? overrides
    : { ...overrides, weighted: after.weighted };
}

/** One entry from the old state of the older to the new state of the newer (6.3). */
function mergeTextEdits(
  older: HistoryEntry,
  newer: HistoryEntry,
): HistoryEntry | undefined {
  if (!isTextEdit(older.command) || !isTextEdit(newer.command)) {
    return undefined;
  }
  return {
    command: replaceGraph(older.command.before, newer.command.after, "text", {
      before: older.command.text.before,
      after: newer.command.text.after,
    }),
    viewBefore: older.viewBefore,
    viewAfter: newer.viewAfter,
  };
}
