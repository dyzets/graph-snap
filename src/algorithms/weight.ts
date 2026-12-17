import type { EdgeId, Graph } from "../core/graph.ts";

/** Reals closer than this count as equal (spec 4.2). */
export const TOLERANCE = 1e-9;

/** 1 for every edge of an unweighted graph, whose weights may be hidden (D20). */
export const weightOf = (graph: Graph, e: EdgeId): number =>
  graph.weighted ? (graph.edges.get(e)?.w ?? 1) : 1;
