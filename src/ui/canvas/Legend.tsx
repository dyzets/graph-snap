import { type ReactNode, useState } from "react";
import { useStore } from "zustand";
import { t } from "../../i18n/index.ts";
import type { CanvasSession } from "../editor-session.ts";
import { componentStyle } from "./component-colors.ts";

/** Explains the markers of a run while one is shown (spec 3.3). Can be folded away. */
export function Legend({
  session: { player },
}: {
  readonly session: CanvasSession;
}) {
  const visible = useStore(player.state, (s) => s.shown.kind === "run");
  const components = useStore(
    player.state,
    ({ shown }) => shown.kind === "run" && shown.result.groups !== undefined,
  );
  // Starts folded where it would cover the graph. Kept here, and not in the element, so that
  // the next run leaves it as it is.
  const [open, setOpen] = useState(
    () => innerWidth > 1300 && innerHeight > 800,
  );
  if (!visible) return null;

  return (
    <details
      className="legend"
      open={open}
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
      }}
    >
      <summary>{t("legend.heading")}</summary>
      <ul>
        <Entry text={t("legend.current")}>
          <circle
            r="10.5"
            stroke="var(--orange)"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <circle r="7" stroke="var(--orange)" strokeWidth="2.5" />
        </Entry>
        <Entry text={t("legend.examined")}>
          <path
            d="M-13 0h26"
            stroke="var(--orange)"
            strokeWidth="3"
            strokeDasharray="6 4"
          />
        </Entry>
        <Entry text={t("legend.finished")}>
          <circle r="10.5" stroke="var(--blue)" strokeWidth="1.5" />
          <circle r="7" fill="var(--blue)" />
        </Entry>
        <Entry text={t("legend.selected")}>
          <path d="M-13 0h26" stroke="var(--blue)" strokeWidth="4.5" />
        </Entry>
        <Entry text={t("legend.reached")}>
          <circle r="7" stroke="var(--text)" strokeWidth="2" />
        </Entry>
        <Entry text={t("legend.rejected")}>
          <path
            d="M-13 0h26"
            stroke="var(--muted)"
            strokeWidth="1.5"
            strokeDasharray="2 4"
          />
        </Entry>
        {components && (
          <Entry text={t("legend.component")}>
            {[0, 1].map((index) => (
              <g
                key={index}
                className="component"
                style={componentStyle(index)}
              >
                <circle cx={index * 14 - 7} r="6" fill="var(--finished)" />
              </g>
            ))}
          </Entry>
        )}
      </ul>
    </details>
  );
}

function Entry({
  text,
  children,
}: {
  readonly text: string;
  readonly children: ReactNode;
}) {
  return (
    <li>
      <svg
        width="30"
        height="24"
        viewBox="-15 -12 30 24"
        fill="none"
        aria-hidden="true"
      >
        {children}
      </svg>
      {text}
    </li>
  );
}
