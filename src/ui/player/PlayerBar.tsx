import { type ReactNode, useEffect, useRef } from "react";
import { useStore } from "zustand";
import { t } from "../../i18n/index.ts";
import { SPEEDS } from "../../player/playback.ts";
import type { EditorSession } from "../editor-session.ts";
import "./player-bar.css";

/** Moves through the steps of a run (spec 3.3, 4.4). Its keys are in use-shortcuts.ts. */
export function PlayerBar({
  session: { player },
}: {
  readonly session: EditorSession;
}) {
  const { step, steps, playing, speed, goTo, togglePlay, setSpeed } = useStore(
    player.playback,
  );
  const shown = useStore(player.state, (s) => s.shown);
  const playButton = useRef<HTMLButtonElement>(null);
  const none = steps === 0;
  const position = (number: number) =>
    t("player.position", { step: number, steps });

  // Space presses the focused button, so that has to be Play: after Run was pressed, and
  // after a click on another button here.
  const focusPlay = () => {
    playButton.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (shown.kind === "run") focusPlay();
  }, [shown]);

  const button = (label: string, icon: ReactNode, onClick: () => void) => (
    <button
      type="button"
      className="btn player-button"
      aria-label={label}
      title={label}
      disabled={none}
      onClick={(event) => {
        onClick();
        // 0 for the keyboard, which must keep its place.
        if (event.detail > 0) focusPlay();
      }}
    >
      <Icon>{icon}</Icon>
    </button>
  );

  return (
    <div className="player-bar" role="group" aria-label={t("player.bar")}>
      <div className="player-buttons">
        {button(t("player.first"), <path d="M6 5v14M18 6l-8 6 8 6Z" />, () => {
          goTo(0);
        })}
        {button(t("player.previous"), <path d="m15 6-6 6 6 6" />, () => {
          goTo(step - 1);
        })}
        <button
          ref={playButton}
          type="button"
          className="btn btn-primary player-button"
          aria-label={t(playing ? "player.pause" : "player.play")}
          title={t(playing ? "player.pause" : "player.play")}
          disabled={none}
          onClick={togglePlay}
        >
          <Icon>
            {playing ? (
              <path d="M8 6v12M16 6v12" strokeWidth="4" />
            ) : (
              <path d="M8 5.5v13l11-6.5Z" fill="currentColor" />
            )}
          </Icon>
        </button>
        {button(t("player.next"), <path d="m9 6 6 6-6 6" />, () => {
          goTo(step + 1);
        })}
        {button(t("player.last"), <path d="M18 5v14M6 6l8 6-8 6Z" />, () => {
          goTo(steps - 1);
        })}
      </div>
      <span
        className="player-position"
        // As wide as the last step, so that the slider keeps its place.
        style={{ minWidth: `${String(position(steps).length)}ch` }}
      >
        {none ? t("player.noSteps") : position(step + 1)}
      </span>
      <input
        type="range"
        className="player-slider"
        aria-label={t("player.slider")}
        min={1}
        max={Math.max(steps, 1)}
        value={step + 1}
        disabled={none}
        onChange={(event) => {
          goTo(event.currentTarget.valueAsNumber - 1);
        }}
      />
      <label className="player-speed">
        {t("player.speed")}
        <select
          className="select"
          value={speed}
          onChange={(event) => {
            const { value } = event.currentTarget;
            const picked = SPEEDS.find((option) => String(option) === value);
            if (picked !== undefined) setSpeed(picked);
          }}
        >
          {SPEEDS.map((option) => (
            <option key={option} value={option}>
              {option}×
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function Icon({ children }: { readonly children: ReactNode }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}
