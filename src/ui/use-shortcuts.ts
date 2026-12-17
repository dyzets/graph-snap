import { useEffect } from "react";
import { deleteSelection } from "./canvas/edits.ts";
import type { EditorSession } from "./editor-session.ts";

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/** Keys that work anywhere on the page (spec 3.2). */
export function useShortcuts(session: EditorSession): void {
  useEffect(() => {
    const { store, view } = session;
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (event.altKey) return;
      if (event.ctrlKey || event.metaKey) {
        if (key !== "z") return;
        // Also in text fields: the app's history is the only one (D6).
        event.preventDefault();
        const s = store.getState();
        if (event.shiftKey) s.redo();
        else s.undo();
        return;
      }
      if (isTyping(event.target)) return;
      if (key === "f") view.setState({ manual: undefined });
      else if (key === "escape") view.setState({ selection: undefined });
      // The key marked "delete" on a Mac is Backspace.
      else if (key === "delete" || key === "backspace") {
        deleteSelection(session);
      }
    };
    addEventListener("keydown", onKeyDown);
    return () => {
      removeEventListener("keydown", onKeyDown);
    };
  }, [session]);
}
