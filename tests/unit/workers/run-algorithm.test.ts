import { describe, expect, it } from "vitest";
import type { AlgoResult, StepEvent } from "../../../src/algorithms/types.ts";
import {
  collectRun,
  MAX_EVENTS,
  runAlgorithm,
} from "../../../src/workers/run-algorithm.ts";
import { buildGraph } from "../../support/build-graph.ts";

const RESULT: AlgoResult = { summary: { msg: "done" } };

function* emit(count: number): Generator<StepEvent, AlgoResult> {
  for (let i = 0; i < count; i++) yield { t: "step", msg: String(i) };
  return RESULT;
}

describe("collectRun", () => {
  it("keeps every event up to the limit", () => {
    const { events, result, truncated } = collectRun(emit(MAX_EVENTS));
    expect(events.length).toBe(100_000);
    expect(events.at(-1)).toEqual({ t: "step", msg: "99999" });
    expect(result).toEqual(RESULT);
    expect(truncated).toBe(false);
  });

  it("past the limit drops events but still runs to the result", () => {
    const { events, result, truncated } = collectRun(emit(MAX_EVENTS + 1));
    expect(events.length).toBe(MAX_EVENTS);
    expect(result).toEqual(RESULT);
    expect(truncated).toBe(true);
  });
});

describe("runAlgorithm", () => {
  it("runs the algorithm with that id", () => {
    const graph = buildGraph({ n: 2, edges: [[0, 1]] });
    const { events, result } = runAlgorithm("bfs", graph, { source: 1 });
    expect(result.dist).toEqual([1, 0]);
    expect(events[0]?.t).toBe("step");
  });

  it("refuses an unknown id", () => {
    expect(() => runAlgorithm("nope", buildGraph({ n: 1 }), {})).toThrow(
      "nope",
    );
  });
});
