import { t, translate } from "../../i18n/index.ts";
import type { ImporterEntry } from "../../importers/types.ts";
import type { ImportFlow } from "./import-flow.ts";

/** Above the canvas while an import's draft is shown (D53). */
export function DraftBar({
  flow,
  entry,
}: {
  readonly flow: ImportFlow;
  readonly entry: ImporterEntry;
}) {
  return (
    <div
      className="draft-bar"
      role="region"
      aria-label={t("import.draft.heading")}
    >
      <span>
        {t("import.draft.bar", { name: translate({ msg: entry.name }) })}
      </span>
      <button
        type="button"
        className="btn"
        onClick={() => {
          flow.discard();
        }}
      >
        {t("import.draft.discard")}
      </button>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => {
          flow.use();
        }}
      >
        {t("import.draft.use")}
      </button>
    </div>
  );
}
