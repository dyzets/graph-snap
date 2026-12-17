import type { StepEvent } from "../algorithms/types.ts";
import type { I18nMessage } from "../core/i18n-key.ts";
import { INITIAL_STATE, type PlayerState, reduce } from "./state.ts";

/** Going back replays at most this many events (spec 4.4). */
export const SNAPSHOT_EVERY = 50;

export interface PastStep {
  /** Counted from 0. */
  readonly step: number;
  readonly description: I18nMessage;
}

/** A finished run that can be shown at any of its steps, in any order. */
export interface Timeline {
  readonly steps: number;
  /** The state once step `k` is complete, counted from 0. */
  readonly stateAt: (k: number) => PlayerState;
  /** The descriptions of the steps just before step `k`, the latest first. */
  readonly stepsBefore: (k: number, count: number) => readonly PastStep[];
}

export function createTimeline(events: readonly StepEvent[]): Timeline {
  /** For each step, the number of events up to its end. */
  const ends: number[] = [];
  /** snapshots[i] is the state after i * SNAPSHOT_EVERY events. */
  const snapshots: PlayerState[] = [];
  const past: PastStep[] = [];

  let state = INITIAL_STATE;
  events.forEach((event, i) => {
    if (i % SNAPSHOT_EVERY === 0) snapshots.push(state);
    if (event.t === "step") {
      if (i > 0) ends.push(i);
      past.push({ step: past.length, description: event });
    }
    state = reduce(state, event);
  });
  if (events.length > 0) ends.push(events.length);

  return {
    steps: ends.length,
    stateAt: (k) => {
      const end = ends[k];
      if (end === undefined) {
        throw new RangeError(
          `There is no step ${String(k)}; the run has ${String(ends.length)}`,
        );
      }
      // Every step has at least one event, so there is always a snapshot before its end.
      const nearest = Math.floor((end - 1) / SNAPSHOT_EVERY);
      return events
        .slice(nearest * SNAPSHOT_EVERY, end)
        .reduce(reduce, snapshots[nearest] ?? INITIAL_STATE);
    },
    stepsBefore: (k, count) =>
      past.slice(Math.max(0, k - count), Math.max(0, k)).reverse(),
  };
}
