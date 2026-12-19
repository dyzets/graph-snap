import { useStore } from "zustand";
import { t } from "../../i18n/index.ts";
import {
  APPEARANCE_RANGES,
  DEFAULT_APPEARANCE,
  isDefaultAppearance,
  type SizeKey,
} from "../../share/appearance.ts";
import { Toggle } from "../Toggle.tsx";
import type { AppearanceStore } from "./sidebar-stores.ts";

const GROUPS = [
  { heading: "nodes", sizes: ["nodeSize", "nodeBorder", "labelSize"] },
  { heading: "edges", sizes: ["edgeWidth"] },
] as const satisfies readonly {
  heading: string;
  sizes: readonly SizeKey[];
}[];

/** The look of the whole drawing; colors belong to single nodes and edges (D51, D62). */
export function AppearancePanel({
  appearance,
}: {
  readonly appearance: AppearanceStore;
}) {
  const now = useStore(appearance);
  return (
    <div className="appearance-panel">
      {GROUPS.map(({ heading, sizes }) => (
        <section key={heading} aria-labelledby={`appearance-${heading}`}>
          <h2 id={`appearance-${heading}`} className="panel-heading">
            {t(`appearance.${heading}`)}
          </h2>
          {sizes.map((key) => (
            <label key={key} className="appearance-size">
              <span>{t(`appearance.${key}`)}</span>
              <span className="appearance-value">
                {t("appearance.px", { value: now[key] })}
              </span>
              <input
                type="range"
                {...APPEARANCE_RANGES[key]}
                value={now[key]}
                aria-label={t(`appearance.${key}`)}
                aria-valuetext={t("appearance.px", { value: now[key] })}
                onChange={(event) => {
                  appearance.setState({
                    [key]: event.currentTarget.valueAsNumber,
                  });
                }}
              />
            </label>
          ))}
        </section>
      ))}
      <section aria-labelledby="appearance-canvas">
        <h2 id="appearance-canvas" className="panel-heading">
          {t("appearance.canvas")}
        </h2>
        <Toggle
          label={t("appearance.dotGrid")}
          on={now.dotGrid}
          onChange={(dotGrid) => {
            appearance.setState({ dotGrid });
          }}
        />
      </section>
      <button
        type="button"
        className="btn"
        disabled={isDefaultAppearance(now)}
        onClick={() => {
          appearance.setState(DEFAULT_APPEARANCE);
        }}
      >
        {t("appearance.reset")}
      </button>
      <p className="appearance-note">{t("appearance.note")}</p>
    </div>
  );
}
