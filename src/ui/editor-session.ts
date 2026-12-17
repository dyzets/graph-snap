import type { I18nMessage } from "../core/i18n-key.ts";
import {
  type KeyValueStorage,
  loadGraph,
  saveGraph,
} from "../share/graph-storage.ts";
import { type Autosave, startAutosave } from "../store/autosave.ts";
import { createEditorStore, type EditorStore } from "../store/editor-store.ts";
import { initialState } from "../store/initial-state.ts";
import { type ForceLayout, startForceLayout } from "./layout/force-layout.ts";

export interface EditorSession {
  readonly store: EditorStore;
  readonly autosave: Autosave;
  readonly forceLayout: ForceLayout;
  readonly notice: I18nMessage | undefined;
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
  const forceLayout = startForceLayout(store);

  // Phones may end a hidden page without pagehide.
  addEventListener("pagehide", () => {
    autosave.flush();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") autosave.flush();
  });

  return { store, autosave, forceLayout, notice };
}
