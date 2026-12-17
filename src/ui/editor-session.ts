import {
  type KeyValueStorage,
  loadGraph,
  saveGraph,
} from "../share/graph-storage.ts";
import { type Autosave, startAutosave } from "../store/autosave.ts";
import { createEditorStore, type EditorStore } from "../store/editor-store.ts";
import { initialState } from "../store/initial-state.ts";
import {
  createViewStore,
  type ViewStore,
  viewportOf,
} from "./canvas/view-store.ts";
import { createTextSync, type TextSync } from "./input/text-sync.ts";
import { type ForceLayout, startForceLayout } from "./layout/force-layout.ts";
import { noticeLostLines } from "./lost-lines.ts";
import { createAlgorithmRunner } from "./player/algorithm-runner.ts";
import { createPlayer, type Player } from "./player/player.ts";
import { createThemeStore, type ThemeStore } from "./theme.ts";

export interface EditorSession {
  readonly store: EditorStore;
  readonly autosave: Autosave;
  readonly view: ViewStore;
  readonly forceLayout: ForceLayout;
  readonly textSync: TextSync;
  readonly theme: ThemeStore;
  readonly player: Player;
  /** Undo and redo of the whole app, including typing not read yet (D6, D18). */
  readonly undo: () => void;
  readonly redo: () => void;
}

// With storage blocked, even reading window.localStorage throws; here that happens inside
// the calls, where graph-storage handles it.
const browserStorage: KeyValueStorage = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => {
    localStorage.setItem(key, value);
  },
};

/** Opens the saved graph and keeps it laid out and saved. Lives as long as the page. */
export function startEditorSession(): EditorSession {
  const { state, notice } = initialState(loadGraph(browserStorage));
  const store = createEditorStore({ initial: state });
  // Before force layout, so that its first positions are saved too.
  const autosave = startAutosave(store, (editor) =>
    saveGraph(browserStorage, editor),
  );
  const view = createViewStore(store, notice);
  const forceLayout = startForceLayout(store, {
    // Only the center is used, and that does not depend on the canvas size.
    viewCenter: () =>
      viewportOf(view.getState(), store.getState().editor.layout, {
        width: 0,
        height: 0,
      }).center,
  });

  const textSync = createTextSync(store);
  const theme = createThemeStore(
    browserStorage,
    matchMedia("(prefers-color-scheme: dark)"),
    (chosen) => {
      const root = document.documentElement;
      if (chosen === undefined) delete root.dataset["theme"];
      else root.dataset["theme"] = chosen;
    },
  );
  noticeLostLines(store, view);

  const saveNow = () => {
    textSync.flush();
    autosave.flush();
  };
  // Phones may end a hidden page without pagehide.
  addEventListener("pagehide", saveNow);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveNow();
  });

  return {
    store,
    autosave,
    view,
    forceLayout,
    textSync,
    theme,
    player: createPlayer(store, createAlgorithmRunner()),
    undo: () => {
      textSync.flush();
      store.getState().undo();
    },
    redo: () => {
      textSync.flush();
      store.getState().redo();
    },
  };
}
