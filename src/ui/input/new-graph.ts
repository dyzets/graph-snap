import { replaceGraph } from "../../core/commands/index.ts";
import type { Graph } from "../../core/graph.ts";
import type { EditorSession } from "../editor-session.ts";

type OpenSession = Pick<
  EditorSession,
  "store" | "view" | "textSync" | "player"
>;

/** The run was on another graph; its error lines were dropped on purpose. */
function startAfresh({ view, player }: OpenSession): void {
  player.clear();
  view.setState({ manual: undefined, notice: undefined });
}

/** As if the whole text had been deleted, so the next text is read without old choices. */
export function clearGraph(session: OpenSession): void {
  const { store, textSync } = session;
  textSync.flush();
  // A step of its own in the history, not a part of the typing before or after it.
  store.getState().closeTyping();
  store.getState().setText("", { replaced: true });
  store.getState().closeTyping();
  startAfresh(session);
}

/** Replaces the open graph, which is one undo away. */
export function openNewGraph(session: OpenSession, graph: Graph): void {
  const { store, textSync } = session;
  textSync.flush();
  const now = store.getState();
  now.dispatch(
    replaceGraph(now.editor, { graph, layout: new Map() }, "toolbar"),
  );
  startAfresh(session);
}
