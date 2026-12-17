import type {
  EditorState,
  GraphEdge,
  GraphNode,
  NodeId,
  NodePos,
} from "../graph.ts";

/** An edge removed together with its node, and where it stood in the edge order. */
export interface RemovedEdge {
  readonly index: number;
  readonly edge: GraphEdge;
}

/** Everything needed to put a node back exactly where it was (D16). */
export interface RemovedNode {
  readonly node: GraphNode;
  readonly pos: NodePos | undefined;
  readonly edges: readonly RemovedEdge[];
}

export function recordNode(state: EditorState, x: NodeId): RemovedNode {
  const node = state.graph.nodes.get(x);
  if (node === undefined) throw new Error(`Node ${String(x)} does not exist`);
  const edges: RemovedEdge[] = [];
  let index = 0;
  for (const edge of state.graph.edges.values()) {
    if (edge.u === x || edge.v === x) edges.push({ index, edge });
    index++;
  }
  return { node, pos: state.layout.get(x), edges };
}

/** Removes node x and its edges; nodes after x shift down by one (D16). */
export function deleteNode(state: EditorState, x: NodeId): EditorState {
  const { graph } = state;
  if (!graph.nodes.has(x)) throw new Error(`Node ${String(x)} does not exist`);
  const shift = (id: NodeId): NodeId => (id > x ? id - 1 : id);

  const nodes = new Map<NodeId, GraphNode>();
  for (const [id, node] of graph.nodes) {
    if (id === x) continue;
    const newId = shift(id);
    nodes.set(newId, newId === id ? node : { ...node, id: newId });
  }

  const edges = new Map<number, GraphEdge>();
  for (const [id, edge] of graph.edges) {
    if (edge.u === x || edge.v === x) continue;
    const moved = edge.u > x || edge.v > x;
    edges.set(
      id,
      moved ? { ...edge, u: shift(edge.u), v: shift(edge.v) } : edge,
    );
  }

  const layout = new Map<NodeId, NodePos>();
  for (const [id, pos] of state.layout) {
    if (id !== x) layout.set(shift(id), pos);
  }

  return { graph: { ...graph, nodes, edges }, layout };
}

/** Inserts a node at index x; nodes from x on shift up by one. Undoes deleteNode. */
export function insertNode(
  state: EditorState,
  x: NodeId,
  removed: RemovedNode,
): EditorState {
  const { graph } = state;
  const n = graph.nodes.size;
  if (!Number.isInteger(x) || x < 0 || x > n) {
    throw new Error(
      `Cannot insert node ${String(x)} into a graph with ${String(n)} nodes`,
    );
  }
  if (removed.node.id !== x)
    throw new Error("The recorded node has a different id");
  const shift = (id: NodeId): NodeId => (id >= x ? id + 1 : id);

  // Keys stay in ascending order, like every graph the commands produce.
  const nodes = new Map<NodeId, GraphNode>();
  for (let id = 0; id <= n; id++) {
    if (id === x) {
      nodes.set(id, removed.node);
      continue;
    }
    const old = graph.nodes.get(id < x ? id : id - 1);
    if (old === undefined) throw new Error("Node keys are not 0..n−1");
    nodes.set(id, old.id === id ? old : { ...old, id });
  }

  const list: GraphEdge[] = [...graph.edges.values()].map((edge) =>
    edge.u >= x || edge.v >= x
      ? { ...edge, u: shift(edge.u), v: shift(edge.v) }
      : edge,
  );
  // Ascending order, so each index refers to the list as it was before the removal.
  for (const { index, edge } of removed.edges) list.splice(index, 0, edge);
  const edges = new Map(list.map((edge) => [edge.id, edge]));

  const layout = new Map<NodeId, NodePos>();
  for (const [id, pos] of state.layout) layout.set(shift(id), pos);
  if (removed.pos !== undefined) layout.set(x, removed.pos);

  return { graph: { ...graph, nodes, edges }, layout };
}
