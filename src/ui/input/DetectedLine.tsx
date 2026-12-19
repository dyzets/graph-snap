import { Fragment } from "react";
import { useStore } from "zustand";
import type { GraphFlags } from "../../core/commands/index.ts";
import type { HeaderStyle } from "../../core/text-cp/index.ts";
import { t } from "../../i18n/index.ts";
import { changeFlags } from "../canvas/edits.ts";
import type { EditorSession } from "../editor-session.ts";

const HEADERS: readonly HeaderStyle[] = ["n-m", "n", "none"];

/** How the text was read; every item can be changed (spec 3.1, D34). */
export function DetectedLine({
  session,
}: {
  readonly session: Pick<EditorSession, "store" | "view" | "textSync">;
}) {
  const { detection, overrides } = useStore(session.store, (s) => s.textView);
  const directed = useStore(session.store, (s) => s.editor.graph.directed);
  const { header, weighted, indexBase, names = false } = detection;

  const items: readonly {
    readonly now: string;
    readonly other: string;
    readonly flags: Partial<GraphFlags>;
  }[] = [
    // Names have no numbering.
    ...(names
      ? []
      : [
          {
            now: t(indexBase === 0 ? "detected.base0" : "detected.base1"),
            other: t(indexBase === 0 ? "detected.base1" : "detected.base0"),
            flags: { indexBase: indexBase === 0 ? 1 : 0 } as const,
          },
        ]),
    {
      now: t(weighted ? "detected.weighted" : "detected.unweighted"),
      other: t(weighted ? "detected.unweighted" : "detected.weighted"),
      flags: { weighted: !weighted },
    },
    {
      now: t(directed ? "detected.directed" : "detected.undirected"),
      other: t(directed ? "detected.undirected" : "detected.directed"),
      flags: { directed: !directed },
    },
  ];

  return (
    <div
      className="detected-line"
      role="group"
      aria-labelledby="detected-heading"
    >
      <span id="detected-heading" className="detected-heading">
        {t("detected.heading")}
      </span>{" "}
      <select
        className="detected-item"
        aria-label={t("detected.header")}
        value={overrides.header ?? "auto"}
        onChange={(event) => {
          const { value } = event.currentTarget;
          session.textSync.flush();
          session.store
            .getState()
            .setHeader(HEADERS.find((style) => style === value));
        }}
      >
        <option value="auto">
          {t("detected.auto", { value: t(`detected.headers.${header}`) })}
        </option>
        {HEADERS.map((style) => (
          <option key={style} value={style}>
            {t(`detected.headers.${style}`)}
          </option>
        ))}
      </select>
      {" · "}
      <button
        type="button"
        className="detected-item"
        title={t("detected.switch", {
          value: t(names ? "detected.numbers" : "detected.names"),
        })}
        onClick={() => {
          session.textSync.flush();
          session.store.getState().setNames(!names);
        }}
      >
        {t(names ? "detected.names" : "detected.numbers")}
      </button>
      {items.map(({ now, other, flags }) => (
        <Fragment key={Object.keys(flags).join()}>
          {" · "}
          <button
            type="button"
            className="detected-item"
            title={t("detected.switch", { value: other })}
            onClick={() => {
              changeFlags(session, flags);
            }}
          >
            {now}
          </button>
        </Fragment>
      ))}
    </div>
  );
}
