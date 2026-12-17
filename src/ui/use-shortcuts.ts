import { useEffect } from "react";
import type { EditorSession } from "./editor-session.ts";

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/** Keys that work anywhere on the page (spec 3.2). */
export function useShortcuts({ store, view }: EditorSession): void {
  useEffect(() => {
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
      } else if (key === "f" && !isTyping(event.target)) {
        view.setState({ manual: undefined });
      }
    };
    addEventListener("keydown", onKeyDown);
    return () => {
      removeEventListener("keydown", onKeyDown);
    };
  }, [store, view]);
}
