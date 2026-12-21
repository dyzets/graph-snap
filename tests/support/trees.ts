import * as fc from "fast-check";
import type {
  EdgeId,
  Graph,
  GraphEdge,
  GraphNode,
  NodeId,
} from "../../src/core/graph.ts";
import { weightArb } from "./arbitraries.ts";
import { buildGraph, type EdgeSpec } from "./build-graph.ts";

export interface TreeArbOptions {
  readonly minNodes?: number;
  readonly maxNodes?: number;
  /** Fixed value, or random when left out. */
  readonly weighted?: boolean;
  /** Weights of a weighted tree; any weight by default. */
  readonly weight?: fc.Arbitrary<number>;
}

/**
 * The tree of a Prüfer sequence: every labelled tree on n nodes comes from exactly one
 * sequence, so all shapes are equally likely. The smallest free leaf joins each value in turn.
 */
export function pruferTree(
  n: number,
  sequence: readonly NodeId[],
): [NodeId, NodeId][] {
  if (n < 2) return [];
  const degree = Array.from({ length: n }, () => 1);
  for (const v of sequence) degree[v] = (degree[v] ?? 1) + 1;
  const edges: [NodeId, NodeId][] = [];
  for (const v of sequence) {
    const leaf = degree.findIndex((d) => d === 1);
    edges.push([leaf, v]);
    degree[leaf] = 0;
    degree[v] = (degree[v] ?? 1) - 1;
  }
  const [a, b] = degree.flatMap((d, v) => (d === 1 ? [v] : []));
  if (a !== undefined && b !== undefined) edges.push([a, b]);
  return edges;
}

/**
 * Any tree that meets `requires.tree` (D70), from a Prüfer sequence: edges in random order
 * and direction, with gaps in EdgeIds, so that tests do not lean on edge order matching
 * node order. Unweighted trees may carry hidden weights (D20).
 */
export function treeArb(options: TreeArbOptions = {}): fc.Arbitrary<Graph> {
  const minNodes = options.minNodes ?? 1;
  const maxNodes = options.maxNodes ?? 12;
  const weight = options.weight ?? weightArb;

  return fc
    .record({
      n: fc.integer({ min: minNodes, max: maxNodes }),
      weighted:
        options.weighted === undefined
          ? fc.boolean()
          : fc.constant(options.weighted),
      indexBase: fc.constantFrom<0 | 1>(0, 1),
    })
    .chain(({ n, weighted, indexBase }) =>
      fc
        .record({
          sequence: fc.array(fc.nat({ max: n - 1 }), {
            minLength: Math.max(0, n - 2),
            maxLength: Math.max(0, n - 2),
          }),
          // Sort keys give a random edge order.
          extras: fc.array(
            fc.record({
              key: fc.double({ min: 0, max: 1, noNaN: true }),
              flip: fc.boolean(),
              idGap: fc.nat({ max: 2 }),
              w: weighted ? weight : fc.option(weight, { nil: undefined }),
            }),
            { minLength: Math.max(0, n - 1), maxLength: Math.max(0, n - 1) },
          ),
        })
        .map(({ sequence, extras }): Graph => {
          const pairs = pruferTree(n, sequence).map((pair, i) => ({
            pair,
            extra: extras[i],
          }));
          pairs.sort((a, b) => (a.extra?.key ?? 0) - (b.extra?.key ?? 0));

          const nodes = new Map<NodeId, GraphNode>();
          for (let id = 0; id < n; id++) nodes.set(id, { id });
          const edges = new Map<EdgeId, GraphEdge>();
          let id = 0;
          for (const { pair, extra } of pairs) {
            id += extra?.idGap ?? 0;
            const [u, v] = extra?.flip === true ? [pair[1], pair[0]] : pair;
            const w = extra?.w;
            edges.set(id, w === undefined ? { id, u, v } : { id, u, v, w });
            id++;
          }
          return {
            directed: false,
            weighted,
            indexBase,
            nodes,
            edges,
            nextEdgeId: id,
          };
        }),
    );
}

const tree = (n: number, edges: readonly EdgeSpec[]): Graph =>
  buildGraph({ n, edges });

/** Fixed shapes every tree algorithm is tested on (spec 8.2): the edge cases and the deepest. */
export const TREE_SHAPES: readonly (readonly [string, Graph])[] = [
  ["one node", tree(1, [])],
  ["two nodes", tree(2, [[0, 1]])],
  [
    "path",
    tree(
      8,
      Array.from({ length: 7 }, (_, i): EdgeSpec => [i, i + 1]),
    ),
  ],
  [
    "star",
    tree(
      8,
      Array.from({ length: 7 }, (_, i): EdgeSpec => [0, i + 1]),
    ),
  ],
  [
    "caterpillar",
    tree(10, [
      [0, 1],
      [1, 2],
      [2, 3],
      [0, 4],
      [1, 5],
      [1, 6],
      [2, 7],
      [3, 8],
      [3, 9],
    ]),
  ],
];
