import type { EditorState, NodeId, NodePos } from "../graph.ts";
import { type Command, type CommandOrigin, commandPair } from "./command.ts";

type Positions = ReadonlyMap<NodeId, NodePos | undefined>;

function withPositions(s: EditorState, positions: Positions): EditorState {
  const layout = new Map(s.layout);
  for (const [id, pos] of positions) {
    if (pos === undefined) layout.delete(id);
    else layout.set(id, pos);
  }
  return { ...s, layout };
}

/**
 * Moves nodes to new positions. A node keeps its pinned state unless the position sets it,
 * as dragging does (spec 3.2). A whole drag is one MoveNodes: `state` is the state when it
 * started, so undo goes back there. Force layout never creates one (D17).
 */
export function moveNodes(
  state: EditorState,
  origin: CommandOrigin,
  to: ReadonlyMap<
    NodeId,
    { readonly x: number; readonly y: number; readonly pinned?: boolean }
  >,
): Command {
  const before = new Map<NodeId, NodePos | undefined>();
  const after = new Map<NodeId, NodePos>();
  for (const [id, { x, y, pinned }] of to) {
    if (!state.graph.nodes.has(id))
      throw new Error(`Node ${String(id)} does not exist`);
    const old = state.layout.get(id);
    before.set(id, old);
    after.set(id, { x, y, pinned: pinned ?? old?.pinned ?? false });
  }
  return commandPair(
    { label: "command.moveNodes", origin, affects: "layout" },
    (s) => withPositions(s, after),
    (s) => withPositions(s, before),
  );
}

/** Pin all / Unpin all. Nodes not placed on the canvas yet have nothing to pin. */
export function setPinned(
  state: EditorState,
  origin: CommandOrigin,
  nodes: Iterable<NodeId>,
  pinned: boolean,
): Command {
  const before = new Map<NodeId, NodePos>();
  const after = new Map<NodeId, NodePos>();
  for (const id of nodes) {
    const pos = state.layout.get(id);
    if (pos === undefined) continue;
    before.set(id, pos);
    after.set(id, { ...pos, pinned });
  }
  return commandPair(
    {
      label: pinned ? "command.pinNodes" : "command.unpinNodes",
      origin,
      affects: "layout",
    },
    (s) => withPositions(s, after),
    (s) => withPositions(s, before),
  );
}
