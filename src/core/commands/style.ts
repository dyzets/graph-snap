import type {
  EdgeId,
  EditorState,
  GraphEdge,
  GraphNode,
  NodeId,
} from "../graph.ts";
import { type Command, type CommandOrigin, commandPair } from "./command.ts";

/** A missing field leaves the value as it is; null resets it to the default. */
export interface NodeStyle {
  readonly label?: string | null;
  readonly color?: string | null;
}

export interface EdgeStyle {
  readonly color?: string | null;
}

export interface StyleChanges {
  readonly nodes?: ReadonlyMap<NodeId, NodeStyle>;
  readonly edges?: ReadonlyMap<EdgeId, EdgeStyle>;
}

const pick = (
  current: string | undefined,
  change: string | null | undefined,
): string | undefined =>
  change === undefined ? current : (change ?? undefined);

// Built field by field so a reset field is absent, not present as undefined.
function styledNode(node: GraphNode, style: NodeStyle): GraphNode {
  const label = pick(node.label, style.label);
  const color = pick(node.color, style.color);
  return {
    id: node.id,
    ...(label === undefined ? {} : { label }),
    ...(color === undefined ? {} : { color }),
  };
}

function styledEdge(edge: GraphEdge, style: EdgeStyle): GraphEdge {
  const color = pick(edge.color, style.color);
  return {
    id: edge.id,
    u: edge.u,
    v: edge.v,
    ...(edge.w === undefined ? {} : { w: edge.w }),
    ...(color === undefined ? {} : { color }),
  };
}

function withStyled(
  s: EditorState,
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
): EditorState {
  const nodeMap = new Map(s.graph.nodes);
  for (const node of nodes) nodeMap.set(node.id, node);
  const edgeMap = new Map(s.graph.edges);
  for (const edge of edges) edgeMap.set(edge.id, edge);
  return { ...s, graph: { ...s.graph, nodes: nodeMap, edges: edgeMap } };
}

/** Node colors and custom labels, edge colors. */
export function setStyle(
  state: EditorState,
  origin: CommandOrigin,
  changes: StyleChanges,
): Command {
  const nodesBefore: GraphNode[] = [];
  const nodesAfter: GraphNode[] = [];
  for (const [id, style] of changes.nodes ?? []) {
    const node = state.graph.nodes.get(id);
    if (node === undefined)
      throw new Error(`Node ${String(id)} does not exist`);
    nodesBefore.push(node);
    nodesAfter.push(styledNode(node, style));
  }

  const edgesBefore: GraphEdge[] = [];
  const edgesAfter: GraphEdge[] = [];
  for (const [id, style] of changes.edges ?? []) {
    const edge = state.graph.edges.get(id);
    if (edge === undefined)
      throw new Error(`Edge ${String(id)} does not exist`);
    edgesBefore.push(edge);
    edgesAfter.push(styledEdge(edge, style));
  }

  return commandPair(
    { label: "command.setStyle", origin, affects: "style" },
    (s) => withStyled(s, nodesAfter, edgesAfter),
    (s) => withStyled(s, nodesBefore, edgesBefore),
  );
}
