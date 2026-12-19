import {
  type KeyValueStorage,
  loadGraph,
  saveGraph,
} from "../share/graph-storage.ts";
import { loadDrawing, saveDrawing } from "../share/drawing-storage.ts";
import { readShareLink } from "../share/share-link.ts";
import { type Autosave, startAutosave } from "../store/autosave.ts";
import { createEditorStore, type EditorStore } from "../store/editor-store.ts";
import { initialState } from "../store/initial-state.ts";
import {
  createViewStore,
  type ViewStore,
  viewportOf,
} from "./canvas/view-store.ts";
import { createImportFlow, type ImportFlow } from "./import/import-flow.ts";
import { createImporterRunner } from "./import/importer-runner.ts";
import { createTextSync, type TextSync } from "./input/text-sync.ts";
import { type ForceLayout, startForceLayout } from "./layout/force-layout.ts";
import { noticeLostLines } from "./lost-lines.ts";
import { browserAnalytics } from "./analytics.ts";
import { createAlgorithmRunner } from "./player/algorithm-runner.ts";
import { createPlayer, type Player } from "./player/player.ts";
import { clearHash, onHashCleared, openAddress } from "./share/links.ts";
import {
  type AppearanceStore,
  createAppearanceStore,
  createSidebarStore,
  type SidebarStore,
} from "./sidebar/sidebar-stores.ts";
import { createThemeStore, type ThemeStore } from "./theme.ts";

export interface EditorSession {
  readonly store: EditorStore;
  readonly autosave: Autosave;
  readonly view: ViewStore;
  readonly forceLayout: ForceLayout;
  readonly textSync: TextSync;
  readonly theme: ThemeStore;
  /** The sizes of the drawing, the same for the open graph and a draft (D62). */
  readonly appearance: AppearanceStore;
  readonly sidebar: SidebarStore;
  readonly player: Player;
  /** "Import from…" and the draft it opens (D53). */
  readonly importFlow: ImportFlow;
  /** Undo and redo of the whole app, including typing not read yet (D6, D18). */
  readonly undo: () => void;
  readonly redo: () => void;
}

/**
 * What the canvas draws and edits. Kept to these parts so that it can also show a graph
 * that is not the open one, such as an import waiting to be confirmed (D53).
 */
export type CanvasSession = Pick<
  EditorSession,
  "store" | "view" | "forceLayout" | "player"
>;

/** The draft of an import while one is open, otherwise the open graph (D53). */
export function canvasOf(session: EditorSession): CanvasSession {
  const { stage } = session.importFlow.state.getState();
  return stage.kind === "draft" ? stage.draft.session : session;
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
  const saved = loadGraph(browserStorage);
  const link = readShareLink(location.hash);
  // Without a graph of the user's own there is nothing to ask about.
  const opened =
    link.kind === "loaded" && saved.kind !== "loaded" ? link.state : undefined;
  if (opened !== undefined) {
    // Now, because a graph that comes with its positions may not change for a long time.
    saveGraph(browserStorage, opened);
    clearHash();
  }
  const { state, notice } =
    opened === undefined
      ? initialState(saved)
      : { state: opened, notice: undefined };
  // A drawing belongs to the graph it was saved with.
  const drawing =
    opened === undefined && saved.kind === "loaded"
      ? loadDrawing(browserStorage)
      : [];
  const store = createEditorStore({ initial: state, drawing });
  // Before force layout, so that its first positions are saved too.
  let savedDrawing = drawing;
  const autosave = startAutosave(store, (editor, now) => {
    if (!saveGraph(browserStorage, editor)) return false;
    // Nodes move far more often than something is drawn.
    if (now === savedDrawing) return true;
    if (!saveDrawing(browserStorage, now)) return false;
    savedDrawing = now;
    return true;
  });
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

  const links = { store, view, textSync };
  openAddress(links);
  // Counted only once no graph is left in the address (D28).
  const analytics = browserAnalytics();
  analytics.pageview();
  onHashCleared(analytics.pageview);
  // A link pasted into the address bar of an open page does not load the page again.
  addEventListener("hashchange", () => {
    openAddress(links);
    analytics.pageview();
  });

  const saveNow = () => {
    textSync.flush();
    autosave.flush();
  };
  // Phones may end a hidden page without pagehide.
  addEventListener("pagehide", saveNow);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveNow();
  });

  const player = createPlayer(store, createAlgorithmRunner());
  // Each run that ends with steps to show, by algorithm id only (spec section 1).
  player.state.subscribe(({ shown, algorithm }, before) => {
    if (shown !== before.shown && shown.kind === "run") {
      analytics.event(`run:${algorithm.id}`);
    }
  });

  return {
    store,
    autosave,
    view,
    forceLayout,
    textSync,
    theme,
    appearance: createAppearanceStore(browserStorage),
    sidebar: createSidebarStore(browserStorage),
    player,
    importFlow: createImportFlow(
      { store, view, textSync },
      createImporterRunner(),
    ),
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
