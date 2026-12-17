import type { EditorState, Graph, GraphEdge } from "../graph.ts";
import { type Command, type CommandOrigin, commandPair } from "./command.ts";

export interface GraphFlags {
  readonly directed: boolean;
  readonly weighted: boolean;
  readonly indexBase: 0 | 1;
}

function withEdges(
  graph: Graph,
  changed: readonly GraphEdge[],
): Graph["edges"] {
  if (changed.length === 0) return graph.edges;
  const edges = new Map(graph.edges);
  for (const edge of changed) edges.set(edge.id, edge);
  return edges;
}

/**
 * Changes directed / weighted / indexBase. Turning weighted on gives every edge without a
 * weight w = 1, and undo takes those weights off again; hidden weights reappear (D20).
 */
export function setFlags(
  state: EditorState,
  origin: CommandOrigin,
  flags: Partial<GraphFlags>,
): Command {
  const { graph } = state;
  const before: GraphFlags = {
    directed: graph.directed,
    weighted: graph.weighted,
    indexBase: graph.indexBase,
  };
  const after: GraphFlags = {
    directed: flags.directed ?? before.directed,
    weighted: flags.weighted ?? before.weighted,
    indexBase: flags.indexBase ?? before.indexBase,
  };

  const unweighted =
    !before.weighted && after.weighted
      ? [...graph.edges.values()].filter((edge) => edge.w === undefined)
      : [];
  const filled = unweighted.map((edge) => ({ ...edge, w: 1 }));

  return commandPair(
    { label: "command.setFlags", origin, affects: "structure" },
    (s) => ({
      ...s,
      graph: { ...s.graph, ...after, edges: withEdges(s.graph, filled) },
    }),
    (s) => ({
      ...s,
      graph: { ...s.graph, ...before, edges: withEdges(s.graph, unweighted) },
    }),
  );
}
