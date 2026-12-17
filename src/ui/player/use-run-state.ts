import { useMemo } from "react";
import { useStore } from "zustand";
import {
  INITIAL_STATE,
  type PlayerState,
  stateOfResult,
} from "../../player/state.ts";
import type { EditorSession } from "../editor-session.ts";

/** What to show of the run at the current step; nothing is marked without a run. */
export function useRunState({
  player,
}: Pick<EditorSession, "player">): PlayerState {
  const shown = useStore(player.state, (s) => s.shown);
  const step = useStore(player.playback, (s) => s.step);
  return useMemo(() => {
    if (shown.kind !== "run") return INITIAL_STATE;
    return shown.timeline?.stateAt(step) ?? stateOfResult(shown.result);
  }, [shown, step]);
}
