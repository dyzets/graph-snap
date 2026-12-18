import { createStore, type StoreApi } from "zustand/vanilla";
import type { EdgeId, EditorState, NodeId } from "../../core/graph.ts";
import type { ImportResult, ImportWarning } from "../../importers/types.ts";
import { createEditorStore } from "../../store/editor-store.ts";
import { createViewStore, viewportOf } from "../canvas/view-store.ts";
import type { CanvasSession } from "../editor-session.ts";
import {
  type ForceLayoutOptions,
  startForceLayout,
} from "../layout/force-layout.ts";
import {
  type AlgorithmRunner,
  createAlgorithmRunner,
} from "../player/algorithm-runner.ts";
import { createPlayer } from "../player/player.ts";
import {
  createNodeFollower,
  type NodeOrigins,
  originsOf,
} from "./follow-nodes.ts";

/** Nodes and edges less certain than this are marked in orange (spec 7.4). */
export const DOUBT_BELOW = 0.8;

export interface Doubt {
  readonly nodes: ReadonlySet<NodeId>;
  readonly edges: ReadonlySet<EdgeId>;
}

export const NO_DOUBT: Doubt = { nodes: new Set(), edges: new Set() };

/** An import waiting for "Use this graph" or Discard, edited on the canvas (D53). */
export interface ImportDraft {
  /** A store of its own: the open graph stays untouched until the draft is used. */
  readonly session: CanvasSession;
  readonly warnings: readonly ImportWarning[];
  /** The text that was read, for warnings that point at a line. */
  readonly lines: readonly string[] | undefined;
  /** Follows the draft's edits. */
  readonly marks: StoreApi<DraftMarks>;
  dispose(): void;
}

export interface DraftMarks {
  readonly origins: NodeOrigins;
  readonly doubt: Doubt;
}

export interface DraftOptions {
  readonly layout?: ForceLayoutOptions;
  readonly runner?: AlgorithmRunner;
}

/** The draft's id of a node of the import, or undefined once it is deleted. */
export function nodeNow(
  origins: NodeOrigins,
  imported: NodeId,
): NodeId | undefined {
  const id = origins.indexOf(imported);
  return id === -1 ? undefined : id;
}

function doubtOf(
  confidence: ImportResult["confidence"],
  origins: NodeOrigins,
  { graph }: EditorState,
): Doubt {
  if (confidence === undefined) return NO_DOUBT;
  const nodes = new Set<NodeId>();
  for (const [id, origin] of origins.entries()) {
    const c = origin === undefined ? undefined : confidence.nodes?.get(origin);
    if (c !== undefined && c < DOUBT_BELOW) nodes.add(id);
  }
  // Edge ids never change (D16), so only the deleted ones drop out.
  const edges = new Set<EdgeId>();
  for (const [id, c] of confidence.edges ?? []) {
    if (c < DOUBT_BELOW && graph.edges.has(id)) edges.add(id);
  }
  return { nodes, edges };
}

export function openDraft(
  result: ImportResult,
  lines: readonly string[] | undefined,
  options: DraftOptions = {},
): ImportDraft {
  const initial: EditorState = {
    graph: result.graph,
    layout: result.layout ?? new Map(),
  };
  const store = createEditorStore({ initial });
  const view = createViewStore(store);
  const forceLayout = startForceLayout(store, {
    viewCenter: () =>
      viewportOf(view.getState(), store.getState().editor.layout, {
        width: 0,
        height: 0,
      }).center,
    ...options.layout,
  });
  const player = createPlayer(store, options.runner ?? createAlgorithmRunner());

  const follower = createNodeFollower(originsOf(initial));
  const marksOf = (origins: NodeOrigins, editor: EditorState): DraftMarks => ({
    origins,
    doubt: doubtOf(result.confidence, origins, editor),
  });
  const marks = createStore<DraftMarks>()(() =>
    marksOf(originsOf(initial), initial),
  );
  const stop = store.subscribe(({ editor }, { editor: before }) => {
    if (editor.graph === before.graph) return;
    marks.setState(marksOf(follower.follow(before, editor), editor));
  });

  return {
    session: { store, view, forceLayout, player },
    warnings: result.warnings,
    lines,
    marks,
    dispose: () => {
      stop();
      player.cancel();
      forceLayout.dispose();
    },
  };
}
