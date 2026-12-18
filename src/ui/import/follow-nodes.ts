import type { EditorState, NodeId, NodePos } from "../../core/graph.ts";

/**
 * For each node of the draft, its id in the imported graph, or undefined for a node added
 * since. Deleting a node renumbers the ones after it (D16), so confidence and warnings
 * that name a node would land on the wrong one without this (D53).
 */
export type NodeOrigins = readonly (NodeId | undefined)[];

export const originsOf = (state: EditorState): NodeOrigins =>
  [...state.graph.nodes.keys()].map((id) => id);

/**
 * The first id whose position object differs. Deleting and inserting a node move the
 * position objects of the others to their new ids unchanged, and undo puts back the very
 * object that was removed, so identity tells which node went or came.
 */
function firstMoved(shorter: EditorState, longer: EditorState): NodeId {
  const n = shorter.graph.nodes.size;
  for (let id = 0; id < n; id++) {
    if (shorter.layout.get(id) !== longer.layout.get(id)) return id;
  }
  return n;
}

export interface NodeFollower {
  /** The origins after the draft went from `before` to `after`. */
  follow(before: EditorState, after: EditorState): NodeOrigins;
}

export function createNodeFollower(initial: NodeOrigins): NodeFollower {
  let origins = initial;
  // Keyed by the position a deleted node had, which undo brings back with it.
  const removed = new WeakMap<NodePos, NodeId>();

  return {
    follow(before, after) {
      const m = before.graph.nodes.size;
      const n = after.graph.nodes.size;
      if (n === m) return origins;
      if (n === m - 1) {
        const x = firstMoved(after, before);
        const pos = before.layout.get(x);
        const origin = origins[x];
        if (pos !== undefined && origin !== undefined) removed.set(pos, origin);
        origins = origins.filter((_, id) => id !== x);
      } else if (n === m + 1) {
        const x = firstMoved(before, after);
        const pos = after.layout.get(x);
        const origin = pos === undefined ? undefined : removed.get(pos);
        origins = [...origins.slice(0, x), origin, ...origins.slice(x)];
      } else {
        // Not one node more or less: nothing to follow.
        origins = Array<undefined>(n).fill(undefined);
      }
      return origins;
    },
  };
}
