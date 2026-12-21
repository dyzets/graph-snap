import { bfs } from "./bfs.ts";
import { bridges } from "./bridges.ts";
import { centroid } from "./centroid.ts";
import { centroidDecomposition } from "./centroid-decomposition.ts";
import { dfs } from "./dfs.ts";
import { diameter } from "./diameter.ts";
import { eulerTour } from "./euler-tour.ts";
import { eulerTourN } from "./euler-tour-n.ts";
import { dijkstra } from "./dijkstra.ts";
import { hld } from "./hld.ts";
import { kruskal } from "./kruskal.ts";
import { lca } from "./lca.ts";
import { prim } from "./prim.ts";
import { scc } from "./scc.ts";
import { topo } from "./topo.ts";
import type { AnyAlgorithm } from "./types.ts";

/** In the order of the algorithm picker. Adding an algorithm takes one line here. */
export const algorithms: readonly AnyAlgorithm[] = [
  bfs,
  dfs,
  dijkstra,
  kruskal,
  prim,
  topo,
  scc,
  eulerTour,
  eulerTourN,
  lca,
  diameter,
  centroid,
  centroidDecomposition,
  hld,
  bridges,
];
