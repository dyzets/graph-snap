import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import { adjacency, type Neighbor } from "./adjacency.ts";

/** A tree seen from one root (D71). Arrays are by NodeId. */
export interface RootedTree {
  readonly root: NodeId;
  /** undefined for the root. */
  readonly parent: readonly (NodeId | undefined)[];
  /** The edge to the parent; undefined for the root. */
  readonly parentEdge: readonly (EdgeId | undefined)[];
  /** Neighbors without the parent, in adjacency order (spec 4.2). */
  readonly children: readonly (readonly Neighbor[])[];
  /** Edges from the root; the root has depth 0. */
  readonly depth: readonly number[];
  /** Preorder of the DFS that takes children in order: a parent comes before its children. */
  readonly preorder: readonly NodeId[];
}

/**
 * Roots a graph that meets `requires.tree` (D70). Iterative, because a path of 2,000 nodes
 * would overflow the call stack. Algorithms that show their walk step by step keep their own
 * stack; this is for the ones that need the shape of the tree first.
 */
export function rootedTree(graph: Graph, root: NodeId): RootedTree {
  const n = graph.nodes.size;
  const neighbors = adjacency(graph);
  const parent = Array.from({ length: n }, (): NodeId | undefined => undefined);
  const parentEdge = Array.from(
    { length: n },
    (): EdgeId | undefined => undefined,
  );
  const children: Neighbor[][] = Array.from({ length: n }, () => []);
  const depth = Array.from({ length: n }, () => 0);
  const preorder: NodeId[] = [];

  const stack: NodeId[] = [root];
  for (let v = stack.pop(); v !== undefined; v = stack.pop()) {
    preorder.push(v);
    const own = children[v] ?? [];
    for (const neighbor of neighbors[v] ?? []) {
      // By EdgeId, not by node, as for multi-edges elsewhere (spec 4.2).
      if (neighbor.e === parentEdge[v]) continue;
      own.push(neighbor);
      parent[neighbor.to] = v;
      parentEdge[neighbor.to] = neighbor.e;
      depth[neighbor.to] = (depth[v] ?? 0) + 1;
    }
    // Reversed, so that the first child is the next one taken off the stack.
    for (let i = own.length - 1; i >= 0; i--) {
      const child = own[i];
      if (child !== undefined) stack.push(child.to);
    }
  }

  return { root, parent, parentEdge, children, depth, preorder };
}

/** Post-order of the same DFS: children in order, each before its parent. */
export function postorder({ root, children }: RootedTree): NodeId[] {
  const order: NodeId[] = [];
  const stack: { readonly v: NodeId; next: number }[] = [{ v: root, next: 0 }];
  for (let top = stack.at(-1); top !== undefined; top = stack.at(-1)) {
    const child = children[top.v]?.[top.next];
    if (child === undefined) {
      order.push(top.v);
      stack.pop();
    } else {
      top.next++;
      stack.push({ v: child.to, next: 0 });
    }
  }
  return order;
}
