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
import { freeNumber, namesInUse, usableName } from "../../core/node-name.ts";
import type { Point } from "../../core/place-nodes.ts";
import type { CanvasSession } from "../editor-session.ts";
import type { Selection } from "./view-store.ts";

type Stores = Pick<CanvasSession, "store" | "view">;

/** Sends a command; a refusal, as over the size limit, is shown to the user (D34). */
function edit({ store, view }: Stores, command: Command): boolean {
  // Cleared first: the command itself may give a new notice, about lost lines (D14).
  view.setState({ notice: undefined });
  const result = store.getState().dispatch(command);
  if (!result.ok) view.setState({ notice: result.error });
  return result.ok;
}

/** Where the text names its nodes, every node needs a name of its own (D64). */
const hasNames = ({ store }: Stores): boolean =>
  store.getState().textView.detection.names === true;

export function addNodeAt(stores: Stores, point: Point): void {
  const { editor } = stores.store.getState();
  const { graph } = editor;
  const name = hasNames(stores)
    ? freeNumber(namesInUse(graph), graph.nodes.size + graph.indexBase)
    : undefined;
  edit(stores, addNode(editor, "canvas", point, name));
}

/** Null goes back to the number. Names are made into one word that no other node has. */
export function labelNode(
  stores: Stores,
  id: NodeId,
  label: string | null,
): void {
  if (!hasNames(stores)) {
    styleNode(stores, id, { label });
    return;
  }
  const { graph } = stores.store.getState().editor;
  const used = namesInUse(graph, id);
  const name =
    usableName(label ?? "", used) || freeNumber(used, id + graph.indexBase);
  if (name !== graph.nodes.get(id)?.label) {
    styleNode(stores, id, { label: name });
  }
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

/** Fills a node, or colors an edge, with the color of the palette (D66). */
export function paint(stores: Stores, { kind, id }: Selection): void {
  const { ink } = stores.view.getState();
  const { nodes, edges } = stores.store.getState().editor.graph;
  const item = kind === "node" ? nodes.get(id) : edges.get(id);
  if (item === undefined || (item.color ?? null) === ink) return;
  if (kind === "node") styleNode(stores, id, { color: ink });
  else styleEdge(stores, id, { color: ink });
}

export function styleEdge(stores: Stores, id: EdgeId, style: EdgeStyle): void {
  const { editor } = stores.store.getState();
  edit(stores, setStyle(editor, "canvas", { edges: new Map([[id, style]]) }));
}
