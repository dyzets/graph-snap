import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bfs } from "../../../src/algorithms/bfs.ts";
import type { ParamValues } from "../../../src/algorithms/types.ts";
import {
  addEdge,
  addNode,
  moveNodes,
  removeNode,
  setFlags,
  setStyle,
} from "../../../src/core/commands/index.ts";
import { createEditorStore } from "../../../src/store/editor-store.ts";
import {
  createPlayer,
  paramsFor,
  SLOW_RUN_MS,
} from "../../../src/ui/player/player.ts";
import {
  type RunOutcome,
  runAlgorithm,
} from "../../../src/workers/run-algorithm.ts";
import { buildGraph } from "../../support/build-graph.ts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const GRAPH = buildGraph({ n: 3, edges: [[0, 1]] });

/** A player whose runs end only when the test says so. */
function setup() {
  const calls: {
    readonly params: ParamValues;
    readonly finish: (outcome?: Partial<RunOutcome>) => void;
    readonly fail: () => void;
  }[] = [];
  let cancelRun: (() => void) | undefined;
  const cancel = () => {
    cancelRun?.();
    cancelRun = undefined;
  };
  const store = createEditorStore({
    initial: { graph: GRAPH, layout: new Map() },
  });
  const other = { ...bfs, id: "other" };
  const player = createPlayer(
    store,
    {
      run: (_, graph, params) => {
        cancel();
        return new Promise((resolve, reject) => {
          cancelRun = () => {
            resolve(undefined);
          };
          calls.push({
            params,
            finish: (outcome) => {
              resolve({ ...runAlgorithm("bfs", graph, params), ...outcome });
            },
            fail: () => {
              reject(new Error("broken"));
            },
          });
        });
      },
      cancel,
    },
    [bfs, other],
  );
  return {
    s: () => store.getState(),
    player,
    calls,
    state: () => player.state.getState(),
    playback: () => player.playback.getState(),
    runAndFinish: async (outcome?: Partial<RunOutcome>) => {
      const run = player.run();
      calls.at(-1)?.finish(outcome);
      await run;
    },
  };
}

describe("running", () => {
  it("shows the run from its first step, paused", async () => {
    const { runAndFinish, state, playback } = setup();
    await runAndFinish();
    const { shown, running } = state();
    expect(running).toBe("no");
    if (shown.kind !== "run") throw new Error(shown.kind);
    expect(shown.result.dist).toEqual([0, 1, null]);
    expect(playback()).toMatchObject({ step: 0, playing: false });
    expect(playback().steps).toBe(shown.timeline?.steps);
  });

  it("offers to cancel only when a run is slow, and keeps the last one", async () => {
    const { runAndFinish, player, calls, state } = setup();
    await runAndFinish();
    const { shown } = state();
    const run = player.run();
    expect(state().running).toBe("yes");
    vi.advanceTimersByTime(SLOW_RUN_MS);
    expect(state().running).toBe("slow");
    player.cancel();
    await run;
    expect(state()).toMatchObject({ running: "no", shown });
    calls.at(-1)?.finish();
    vi.advanceTimersByTime(SLOW_RUN_MS);
    expect(state().running).toBe("no");
  });

  it("clears a run, keeping the picked algorithm (D65)", async () => {
    const { runAndFinish, player, state, playback, calls } = setup();
    await runAndFinish();
    const { algorithm } = state();
    player.clear();
    expect(state()).toMatchObject({
      running: "no",
      shown: { kind: "nothing" },
      algorithm,
    });
    expect(playback().steps).toBe(0);
    // Also one that is still running.
    const run = player.run();
    player.clear();
    await run;
    calls.at(-1)?.finish();
    expect(state()).toMatchObject({
      running: "no",
      shown: { kind: "nothing" },
    });
  });

  it("shows only the result of a run that was too long", async () => {
    const { runAndFinish, state, playback } = setup();
    await runAndFinish({ truncated: true });
    expect(state().shown).toMatchObject({ kind: "run", timeline: undefined });
    expect(playback().steps).toBe(0);
  });

  it("says when a run failed, and can run again", async () => {
    const { player, calls, state, runAndFinish } = setup();
    const run = player.run();
    calls[0]?.fail();
    await run;
    expect(state()).toMatchObject({
      running: "no",
      shown: { kind: "failed" },
    });
    await runAndFinish();
    expect(state().shown.kind).toBe("run");
  });

  it("does nothing on a graph the algorithm cannot run on", async () => {
    const { s, player, calls } = setup();
    s().setText("");
    await player.run();
    expect(calls.length).toBe(0);
  });
});

describe("a changed graph (D25)", () => {
  it("ends the shown run, and undo does not bring it back", async () => {
    const { s, runAndFinish, state, playback } = setup();
    await runAndFinish();
    playback().togglePlay();
    s().dispatch(addEdge(s().editor, "canvas", 1, 2));
    expect(state().shown).toEqual({ kind: "stale" });
    expect(playback()).toMatchObject({ steps: 0, playing: false });
    s().undo();
    expect(state().shown).toEqual({ kind: "stale" });
    await runAndFinish();
    s().redo();
    expect(state().shown).toEqual({ kind: "stale" });
  });

  it("ends a run that is still going", async () => {
    const { s, player, state } = setup();
    const run = player.run();
    s().dispatch(setFlags(s().editor, "toolbar", { directed: true }));
    await run;
    expect(state()).toMatchObject({ running: "no", shown: { kind: "stale" } });
  });

  it("does not mind moved nodes, force layout, colors or their undo", async () => {
    const { s, runAndFinish, state } = setup();
    await runAndFinish();
    const { shown } = state();
    const nodes = new Map([[0, { color: "#2B59E0" }]]);
    s().dispatch(setStyle(s().editor, "canvas", { nodes }));
    expect(s().editor.graph).not.toBe(GRAPH);
    s().updateLayout(new Map([[0, { x: 1, y: 2 }]]));
    const to = { x: 5, y: 5, pinned: true };
    s().dispatch(moveNodes(s().editor, "canvas", new Map([[0, to]])));
    s().undo();
    s().undo();
    expect(s().past.length).toBe(0);
    expect(state().shown).toBe(shown);
  });

  it("says nothing when there was no run", () => {
    const { s, state } = setup();
    s().dispatch(addNode(s().editor, "canvas"));
    expect(state().shown).toEqual({ kind: "nothing" });
  });
});

describe("parameters", () => {
  it("runs from the picked node, or the first one when it is gone", async () => {
    const { s, player, calls, runAndFinish } = setup();
    player.pickParam("source", 2);
    await runAndFinish();
    s().dispatch(removeNode(s().editor, "canvas", 0));
    await runAndFinish();
    expect(calls.map(({ params }) => params)).toEqual([
      { source: 2 },
      { source: 0 },
    ]);
  });

  it("another node or algorithm puts the shown run away", async () => {
    const { player, runAndFinish, state } = setup();
    await runAndFinish();
    player.pickParam("source", 1);
    expect(state().shown).toEqual({ kind: "nothing" });
    await runAndFinish();
    player.pickAlgorithm("other");
    expect(state().shown).toEqual({ kind: "nothing" });
    expect(state().algorithm.id).toBe("other");
  });

  it("an optional one may be left out", () => {
    const target = { key: "target", name: "t", kind: "node" } as const;
    const algorithm = { ...bfs, params: [{ ...target, optional: true }] };
    expect(paramsFor(algorithm, GRAPH, {})).toEqual({ target: undefined });
    expect(paramsFor(algorithm, GRAPH, { target: 1 })).toEqual({ target: 1 });
    expect(paramsFor(algorithm, GRAPH, { target: 9 })).toEqual({
      target: undefined,
    });
  });
});
