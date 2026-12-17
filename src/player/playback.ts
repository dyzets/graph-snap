import { createStore, type StoreApi } from "zustand/vanilla";

export const SPEEDS = [0.5, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

/** At speed 1 (spec 4.4). */
const STEP_MS = 1_000;

/** Which step is shown, and whether it moves on by itself. */
export interface PlaybackState {
  /** 0 when there is nothing to play. */
  readonly steps: number;
  /** Counted from 0. */
  readonly step: number;
  readonly playing: boolean;
  readonly speed: Speed;

  /** Starts over, paused, with a run of this many steps. Keeps the speed. */
  readonly load: (steps: number) => void;
  /** Shows a step, or the nearest one that exists, and pauses. */
  readonly goTo: (step: number) => void;
  /** From the last step it plays from the start again. */
  readonly togglePlay: () => void;
  readonly setSpeed: (speed: Speed) => void;
}

export type Playback = StoreApi<PlaybackState>;

export function createPlayback(): Playback {
  let timer: ReturnType<typeof setTimeout> | undefined;

  return createStore<PlaybackState>()((set, get) => {
    const atEnd = () => get().step >= get().steps - 1;

    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        set({ step: get().step + 1 });
        if (atEnd()) set({ playing: false });
        else schedule();
      }, STEP_MS / get().speed);
    };
    const stop = () => {
      clearTimeout(timer);
      set({ playing: false });
    };

    return {
      steps: 0,
      step: 0,
      playing: false,
      speed: 1,

      load: (steps) => {
        stop();
        set({ steps, step: 0 });
      },
      goTo: (step) => {
        stop();
        set({ step: Math.max(0, Math.min(step, get().steps - 1)) });
      },
      togglePlay: () => {
        if (get().playing) {
          stop();
          return;
        }
        if (get().steps < 2) return;
        if (atEnd()) set({ step: 0 });
        set({ playing: true });
        schedule();
      },
      setSpeed: (speed) => {
        set({ speed });
        if (get().playing) schedule();
      },
    };
  });
}
