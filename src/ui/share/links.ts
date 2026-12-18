import { replaceGraph } from "../../core/commands/index.ts";
import {
  createShareLink,
  isSameAsLink,
  readShareLink,
} from "../../share/share-link.ts";
import type { EditorSession } from "../editor-session.ts";

const hashCleared = new Set<() => void>();

/** Calls back each time the app takes the link out of the address. */
export function onHashCleared(listener: () => void): () => void {
  hashCleared.add(listener);
  return () => {
    hashCleared.delete(listener);
  };
}

/** A reload must not ask again (spec 7.2). */
export function clearHash(): void {
  history.replaceState(null, "", location.pathname + location.search);
  for (const listener of hashCleared) listener();
}

type OpenSession = Pick<EditorSession, "store" | "view" | "textSync">;

/** Opens the graph in the address, or asks first when that would replace another graph. */
export function openAddress({ store, view, textSync }: OpenSession): void {
  const link = readShareLink(location.hash);
  if (link.kind === "none") return;
  // Not for typing that is only waiting to be read.
  textSync.flush();
  if (link.kind === "invalid") {
    clearHash();
    view.setState({ notice: link.reason, linkedGraph: undefined });
  } else if (isSameAsLink(store.getState().editor, link.state)) {
    clearHash();
    view.setState({ linkedGraph: undefined });
  } else {
    view.setState({ linkedGraph: link.state });
  }
}

/** The answer to "Replace current graph?". The old graph is one undo away. */
export function answerLink(
  { store, view, textSync }: OpenSession,
  replace: boolean,
): void {
  const { linkedGraph } = view.getState();
  if (linkedGraph === undefined) return;
  if (replace) {
    textSync.flush();
    const now = store.getState();
    now.dispatch(replaceGraph(now.editor, linkedGraph, "link"));
    view.setState({ manual: undefined });
  }
  view.setState({ linkedGraph: undefined });
  clearHash();
}

/** Copies a link to the graph. Returns whether the browser allowed it. */
export async function copyLink({
  store,
  view,
  textSync,
}: OpenSession): Promise<boolean> {
  textSync.flush();
  const { url, withoutPositions, tooLong } = createShareLink(
    store.getState().editor,
    location.origin + location.pathname,
  );
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    // Where the user can still copy it by hand.
    history.replaceState(null, "", url);
    view.setState({ notice: { msg: "share.notCopied" } });
    return false;
  }
  if (tooLong) view.setState({ notice: { msg: "share.tooLong" } });
  else if (withoutPositions) {
    view.setState({ notice: { msg: "share.withoutPositions" } });
  }
  return true;
}
