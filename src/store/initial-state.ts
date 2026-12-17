import type { EditorState } from "../core/graph.ts";
import type { I18nMessage } from "../core/i18n-key.ts";
import type { LoadResult } from "../share/graph-storage.ts";

// The example of the design prototype (D30), with its positions.
const SAMPLE_POSITIONS = [
  [100, 230],
  [230, 90],
  [260, 260],
  [460, 110],
  [580, 280],
  [350, 390],
] as const;
const SAMPLE_EDGES = [
  [0, 1, 7],
  [0, 2, 9],
  [0, 5, 14],
  [1, 2, 10],
  [1, 3, 15],
  [2, 3, 11],
  [2, 5, 2],
  [3, 4, 6],
  [4, 5, 9],
] as const;

/** Shown on the very first visit (spec 2). */
function sampleState(): EditorState {
  return {
    graph: {
      directed: false,
      weighted: true,
      indexBase: 1,
      nodes: new Map(SAMPLE_POSITIONS.map((_, id) => [id, { id }])),
      edges: new Map(
        SAMPLE_EDGES.map(([u, v, w], id) => [id, { id, u, v, w }]),
      ),
      nextEdgeId: SAMPLE_EDGES.length,
    },
    layout: new Map(
      SAMPLE_POSITIONS.map(([x, y], id) => [id, { x, y, pinned: false }]),
    ),
  };
}

export interface InitialState {
  readonly state: EditorState;
  /** To show once, when the saved graph could not be read (spec 7.3). */
  readonly notice?: I18nMessage;
}

export function initialState(saved: LoadResult): InitialState {
  if (saved.kind === "loaded") return { state: saved.state };
  const state = sampleState();
  return saved.kind === "corrupt"
    ? { state, notice: { msg: "autosave.error.corrupt" } }
    : { state };
}
