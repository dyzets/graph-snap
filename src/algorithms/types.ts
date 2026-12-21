import type { EdgeId, Graph, NodeId } from "../core/graph.ts";
import type { I18nKey, I18nMessage } from "../core/i18n-key.ts";
import type { AlgoCategory } from "./categories.ts";

// The contract between algorithms, the worker and the player (spec 4.3). All of it is plain
// data, apart from run(), which stays in the worker (D3).

export type EdgeKind = "tree" | "back" | "forward" | "cross";

/** Every step starts with exactly one "step" event, and so does the whole sequence. */
export type StepEvent =
  /** Step boundary, with a description of the step. */
  | ({ readonly t: "step" } & I18nMessage)
  /** The pseudocode line being executed, as an index into `pseudocode`. */
  | { readonly t: "line"; readonly n: number }
  /** The node is being examined in this step; emitted again in every step it lasts. */
  | { readonly t: "visit"; readonly v: NodeId }
  | { readonly t: "finish"; readonly v: NodeId }
  | {
      readonly t: "examine";
      readonly e: EdgeId;
      readonly from: NodeId;
      readonly to: NodeId;
    }
  | {
      readonly t: "relax";
      readonly e: EdgeId;
      readonly from: NodeId;
      readonly to: NodeId;
      readonly old: number;
      readonly new: number;
    }
  /** The edge enters the tree. */
  | { readonly t: "select"; readonly e: EdgeId }
  | { readonly t: "reject"; readonly e: EdgeId; readonly why: I18nKey }
  | { readonly t: "edgeKind"; readonly e: EdgeId; readonly kind: EdgeKind }
  /** Data only, no words (D24). */
  | { readonly t: "setLabel"; readonly v: NodeId; readonly text: string }
  /** The whole content of a queue, stack or heap; items are node labels or numbers. */
  | {
      readonly t: "ds";
      readonly name: I18nKey;
      readonly items: readonly string[];
    }
  /** A whole table such as dist[]; `values[v]` belongs to node v. */
  | {
      readonly t: "table";
      readonly name: I18nKey;
      readonly values: readonly (string | number | null)[];
    }
  /** Component of a node, for SCC and DSU. */
  | { readonly t: "group"; readonly v: NodeId; readonly group: number };

export interface AlgoResult {
  readonly summary: I18nMessage;
  /** BFS, DFS, MST. */
  readonly treeEdges?: readonly EdgeId[];
  /** By NodeId; null when unreachable. */
  readonly dist?: readonly (number | null)[];
  /** Dijkstra with a target. */
  readonly path?: readonly EdgeId[];
  /** Topological order. */
  readonly order?: readonly NodeId[];
  /** When there is no topological order. */
  readonly cycle?: readonly EdgeId[];
  /** SCC, by NodeId. */
  readonly groups?: readonly number[];
  /** Total weight of the MST. */
  readonly total?: number;
  readonly warnings?: readonly I18nKey[];
  /**
   * Nodes in a list that is not a numbering, repeats allowed: an Euler tour, a base array,
   * centroids. Unlike `order` it puts no labels on the canvas (D72).
   */
  readonly sequence?: readonly NodeId[];
  /** Bridges, in edge order (D80). */
  readonly bridges?: readonly EdgeId[];
  /** Cut vertices, by index (D80). */
  readonly cutVertices?: readonly NodeId[];
}

/** One input the user picks before a run. Every v1 parameter is a node. */
export interface ParamSpec<P> {
  readonly key: keyof P & string;
  readonly name: I18nKey;
  readonly kind: "node";
  /** May be left out, like the target of Dijkstra. */
  readonly optional?: boolean;
}

export interface Algorithm<P> {
  readonly id: string;
  readonly name: I18nKey;
  /** Its group in the picker (D81). */
  readonly category: AlgoCategory;
  /** One element per line. */
  readonly pseudocode: readonly I18nKey[];
  readonly requires: {
    /** true: must be directed; false: must be undirected. */
    readonly directed?: boolean;
    readonly weighted?: boolean;
    readonly nonNegative?: boolean;
    /** Undirected, connected, with n − 1 edges (D70). */
    readonly tree?: true;
  };
  readonly params: readonly ParamSpec<P>[];
  /** Pure: the same input gives the same events. Must not change or keep the graph. */
  run(g: Graph, p: P): Generator<StepEvent, AlgoResult>;
}

/** Parameters as the panel collects them, following the algorithm's `params`. */
export type ParamValues = Readonly<Record<string, NodeId | undefined>>;

/**
 * Any algorithm, for code that does not know which one it has: the registry, the worker and
 * the panel. Whoever calls run() must give every parameter that is not optional.
 */
export interface AnyAlgorithm extends Omit<
  Algorithm<ParamValues>,
  "params" | "run"
> {
  readonly params: readonly (Omit<ParamSpec<ParamValues>, "key"> & {
    readonly key: string;
  })[];
  run(g: Graph, p: ParamValues): Generator<StepEvent, AlgoResult>;
}
