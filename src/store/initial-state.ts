import type { EditorState, Graph, GraphNode, NodeId } from "../core/graph.ts";
import type { I18nMessage } from "../core/i18n-key.ts";
import type { LoadResult } from "../share/graph-storage.ts";

const SAMPLE_EDGES = [
  [0, 1, 7],
  [0, 2, 3],
  [1, 2, 1],
  [1, 3, 2],
  [2, 3, 8],
  [2, 4, 6],
  [3, 5, 5],
  [4, 5, 4],
] as const;

/** Shown on the very first visit (spec 2). No positions: force layout places the nodes. */
function sampleGraph(): Graph {
  const nodes = new Map<NodeId, GraphNode>();
  for (let id = 0; id < 6; id++) nodes.set(id, { id });
  return {
    directed: false,
    weighted: true,
    indexBase: 1,
    nodes,
    edges: new Map(SAMPLE_EDGES.map(([u, v, w], id) => [id, { id, u, v, w }])),
    nextEdgeId: SAMPLE_EDGES.length,
  };
}

export interface InitialState {
  readonly state: EditorState;
  /** To show once, when the saved graph could not be read (spec 7.3). */
  readonly notice?: I18nMessage;
}

export function initialState(saved: LoadResult): InitialState {
  if (saved.kind === "loaded") return { state: saved.state };
  const state = { graph: sampleGraph(), layout: new Map() };
  return saved.kind === "corrupt"
    ? { state, notice: { msg: "autosave.error.corrupt" } }
    : { state };
}
