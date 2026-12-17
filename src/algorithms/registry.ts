import { bfs } from "./bfs.ts";
import type { AnyAlgorithm } from "./types.ts";

/** In the order of the algorithm picker. Adding an algorithm takes one line here. */
export const algorithms: readonly AnyAlgorithm[] = [bfs];
