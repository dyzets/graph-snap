import { createStore, type StoreApi } from "zustand/vanilla";
import { algorithms } from "../../algorithms/registry.ts";
import { runProblem } from "../../algorithms/requirements.ts";
import type {
  AlgoResult,
  AnyAlgorithm,
  ParamValues,
} from "../../algorithms/types.ts";
import type { Graph, NodeId } from "../../core/graph.ts";
import { createPlayback, type Playback } from "../../player/playback.ts";
import { createTimeline, type Timeline } from "../../player/timeline.ts";
import type { EditorStore } from "../../store/editor-store.ts";
import type { AlgorithmRunner } from "./algorithm-runner.ts";

/** Most runs end long before this, and a Cancel button would only flicker. */
export const SLOW_RUN_MS = 300;

export type Shown =
  | { readonly kind: "nothing" }
  | {
      readonly kind: "run";
      readonly result: AlgoResult;
      /** Undefined when the run was too long to be stored (spec 4.4). */
      readonly timeline: Timeline | undefined;
    }
  /** The graph changed since the run. */
  | { readonly kind: "stale" }
  | { readonly kind: "failed" };

export interface PlayerState {
  readonly algorithm: AnyAlgorithm;
  /** As picked; see paramsFor. */
  readonly params: ParamValues;
  readonly shown: Shown;
  readonly running: "no" | "yes" | "slow";
}

export interface Player {
  readonly state: StoreApi<PlayerState>;
  readonly playback: Playback;
  readonly pickAlgorithm: (id: string) => void;
  readonly pickParam: (key: string, value: NodeId | undefined) => void;
  readonly run: () => Promise<void>;
  readonly cancel: () => void;
  /** Takes the run and its marks away; the picked algorithm stays (D65). */
  readonly clear: () => void;
}

/** The picked parameters, with the first node for any that is missing or gone. */
export function paramsFor(
  { params }: AnyAlgorithm,
  graph: Graph,
  picked: ParamValues,
): ParamValues {
  return Object.fromEntries(
    params.map(({ key, optional = false }) => {
      const value = picked[key];
      if (value !== undefined && graph.nodes.has(value)) return [key, value];
      return [key, optional ? undefined : 0];
    }),
  );
}

export function createPlayer(
  store: EditorStore,
  runner: AlgorithmRunner,
  available: readonly AnyAlgorithm[] = algorithms,
): Player {
  const [first] = available;
  if (first === undefined) throw new Error("No algorithms");
  const playback = createPlayback();
  const state = createStore<PlayerState>()(() => ({
    algorithm: first,
    params: {},
    shown: { kind: "nothing" },
    running: "no",
  }));
  let slowTimer: ReturnType<typeof setTimeout> | undefined;

  const endRun = (shown?: Shown): void => {
    clearTimeout(slowTimer);
    state.setState({ running: "no", ...(shown && { shown }) });
  };
  const clear = (shown: Shown): void => {
    runner.cancel();
    playback.getState().load(0);
    endRun(shown);
  };

  store.subscribe((now, before) => {
    if (now.structureVersion === before.structureVersion) return;
    const { shown, running } = state.getState();
    if (shown.kind === "run" || running !== "no") clear({ kind: "stale" });
    else if (shown.kind === "failed") clear({ kind: "nothing" });
  });

  return {
    state,
    playback,
    pickAlgorithm: (id) => {
      const algorithm = available.find((candidate) => candidate.id === id);
      if (algorithm === undefined) return;
      // The panel shows the picked algorithm, so the steps of another one must go.
      clear({ kind: "nothing" });
      state.setState({ algorithm });
    },
    pickParam: (key, value) => {
      clear({ kind: "nothing" });
      state.setState(({ params }) => ({ params: { ...params, [key]: value } }));
    },
    run: async () => {
      const { algorithm, params } = state.getState();
      const { graph } = store.getState().editor;
      if (runProblem(graph, algorithm) !== undefined) return;

      clearTimeout(slowTimer);
      slowTimer = setTimeout(() => {
        state.setState({ running: "slow" });
      }, SLOW_RUN_MS);
      state.setState({ running: "yes" });
      try {
        const outcome = await runner.run(
          algorithm.id,
          graph,
          paramsFor(algorithm, graph, params),
        );
        // Cancelled: whoever did that has set the state.
        if (outcome === undefined) return;
        const timeline = outcome.truncated
          ? undefined
          : createTimeline(outcome.events);
        playback.getState().load(timeline?.steps ?? 0);
        endRun({ kind: "run", result: outcome.result, timeline });
      } catch {
        playback.getState().load(0);
        endRun({ kind: "failed" });
      }
    },
    cancel: () => {
      runner.cancel();
      endRun();
    },
    clear: () => {
      clear({ kind: "nothing" });
    },
  };
}
