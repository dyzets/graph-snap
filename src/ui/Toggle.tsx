import { useId } from "react";
import { t } from "../i18n/index.ts";

/** An On/Off switch with its label beside it. */
export function Toggle({
  label,
  on,
  onChange,
}: {
  readonly label: string;
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flag-row">
      <span id={id}>{label}</span>
      <button
        type="button"
        className="btn btn-toggle"
        role="switch"
        aria-labelledby={id}
        aria-checked={on}
        onClick={() => {
          onChange(!on);
        }}
      >
        {/* A switch, so On and Off read as its value and the label beside it is its
            name (WCAG 2.5.3). */}
        {t(on ? "input.on" : "input.off")}
      </button>
    </div>
  );
}
