// The in-memory data model (spec 6.1). Plain data with no methods, so a Graph can go to a
// worker through structured clone (D22). Every field is readonly: a change makes a new object.

/** Internally always counted from 0 and contiguous 0..n−1 (D16). */
export type NodeId = number;

/** Stable for the edge's lifetime; never reused, never renumbered (D7, D16). */
export type EdgeId = number;

export interface GraphNode {
  readonly id: NodeId;
  readonly label?: string;
  readonly color?: string;
}

export interface GraphEdge {
  readonly id: EdgeId;
  readonly u: NodeId;
  readonly v: NodeId;
  readonly w?: number;
  readonly color?: string;
}

/** Structure and style only; positions live in Layout (D17). */
export interface Graph {
  readonly directed: boolean;
  readonly weighted: boolean;
  /** Only affects text import/export and default labels. */
  readonly indexBase: 0 | 1;
  /** Keys are exactly 0..n−1. */
  readonly nodes: ReadonlyMap<NodeId, GraphNode>;
  /** Insertion order is the edge order of the input. */
  readonly edges: ReadonlyMap<EdgeId, GraphEdge>;
  readonly nextEdgeId: number;
}

export interface NodePos {
  readonly x: number;
  readonly y: number;
  readonly pinned: boolean;
}

/** May lack some nodes: ones just imported and not yet placed. */
export type Layout = ReadonlyMap<NodeId, NodePos>;

/** What the store holds and Commands transform. */
export interface EditorState {
  readonly graph: Graph;
  readonly layout: Layout;
}
