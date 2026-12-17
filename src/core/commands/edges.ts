import type { EdgeId, EditorState, GraphEdge, NodeId } from "../graph.ts";
import { type Command, type CommandOrigin, commandPair } from "./command.ts";

function requireNode(state: EditorState, node: NodeId): void {
  if (!state.graph.nodes.has(node))
    throw new Error(`Node ${String(node)} does not exist`);
}

function requireEdge(state: EditorState, id: EdgeId): GraphEdge {
  const edge = state.graph.edges.get(id);
  if (edge === undefined) throw new Error(`Edge ${String(id)} does not exist`);
  return edge;
}

function requireFinite(w: number): void {
  if (!Number.isFinite(w)) throw new Error(`Weight ${String(w)} is not finite`);
}

/** Replaces an existing edge; Map.set on an existing key keeps the edge order. */
function putEdge(s: EditorState, edge: GraphEdge): EditorState {
  return {
    ...s,
    graph: { ...s.graph, edges: new Map(s.graph.edges).set(edge.id, edge) },
  };
}

/** Adds an edge at the end of the edge order with id nextEdgeId. */
export function addEdge(
  state: EditorState,
  origin: CommandOrigin,
  u: NodeId,
  v: NodeId,
  w?: number,
): Command {
  requireNode(state, u);
  requireNode(state, v);
  // D20: a new edge in a weighted graph gets w = 1.
  const weight = w ?? (state.graph.weighted ? 1 : undefined);
  if (weight !== undefined) requireFinite(weight);
  const id = state.graph.nextEdgeId;
  const edge: GraphEdge =
    weight === undefined ? { id, u, v } : { id, u, v, w: weight };

  return commandPair(
    { label: "command.addEdge", origin, affects: "structure" },
    (s) => ({
      ...s,
      graph: {
        ...s.graph,
        edges: new Map(s.graph.edges).set(id, edge),
        nextEdgeId: id + 1,
      },
    }),
    (s) => {
      const edges = new Map(s.graph.edges);
      edges.delete(id);
      // Undo gives the id back too, so undoing everything restores the exact state.
      return { ...s, graph: { ...s.graph, edges, nextEdgeId: id } };
    },
  );
}

/** Removes one edge; undo puts it back at the same place in the edge order. */
export function removeEdge(
  state: EditorState,
  origin: CommandOrigin,
  id: EdgeId,
): Command {
  const edge = requireEdge(state, id);
  const index = [...state.graph.edges.keys()].indexOf(id);

  return commandPair(
    { label: "command.removeEdge", origin, affects: "structure" },
    (s) => {
      const edges = new Map(s.graph.edges);
      edges.delete(id);
      return { ...s, graph: { ...s.graph, edges } };
    },
    (s) => {
      const list = [...s.graph.edges.values()];
      list.splice(index, 0, edge);
      return {
        ...s,
        graph: { ...s.graph, edges: new Map(list.map((e) => [e.id, e])) },
      };
    },
  );
}

export function setWeight(
  state: EditorState,
  origin: CommandOrigin,
  id: EdgeId,
  w: number,
): Command {
  const before = requireEdge(state, id);
  requireFinite(w);
  const after: GraphEdge = { ...before, w };
  return commandPair(
    { label: "command.setWeight", origin, affects: "structure" },
    (s) => putEdge(s, after),
    (s) => putEdge(s, before),
  );
}
