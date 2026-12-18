import {
  addEdge,
  addNode,
  type Command,
  type EdgeStyle,
  type GraphFlags,
  type NodeStyle,
  removeEdge,
  removeNode,
  setFlags,
  setPinned,
  setStyle,
  setWeight,
} from "../../core/commands/index.ts";
import type { EdgeId, NodeId } from "../../core/graph.ts";
import type { Point } from "../../core/place-nodes.ts";
import type { CanvasSession } from "../editor-session.ts";

type Stores = Pick<CanvasSession, "store" | "view">;

/** Sends a command; a refusal, as over the size limit, is shown to the user (D34). */
function edit({ store, view }: Stores, command: Command): boolean {
  // Cleared first: the command itself may give a new notice, about lost lines (D14).
  view.setState({ notice: undefined });
  const result = store.getState().dispatch(command);
  if (!result.ok) view.setState({ notice: result.error });
  return result.ok;
}

export function addNodeAt(stores: Stores, point: Point): void {
  edit(stores, addNode(stores.store.getState().editor, "canvas", point));
}

/** In a weighted graph the new edge opens its weight editor at once (D20). */
export function connect(stores: Stores, u: NodeId, v: NodeId): void {
  const { editor } = stores.store.getState();
  const id = editor.graph.nextEdgeId;
  if (!edit(stores, addEdge(editor, "canvas", u, v))) return;
  stores.view.setState({
    selection: { kind: "edge", id },
    editedEdge: editor.graph.weighted ? id : undefined,
  });
}

export function changeWeight(stores: Stores, id: EdgeId, w: number): void {
  const { editor } = stores.store.getState();
  const edge = editor.graph.edges.get(id);
  if (edge === undefined || edge.w === w) return;
  edit(stores, setWeight(editor, "canvas", id, w));
}

/** A click on a node: pins it where it is, or lets the layout move it again (D40). */
export function togglePin({ store }: Stores, id: NodeId): void {
  const s = store.getState();
  const { editor } = s;
  const pos = editor.layout.get(id);
  if (pos === undefined) return;
  s.dispatch(setPinned(editor, "canvas", [id], !pos.pinned));
}

/** The drawing stays and the text is written again (D34). */
export function changeFlags(stores: Stores, flags: Partial<GraphFlags>): void {
  edit(stores, setFlags(stores.store.getState().editor, "toolbar", flags));
}

export function deleteSelection(stores: Stores): void {
  const { editor } = stores.store.getState();
  const { selection } = stores.view.getState();
  if (selection === undefined) return;
  const remove = selection.kind === "node" ? removeNode : removeEdge;
  edit(stores, remove(editor, "canvas", selection.id));
}

export function styleNode(stores: Stores, id: NodeId, style: NodeStyle): void {
  const { editor } = stores.store.getState();
  edit(stores, setStyle(editor, "canvas", { nodes: new Map([[id, style]]) }));
}

export function styleEdge(stores: Stores, id: EdgeId, style: EdgeStyle): void {
  const { editor } = stores.store.getState();
  edit(stores, setStyle(editor, "canvas", { edges: new Map([[id, style]]) }));
}
