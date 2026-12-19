import { useStore } from "zustand";
import { t } from "../../i18n/index.ts";
import { changeFlags } from "../canvas/edits.ts";
import type { EditorSession } from "../editor-session.ts";
import { Toggle } from "../Toggle.tsx";

/** Directed, Weighted and the numbering of the graph (spec 3.3, D33, D34). */
export function FlagControls({ session }: { readonly session: EditorSession }) {
  const { directed, weighted, indexBase } = useStore(
    session.store,
    (s) => s.editor.graph,
  );
  // Names have no numbering (D64).
  const names = useStore(session.store, (s) => s.textView.detection.names);
  return (
    <div className="flag-controls">
      <Toggle
        label={t("input.directed")}
        on={directed}
        onChange={(on) => {
          changeFlags(session, { directed: on });
        }}
      />
      <Toggle
        label={t("input.weighted")}
        on={weighted}
        onChange={(on) => {
          changeFlags(session, { weighted: on });
        }}
      />
      <div className="flag-row">
        <span>{t("input.numbering")}</span>
        <div
          className="flag-choice"
          role="group"
          aria-label={t("input.numbering")}
        >
          {([0, 1] as const).map((base) => (
            <button
              key={base}
              type="button"
              className="btn btn-toggle"
              aria-pressed={base === indexBase}
              disabled={names}
              onClick={() => {
                if (base !== indexBase) {
                  changeFlags(session, { indexBase: base });
                }
              }}
            >
              {t(base === 0 ? "input.base0" : "input.base1")}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
