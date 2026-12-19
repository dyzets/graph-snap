import type { EditorState, NodeId } from "../graph.ts";
import { type Command, type CommandOrigin, commandPair } from "./command.ts";
import {
  deleteNode,
  insertNode,
  recordNode,
  type RemovedNode,
} from "./node-ops.ts";

/** Adds node n (D16), optionally placed at a position on the canvas and with a name. */
export function addNode(
  state: EditorState,
  origin: CommandOrigin,
  position?: { readonly x: number; readonly y: number },
  label?: string,
): Command {
  const x = state.graph.nodes.size;
  const added: RemovedNode = {
    node: { id: x, ...(label === undefined ? {} : { label }) },
    pos:
      position === undefined
        ? undefined
        : { x: position.x, y: position.y, pinned: false },
    edges: [],
  };
  return commandPair(
    { label: "command.addNode", origin, affects: "structure" },
    (s) => insertNode(s, x, added),
    (s) => deleteNode(s, x),
  );
}

/**
 * Removes node x with its edges; later nodes shift down by one. Records the node, its
 * position and its edges with their places in the edge order, so undo is exact (D16).
 */
export function removeNode(
  state: EditorState,
  origin: CommandOrigin,
  x: NodeId,
): Command {
  const removed = recordNode(state, x);
  return commandPair(
    { label: "command.removeNode", origin, affects: "structure" },
    (s) => deleteNode(s, x),
    (s) => insertNode(s, x, removed),
  );
}
