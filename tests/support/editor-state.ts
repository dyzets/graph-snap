import * as fc from "fast-check";
import {
  addEdge,
  addNode,
  type Command,
  moveNodes,
  removeEdge,
  removeNode,
  replaceGraph,
  setFlags,
  setPinned,
  setStyle,
  setWeight,
} from "../../src/core/commands/index.ts";
import type { EditorState } from "../../src/core/graph.ts";
import { editorStateArb, weightArb } from "./arbitraries.ts";

/**
 * Plain arrays in Map order, for exact comparison with toStrictEqual: vitest compares
 * Maps without regard to order, but the edge order is part of the graph (spec 6.1).
 * Layout order carries no meaning, so its entries are sorted.
 */
export function snapshot(state: EditorState) {
  const { graph, layout } = state;
  return {
    directed: graph.directed,
    weighted: graph.weighted,
    indexBase: graph.indexBase,
    nextEdgeId: graph.nextEdgeId,
    nodes: [...graph.nodes.entries()],
    edges: [...graph.edges.entries()],
    layout: [...layout.entries()].sort(([a], [b]) => a - b),
  };
}

/** Random choices, turned into a command that fits the current state by toCommand. */
export interface Step {
  readonly kind: number;
  readonly a: number;
  readonly b: number;
  readonly w: number;
  readonly x: number;
  readonly y: number;
  readonly flag: boolean;
  readonly color: string | null;
  readonly label: string | null;
  readonly replacement: EditorState;
}

export const stepArb: fc.Arbitrary<Step> = fc.record({
  kind: fc.nat({ max: 10 }),
  a: fc.nat(),
  b: fc.nat(),
  w: weightArb,
  x: fc.integer({ min: -2000, max: 2000 }),
  y: fc.integer({ min: -2000, max: 2000 }),
  flag: fc.boolean(),
  color: fc.option(fc.constantFrom("#2B59E0", "#B4500A")),
  label: fc.option(fc.string({ minLength: 1, maxLength: 3 })),
  replacement: editorStateArb({ maxNodes: 4, maxEdges: 6 }),
});

/** Builds the command a step describes, or undefined when it does not fit the state. */
export function toCommand(state: EditorState, step: Step): Command | undefined {
  const n = state.graph.nodes.size;
  const edgeIds = [...state.graph.edges.keys()];
  const node = (i: number) => i % n;
  const edge = (i: number) => edgeIds[i % edgeIds.length] ?? 0;

  switch (step.kind) {
    case 0:
      return addNode(
        state,
        "canvas",
        step.flag ? { x: step.x, y: step.y } : undefined,
      );
    case 1:
      return n === 0 ? undefined : removeNode(state, "canvas", node(step.a));
    case 2:
      return n === 0
        ? undefined
        : addEdge(
            state,
            "canvas",
            node(step.a),
            node(step.b),
            step.flag ? step.w : undefined,
          );
    case 3:
      return edgeIds.length === 0
        ? undefined
        : removeEdge(state, "canvas", edge(step.a));
    case 4:
      return edgeIds.length === 0
        ? undefined
        : setWeight(state, "canvas", edge(step.a), step.w);
    case 5: {
      const which = step.b % 3;
      if (which === 0)
        return setFlags(state, "toolbar", { directed: step.flag });
      if (which === 1)
        return setFlags(state, "toolbar", { weighted: step.flag });
      return setFlags(state, "toolbar", { indexBase: step.flag ? 1 : 0 });
    }
    case 6:
      return n === 0
        ? undefined
        : moveNodes(
            state,
            "canvas",
            new Map([[node(step.a), { x: step.x, y: step.y }]]),
          );
    case 7:
      return setPinned(state, "toolbar", state.graph.nodes.keys(), step.flag);
    case 8:
      return n === 0
        ? undefined
        : setStyle(state, "canvas", {
            nodes: new Map([
              [node(step.a), { color: step.color, label: step.label }],
            ]),
          });
    case 9:
      return edgeIds.length === 0
        ? undefined
        : setStyle(state, "canvas", {
            edges: new Map([[edge(step.a), { color: step.color }]]),
          });
    default:
      return replaceGraph(
        state,
        step.replacement,
        step.flag ? "text" : "import",
      );
  }
}
