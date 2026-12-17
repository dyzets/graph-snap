import { useStore } from "zustand";
import { t, translate } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";

/** With the current one, the panel shows four steps. More would push the tables away. */
const SHOWN = 3;

/**
 * The steps before the current one, the latest first. Apart from the box of the current
 * step, so that a screen reader does not read them again at every step.
 */
export function StepHistory({
  session: { player },
}: {
  readonly session: EditorSession;
}) {
  const shown = useStore(player.state, (s) => s.shown);
  const current = useStore(player.playback, (s) => s.step);
  if (shown.kind !== "run" || shown.timeline === undefined) return null;

  return (
    <ol className="step-history" aria-label={t("player.previousSteps")}>
      {shown.timeline
        .stepsBefore(current, SHOWN)
        .map(({ step, description }) => (
          <li key={step}>
            <span className="step-history-number">{step + 1}</span>
            <span className="step-history-text">{translate(description)}</span>
          </li>
        ))}
    </ol>
  );
}
