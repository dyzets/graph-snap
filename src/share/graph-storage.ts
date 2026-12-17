import type { EditorState } from "../core/graph.ts";
import { decodeGraphJSON, encodeGraphJSON } from "../core/graph-json.ts";

/** The part of localStorage used here, passed in so this code runs in Node. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

// The prefix matters: every project page of a GitHub Pages account shares one localStorage.
export const GRAPH_KEY = "graph-snap:graph";

export type LoadResult =
  | { readonly kind: "loaded"; readonly state: EditorState }
  /** Nothing saved, or storage is blocked. */
  | { readonly kind: "none" }
  | { readonly kind: "corrupt" };

/** Returns false when the browser refuses: storage full, or blocked. */
export function saveGraph(
  storage: KeyValueStorage,
  state: EditorState,
): boolean {
  const json = JSON.stringify(encodeGraphJSON(state));
  try {
    storage.setItem(GRAPH_KEY, json);
    return true;
  } catch {
    return false;
  }
}

export function loadGraph(storage: KeyValueStorage): LoadResult {
  let json: string | null;
  try {
    json = storage.getItem(GRAPH_KEY);
  } catch {
    return { kind: "none" };
  }
  if (json === null) return { kind: "none" };

  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return { kind: "corrupt" };
  }
  const result = decodeGraphJSON(value);
  return result.ok
    ? { kind: "loaded", state: result.state }
    : { kind: "corrupt" };
}
