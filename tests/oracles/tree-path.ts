import type { EdgeId, Graph, NodeId } from "../../src/core/graph.ts";
import { treeParents } from "./tree-parents.ts";

/**
 * The lowest common ancestor by walking parents: the set of u's ancestors, then v climbs
 * until it meets one. No jumps and no depths, to share nothing with binary lifting.
 */
export function naiveLca(
  graph: Graph,
  root: NodeId,
  u: NodeId,
  v: NodeId,
): NodeId {
  const { parent } = treeParents(graph, root);
  const above = new Set<NodeId>();
  for (let x: NodeId | undefined = u; x !== undefined; x = parent[x]) {
    above.add(x);
  }
  for (let x: NodeId | undefined = v; x !== undefined; x = parent[x]) {
    if (above.has(x)) return x;
  }
  return root;
}

/** The unique path of a tree from u to v, as edges in order, by a BFS from u. */
export function treePath(graph: Graph, u: NodeId, v: NodeId): EdgeId[] {
  const { parent } = treeParents(graph, u);
  const edgeTo = (a: NodeId, b: NodeId): EdgeId => {
    for (const edge of graph.edges.values()) {
      if ((edge.u === a && edge.v === b) || (edge.u === b && edge.v === a)) {
        return edge.id;
      }
    }
    return -1;
  };
  const path: EdgeId[] = [];
  for (let x = v, p = parent[v]; p !== undefined; x = p, p = parent[p]) {
    path.push(edgeTo(p, x));
  }
  return path.reverse();
}
