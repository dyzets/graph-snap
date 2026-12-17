import type {
  EdgeId,
  Graph,
  GraphEdge,
  GraphNode,
  NodeId,
} from "../../src/core/graph.ts";

/** [u, v] or [u, v, w], with internal 0-based NodeIds. */
export type EdgeSpec = readonly [u: NodeId, v: NodeId, w?: number];

export interface GraphSpec {
  readonly n: number;
  readonly edges?: readonly EdgeSpec[];
  readonly directed?: boolean;
  readonly weighted?: boolean;
  readonly indexBase?: 0 | 1;
}

/** Builds a valid graph for hand-written tests; edges get EdgeIds 0, 1, 2… in order. */
export function buildGraph(spec: GraphSpec): Graph {
  const nodes = new Map<NodeId, GraphNode>();
  for (let id = 0; id < spec.n; id++) nodes.set(id, { id });

  const edges = new Map<EdgeId, GraphEdge>();
  (spec.edges ?? []).forEach(([u, v, w], id) => {
    edges.set(id, w === undefined ? { id, u, v } : { id, u, v, w });
  });

  return {
    directed: spec.directed ?? false,
    weighted: spec.weighted ?? false,
    indexBase: spec.indexBase ?? 0,
    nodes,
    edges,
    nextEdgeId: edges.size,
  };
}
