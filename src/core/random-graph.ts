import type { EdgeId, Graph, GraphEdge } from "./graph.ts";
import { MAX_EDGES, MAX_NODES } from "./limits.ts";

/** A simple graph: no self-loops, and at most one edge between two nodes (D68). */
export interface RandomGraphOptions {
  readonly nodes: number;
  readonly edges: number;
  readonly components: number;
  readonly directed: boolean;
  readonly indexBase: 0 | 1;
  /** Whole numbers, both ends included. Undefined for an unweighted graph. */
  readonly weights: Range | undefined;
}

export interface Range {
  readonly min: number;
  readonly max: number;
}

/** Larger weights would not be exact in sums along a path. */
export const MAX_WEIGHT = 1_000_000_000;

const pairs = (n: number): number => (n * (n - 1)) / 2;

export const componentRange = (nodes: number): Range => ({
  min: 1,
  max: nodes,
});

/** From a tree in every component to one complete component beside single nodes. */
export const edgeRange = (nodes: number, components: number): Range => ({
  min: nodes - components,
  max: Math.min(MAX_EDGES, pairs(nodes - components + 1)),
});

export const isIn = (x: number, { min, max }: Range): boolean =>
  Number.isInteger(x) && x >= min && x <= max;

export const NODE_RANGE: Range = { min: 1, max: MAX_NODES };
export const WEIGHT_RANGE: Range = { min: -MAX_WEIGHT, max: MAX_WEIGHT };

/** `random` as Math.random. The options must lie in the ranges above. */
export function randomGraph(
  options: RandomGraphOptions,
  random: () => number,
): Graph {
  const { nodes: n, edges: m, components, directed, weights } = options;
  if (
    !isIn(n, NODE_RANGE) ||
    !isIn(components, componentRange(n)) ||
    !isIn(m, edgeRange(n, components))
  ) {
    throw new RangeError("No graph has these numbers of nodes and edges.");
  }
  const below = (limit: number): number => Math.floor(random() * limit);
  const shuffle = <T>(list: T[]): T[] => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = below(i + 1);
      const [a, b] = [list[i], list[j]];
      if (a !== undefined && b !== undefined) [list[i], list[j]] = [b, a];
    }
    return list;
  };

  // Which nodes belong together must not follow their numbers.
  const ids = shuffle(Array.from({ length: n }, (_, i) => i));
  const ends: (readonly [number, number])[] = [];
  const free: (readonly [number, number])[] = [];
  let start = 0;
  let wanted = m - (n - components);
  let left = 0;
  const groups = componentSizes(n, components, m, below).map((size) => {
    const group = ids.slice(start, start + size);
    start += size;
    left += pairs(size) - (size - 1);
    return group;
  });
  for (const group of groups) {
    group.forEach((v, i) => {
      if (i === 0) return;
      // A tree that connects the component: every node joins an earlier one.
      const parent = below(i);
      for (let j = 0; j < i; j++) {
        const u = group[j];
        if (u === undefined) continue;
        if (j === parent) ends.push([u, v]);
        else {
          // Takes exactly `wanted` of the other pairs, each equally likely.
          if (below(left) < wanted) {
            free.push([u, v]);
            wanted--;
          }
          left--;
        }
      }
    });
  }

  const edges = new Map<EdgeId, GraphEdge>(
    shuffle([...ends, ...free]).map(([a, b], id) => {
      const [u, v] = below(2) === 0 ? [a, b] : [b, a];
      const w = weights && weights.min + below(weights.max - weights.min + 1);
      return [id, { id, u, v, ...(w === undefined ? {} : { w }) }];
    }),
  );
  return {
    directed,
    weighted: weights !== undefined,
    indexBase: options.indexBase,
    nodes: new Map(Array.from({ length: n }, (_, id) => [id, { id }])),
    edges,
    nextEdgeId: edges.size,
  };
}

/** Random sizes, made less even until `m` edges fit. */
function componentSizes(
  n: number,
  components: number,
  m: number,
  below: (limit: number) => number,
): number[] {
  const sizes = Array.from({ length: components }, () => 1);
  for (let i = components; i < n; i++) {
    const at = below(components);
    sizes[at] = (sizes[at] ?? 0) + 1;
  }
  sizes.sort((a, b) => b - a);
  let room = sizes.reduce((sum, size) => sum + pairs(size), 0);
  // Moves nodes from the last component with more than one to the largest.
  for (let from = components - 1; from > 0 && room < m;) {
    const [largest = 0, size = 1] = [sizes[0], sizes[from]];
    if (size === 1) {
      from--;
      continue;
    }
    sizes[0] = largest + 1;
    sizes[from] = size - 1;
    room += largest - (size - 1);
  }
  return sizes;
}
