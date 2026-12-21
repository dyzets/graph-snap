import type { Graph, NodeId } from "../../src/core/graph.ts";

export interface TreeParents {
  /** undefined for the root. */
  readonly parent: readonly (NodeId | undefined)[];
  readonly depth: readonly number[];
}

/**
 * Parents and depths of a tree by BFS from the root, over a list of edges scanned in
 * rounds: no adjacency list and no DFS, to share nothing with `algorithms/rooted-tree.ts`.
 */
export function treeParents(graph: Graph, root: NodeId): TreeParents {
  const n = graph.nodes.size;
  const parent = Array.from({ length: n }, (): NodeId | undefined => undefined);
  const depth = Array.from({ length: n }, (): number | undefined => undefined);
  depth[root] = 0;
  for (let level = 0, grew = true; grew; level++) {
    grew = false;
    for (const { u, v } of graph.edges.values()) {
      for (const [a, b] of [
        [u, v],
        [v, u],
      ] as const) {
        if (depth[a] === level && depth[b] === undefined) {
          depth[b] = level + 1;
          parent[b] = a;
          grew = true;
        }
      }
    }
  }
  return { parent, depth: depth.map((d) => d ?? -1) };
}
