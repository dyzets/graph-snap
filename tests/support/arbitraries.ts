import * as fc from "fast-check";
import type {
  EdgeId,
  EditorState,
  Graph,
  GraphEdge,
  GraphNode,
  Layout,
  NodeId,
  NodePos,
} from "../../src/core/graph.ts";

export interface GraphArbOptions {
  readonly maxNodes?: number;
  readonly maxEdges?: number;
  /** Fixed value, or random when left out. */
  readonly directed?: boolean;
  readonly weighted?: boolean;
}

const COLORS = ["#2B59E0", "#B4500A", "#0F7B4F"] as const;

/** Integers most of the time, since CP weights usually are; reals and negatives too. */
export const weightArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: -1000, max: 1000 }) },
  {
    weight: 1,
    arbitrary: fc.double({
      min: -1e6,
      max: 1e6,
      noNaN: true,
      noDefaultInfinity: true,
    }),
  },
);

const optionalArb = <T>(arb: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> =>
  fc.option(arb, { nil: undefined, freq: 4 });

/**
 * Any graph that satisfies spec 6.1: self-loops, multi-edges, isolated nodes, gaps in
 * EdgeIds (left by deleted edges), custom labels and colors, and on unweighted graphs
 * hidden weights on some edges (D20).
 */
export function graphArb(options: GraphArbOptions = {}): fc.Arbitrary<Graph> {
  const maxNodes = options.maxNodes ?? 12;
  const maxEdges = options.maxEdges ?? 30;

  const header = fc.record({
    directed:
      options.directed === undefined
        ? fc.boolean()
        : fc.constant(options.directed),
    weighted:
      options.weighted === undefined
        ? fc.boolean()
        : fc.constant(options.weighted),
    indexBase: fc.constantFrom<0 | 1>(0, 1),
    n: fc.integer({ min: 0, max: maxNodes }),
  });

  return header.chain(({ directed, weighted, indexBase, n }) => {
    const nodeArb = fc.record({
      label: optionalArb(fc.string({ minLength: 1, maxLength: 4 })),
      color: optionalArb(fc.constantFrom(...COLORS)),
    });
    const node = fc.integer({ min: 0, max: Math.max(0, n - 1) });
    const edgeArb = fc.record({
      u: node,
      v: node,
      w: weighted ? weightArb : optionalArb(weightArb),
      color: optionalArb(fc.constantFrom(...COLORS)),
      idGap: fc.nat({ max: 2 }),
    });

    return fc
      .record({
        nodeStyles: fc.array(nodeArb, { minLength: n, maxLength: n }),
        edgeSpecs:
          n === 0
            ? fc.constant([])
            : // "max", because by default fast-check rarely goes past 10 edges, and
              // dense graphs would hardly ever be tested (spec 8.2).
              fc.array(edgeArb, { maxLength: maxEdges, size: "max" }),
        idSlack: fc.nat({ max: 3 }),
      })
      .map(({ nodeStyles, edgeSpecs, idSlack }): Graph => {
        const nodes = new Map<NodeId, GraphNode>();
        nodeStyles.forEach(({ label, color }, id) => {
          nodes.set(id, {
            id,
            ...(label === undefined ? {} : { label }),
            ...(color === undefined ? {} : { color }),
          });
        });

        const edges = new Map<EdgeId, GraphEdge>();
        let id = 0;
        for (const { u, v, w, color, idGap } of edgeSpecs) {
          id += idGap;
          edges.set(id, {
            id,
            u,
            v,
            ...(w === undefined ? {} : { w }),
            ...(color === undefined ? {} : { color }),
          });
          id++;
        }

        return {
          directed,
          weighted,
          indexBase,
          nodes,
          edges,
          nextEdgeId: id + idSlack,
        };
      });
  });
}

const coordArb = fc.integer({ min: -2000, max: 2000 });

/** A layout that places some of the graph's nodes and leaves others unplaced (spec 6.1). */
export function layoutArb(graph: Graph): fc.Arbitrary<Layout> {
  const n = graph.nodes.size;
  return fc
    .array(
      fc.option(
        fc.record(
          { x: coordArb, y: coordArb, pinned: fc.boolean() },
          { noNullPrototype: true },
        ),
      ),
      {
        minLength: n,
        maxLength: n,
      },
    )
    .map((slots) => {
      const layout = new Map<NodeId, NodePos>();
      slots.forEach((pos, id) => {
        if (pos !== null) layout.set(id, pos);
      });
      return layout;
    });
}

export function editorStateArb(
  options: GraphArbOptions = {},
): fc.Arbitrary<EditorState> {
  return graphArb(options).chain((graph) =>
    layoutArb(graph).map((layout) => ({ graph, layout })),
  );
}
