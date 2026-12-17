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
    const { view } = session;
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      // While the shortcut sheet is open, the page behind it must not change.
      if (event.altKey || view.getState().shortcutsOpen) return;
      if (event.ctrlKey || event.metaKey) {
        if (key !== "z") return;
        // Also in text fields: the app's history is the only one (D6).
        event.preventDefault();
        if (event.shiftKey) session.redo();
        else session.undo();
        return;
      }
      if (isTyping(event.target)) return;
      if (key === "?") view.setState({ shortcutsOpen: true });
      else if (key === "f") view.setState({ manual: undefined });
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
