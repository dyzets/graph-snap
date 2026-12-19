import { useEffect } from "react";
import { deleteSelection } from "./canvas/edits.ts";
import { setPresenting } from "./canvas/view-store.ts";
import { canvasOf, type EditorSession } from "./editor-session.ts";

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["TEXTAREA", "SELECT"].includes(target.tagName) ||
    // The step slider's keys do the same as the player's; other sliders keep theirs.
    (target instanceof HTMLInputElement &&
      !target.classList.contains("player-slider")));

/** The player's keys (spec 4.4). Returns whether the key was one of them. */
function pressPlayerKey(
  { player }: EditorSession,
  key: string,
  target: EventTarget | null,
): boolean {
  const { step, steps, goTo, togglePlay } = player.playback.getState();
  // Without a run these keys scroll the page as usual.
  if (steps === 0) return false;
  switch (key) {
    case "arrowleft":
      goTo(step - 1);
      return true;
    case "arrowright":
      goTo(step + 1);
      return true;
    case "home":
      goTo(0);
      return true;
    case "end":
      goTo(steps - 1);
      return true;
    case " ":
      // On a button, Space presses that button.
      if (target instanceof HTMLButtonElement) return false;
      togglePlay();
      return true;
    default:
      return false;
  }
}

/** Keys that work anywhere on the page (spec 3.2). */
export function useShortcuts(session: EditorSession): void {
  useEffect(() => {
    const { view } = session;
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      // While a dialog is open, the page behind it must not change.
      const { shortcutsOpen, exportOpen, randomOpen, linkedGraph } =
        view.getState();
      const { stage } = session.importFlow.state.getState();
      if (
        event.altKey ||
        shortcutsOpen ||
        exportOpen ||
        randomOpen ||
        linkedGraph !== undefined ||
        stage.kind === "input" ||
        stage.kind === "loading"
      ) {
        return;
      }
      // An import's draft is edited like the open graph, with its own undo (D53).
      const canvas = canvasOf(session);
      const drafting = canvas !== session;
      if (event.ctrlKey || event.metaKey) {
        if (key !== "z") return;
        // Also in text fields: the app's history is the only one (D6).
        event.preventDefault();
        if (drafting) {
          const draft = canvas.store.getState();
          if (event.shiftKey) draft.redo();
          else draft.undo();
        } else if (event.shiftKey) session.redo();
        else session.undo();
        return;
      }
      if (isTyping(event.target)) return;
      if (!drafting && pressPlayerKey(session, key, event.target)) {
        event.preventDefault();
        return;
      }
      if (key === "?") view.setState({ shortcutsOpen: true });
      else if (key === "f") canvas.view.setState({ manual: undefined });
      else if (key === "escape") {
        if (canvas.view.getState().tool !== undefined) {
          canvas.view.setState({ tool: undefined });
        } else if (canvas.view.getState().selection !== undefined) {
          canvas.view.setState({ selection: undefined });
        } else {
          setPresenting(view, false);
        }
      }
      // The key marked "delete" on a Mac is Backspace.
      else if (key === "delete" || key === "backspace") {
        // Some browsers (WebKit among them) go back a page on Backspace, which would
        // leave the app and lose the undo history, selection or not.
        event.preventDefault();
        deleteSelection(canvas);
      }
    };
    addEventListener("keydown", onKeyDown);
    return () => {
      removeEventListener("keydown", onKeyDown);
    };
  }, [session]);
}
