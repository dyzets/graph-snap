import { isTextEdit } from "../core/commands/index.ts";
import type { EditorStore, EditorStoreState } from "../store/editor-store.ts";
import type { ViewStore } from "./canvas/view-store.ts";

/** Tells the user when an edit outside the text box dropped its error lines (D14). */
export function noticeLostLines(store: EditorStore, view: ViewStore): void {
  store.subscribe((now, before) => {
    if (now.textView === before.textView || !isNewEdit(now, before)) return;
    const lost = before.textView.diagnostics.some(
      ({ severity }) => severity === "error",
    );
    if (lost) view.setState({ notice: { msg: "input.linesLost" } });
  });
}

/** A new command from outside the text box, as opposed to typing, undo or redo. */
function isNewEdit(now: EditorStoreState, before: EditorStoreState): boolean {
  const top = now.past.at(-1);
  return (
    top !== undefined &&
    top !== before.past.at(-1) &&
    top !== before.future.at(-1) &&
    now.future.length === 0 &&
    !isTextEdit(top.command)
  );
}
