import type { EdgeId, Graph, NodeId } from "./graph.ts";

// A failed check means a bug in a command, importer or decoder, not bad user input, so
// problems are codes for tests and logs rather than i18n messages. User-facing reasons
// (bad text lines, bad links) are produced earlier, by the parser and decoder.
export type GraphProblem =
  /** A node key that is not an integer in 0..n−1, so the keys are not exactly 0..n−1. */
  | { readonly kind: "node-key-out-of-range"; readonly key: number }
  | {
      readonly kind: "node-id-mismatch";
      readonly key: number;
      readonly id: NodeId;
    }
  | { readonly kind: "edge-key-invalid"; readonly key: number }
  | {
      readonly kind: "edge-id-mismatch";
      readonly key: number;
      readonly id: EdgeId;
    }
  | {
      readonly kind: "edge-endpoint-missing";
      readonly edge: EdgeId;
      readonly end: "u" | "v";
      readonly node: number;
    }
  | { readonly kind: "edge-weight-missing"; readonly edge: EdgeId }
  | {
      readonly kind: "edge-weight-not-finite";
      readonly edge: EdgeId;
      readonly w: number;
    }
  | {
      readonly kind: "next-edge-id-too-small";
      readonly nextEdgeId: number;
      readonly maxEdgeId: EdgeId;
    }
  | { readonly kind: "next-edge-id-invalid"; readonly nextEdgeId: number };

const isIndex = (x: number): boolean => Number.isSafeInteger(x) && x >= 0;

/**
 * Checks the data invariants of spec 6.1. Returns every problem found; an empty array
 * means the graph is valid.
 */
export function validateGraph(graph: Graph): readonly GraphProblem[] {
  const problems: GraphProblem[] = [];
  const n = graph.nodes.size;

  // Map keys are unique, so n keys that all lie in 0..n−1 are exactly 0..n−1.
  for (const [key, node] of graph.nodes) {
    if (!isIndex(key) || key >= n) {
      problems.push({ kind: "node-key-out-of-range", key });
    }
    if (node.id !== key) {
      problems.push({ kind: "node-id-mismatch", key, id: node.id });
    }
  }

  let maxEdgeId = -1;
  for (const [key, edge] of graph.edges) {
    if (!isIndex(key)) {
      problems.push({ kind: "edge-key-invalid", key });
    } else {
      maxEdgeId = Math.max(maxEdgeId, key);
    }
    if (edge.id !== key) {
      problems.push({ kind: "edge-id-mismatch", key, id: edge.id });
    }

    for (const end of ["u", "v"] as const) {
      const node = edge[end];
      if (!graph.nodes.has(node)) {
        problems.push({ kind: "edge-endpoint-missing", edge: key, end, node });
      }
    }

    if (edge.w === undefined) {
      if (graph.weighted) {
        problems.push({ kind: "edge-weight-missing", edge: key });
      }
    } else if (!Number.isFinite(edge.w)) {
      // Hidden weights too: turning `weighted` back on must give a valid graph (D20).
      problems.push({ kind: "edge-weight-not-finite", edge: key, w: edge.w });
    }
  }

  if (!isIndex(graph.nextEdgeId)) {
    problems.push({
      kind: "next-edge-id-invalid",
      nextEdgeId: graph.nextEdgeId,
    });
  } else if (graph.nextEdgeId <= maxEdgeId) {
    problems.push({
      kind: "next-edge-id-too-small",
      nextEdgeId: graph.nextEdgeId,
      maxEdgeId,
    });
  }

  return problems;
}
