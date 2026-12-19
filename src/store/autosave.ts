import { createStore, type StoreApi } from "zustand/vanilla";
import type { Drawing } from "../core/drawing.ts";
import type { EditorState } from "../core/graph.ts";
import type { EditorStore } from "./editor-store.ts";

export const AUTOSAVE_DELAY_MS = 500;

/** For the footer. "failed" lasts until a later save succeeds. */
export type SaveStatus = "saved" | "pending" | "failed";

export interface Autosave {
  readonly status: StoreApi<SaveStatus>;
  /** Saves unsaved changes now, even during layout. For when the page is being closed. */
  flush(): void;
  stop(): void;
}

/** Saves the graph, the layout and the drawing 500 ms after the last change, once layout has stopped (7.3). */
export function startAutosave(
  store: EditorStore,
  /** Returns false when the state could not be saved. */
  save: (state: EditorState, drawing: Drawing) => boolean,
): Autosave {
  const status = createStore<SaveStatus>()(() => "saved");
  let unsaved = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = (): void => {
    clearTimeout(timer);
    if (!unsaved) return;
    // After a failure the change stays unsaved, so closing the page tries once more.
    const { editor, drawing } = store.getState();
    unsaved = !save(editor, drawing);
    status.setState(unsaved ? "failed" : "saved", true);
  };

  const unsubscribe = store.subscribe((now, before) => {
    const changed =
      now.editor !== before.editor || now.drawing !== before.drawing;
    if (!changed && now.layoutRunning === before.layoutRunning) return;
    if (changed) {
      unsaved = true;
      if (status.getState() === "saved") status.setState("pending", true);
    }
    clearTimeout(timer);
    if (unsaved && !now.layoutRunning) {
      timer = setTimeout(flush, AUTOSAVE_DELAY_MS);
    }
  });

  return {
    status,
    flush,
    stop: () => {
      clearTimeout(timer);
      unsubscribe();
    },
  };
}
