import { algorithms } from "../algorithms/registry.ts";
import type {
  AlgoResult,
  ParamValues,
  StepEvent,
} from "../algorithms/types.ts";
import type { Graph } from "../core/graph.ts";

/** Past this many events a run keeps only its result (spec 4.4). */
export const MAX_EVENTS = 100_000;

/** What a run sends back to the page. */
export interface RunOutcome {
  readonly events: readonly StepEvent[];
  readonly result: AlgoResult;
  /** `events` stops at the limit; only `result` is complete. */
  readonly truncated: boolean;
}

/** Runs a generator to its end, since generators cannot leave the worker (D3). */
export function collectRun(
  generator: Generator<StepEvent, AlgoResult>,
  maxEvents = MAX_EVENTS,
): RunOutcome {
  const events: StepEvent[] = [];
  let truncated = false;
  for (;;) {
    const next = generator.next();
    if (next.done === true) return { events, result: next.value, truncated };
    if (events.length < maxEvents) events.push(next.value);
    else truncated = true;
  }
}

export function runAlgorithm(
  id: string,
  graph: Graph,
  params: ParamValues,
): RunOutcome {
  const algorithm = algorithms.find((candidate) => candidate.id === id);
  if (algorithm === undefined) throw new Error(`Unknown algorithm: ${id}`);
  return collectRun(algorithm.run(graph, params));
}
