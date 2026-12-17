import { useMemo } from "react";
import { useStore } from "zustand";
import { algorithms } from "../../algorithms/registry.ts";
import { runProblem } from "../../algorithms/requirements.ts";
import type { I18nMessage } from "../../core/i18n-key.ts";
import { nodeLabel } from "../../core/node-label.ts";
import { t, translate } from "../../i18n/index.ts";
import { INITIAL_STATE } from "../../player/state.ts";
import type { EditorSession } from "../editor-session.ts";
import "./algorithm-panel.css";
import { paramsFor, type Shown } from "./player.ts";
import { NodeTable } from "./NodeTable.tsx";

/** Pick and run an algorithm, and follow its current step (spec 3.3, 4.4). */
export function AlgorithmPanel({
  session,
}: {
  readonly session: EditorSession;
}) {
  const { store, player } = session;
  const { algorithm, shown } = useStore(player.state);
  const graph = useStore(store, (s) => s.editor.graph);
  const step = useStore(player.playback, (s) => s.step);
  const timeline = shown.kind === "run" ? shown.timeline : undefined;
  const now = useMemo(
    () => timeline?.stateAt(step) ?? INITIAL_STATE,
    [timeline, step],
  );

  return (
    <aside className="algorithm-panel" aria-labelledby="algorithm-heading">
      <h2 id="algorithm-heading" className="panel-heading">
        {t("player.heading")}
      </h2>
      <RunControls session={session} />
      <StepBox session={session} description={now.description} />

      <section aria-labelledby="pseudocode-heading">
        <h3 id="pseudocode-heading" className="panel-heading">
          {t("player.pseudocode")}
        </h3>
        <ol className="pseudocode">
          {algorithm.pseudocode.map((line, n) => (
            <li key={line} aria-current={n === now.line ? "step" : undefined}>
              <span className="pseudocode-text">
                {translate({ msg: line })}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {[...now.structures].map(([name, items]) => (
        <section key={name} aria-label={translate({ msg: name })}>
          <h3 className="panel-heading">{translate({ msg: name })}</h3>
          {items.length === 0 ? (
            <p className="structure structure-empty">{t("player.empty")}</p>
          ) : (
            <ol className="structure">
              {items.map((item, i) => (
                // Items may repeat, and only their place tells them apart.
                <li key={i}>{item}</li>
              ))}
            </ol>
          )}
        </section>
      ))}

      {now.tables.size > 0 && <NodeTable graph={graph} now={now} />}
    </aside>
  );
}

function RunControls({ session }: { readonly session: EditorSession }) {
  const { store, player, textSync } = session;
  const { algorithm, params, running } = useStore(player.state);
  const graph = useStore(store, (s) => s.editor.graph);
  const problem = runProblem(graph, algorithm);
  const values = paramsFor(algorithm, graph, params);

  return (
    <>
      <div className="run-controls">
        <label className="run-algorithm">
          {t("player.algorithm")}
          <select
            className="select"
            value={algorithm.id}
            onChange={(event) => {
              player.pickAlgorithm(event.currentTarget.value);
            }}
          >
            {algorithms.map(({ id, name }) => (
              <option key={id} value={id}>
                {translate({ msg: name })}
              </option>
            ))}
          </select>
        </label>
        {algorithm.params.map(({ key, name, optional = false }) => (
          <label key={key}>
            {translate({ msg: name })}
            <select
              className="select"
              value={values[key] ?? ""}
              disabled={graph.nodes.size === 0}
              onChange={(event) => {
                const { value } = event.currentTarget;
                player.pickParam(key, value === "" ? undefined : Number(value));
              }}
            >
              {optional && <option value="">{t("player.none")}</option>}
              {[...graph.nodes.values()].map((node) => (
                <option key={node.id} value={node.id}>
                  {nodeLabel(graph, node)}
                </option>
              ))}
            </select>
          </label>
        ))}
        {running === "slow" ? (
          <button type="button" className="btn" onClick={player.cancel}>
            {t("player.cancel")}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            disabled={problem !== undefined}
            onClick={() => {
              textSync.flush();
              void player.run();
            }}
          >
            {t("player.run")}
          </button>
        )}
      </div>
      {problem !== undefined && (
        <p className="run-problem">{translate({ msg: problem })}</p>
      )}
    </>
  );
}

/** The current step in words, or what to do when there is none. */
function StepBox({
  session: { player },
  description,
}: {
  readonly session: EditorSession;
  readonly description: I18nMessage | undefined;
}) {
  const shown = useStore(player.state, (s) => s.shown);
  const { step, steps, playing } = useStore(player.playback);
  const warnings =
    shown.kind === "run" && step >= steps - 1
      ? (shown.result.warnings ?? [])
      : [];

  return (
    <div
      className={
        shown.kind === "stale" ? "step-box step-box-stale" : "step-box"
      }
      role="group"
      aria-label={t("player.slider")}
      // While playing, a screen reader could not keep up.
      aria-live={playing ? "off" : "polite"}
    >
      {shown.kind === "run" && (
        <p className="step-box-count">
          {shown.timeline === undefined
            ? t("player.result")
            : t("player.stepOf", { step: step + 1, steps })}
        </p>
      )}
      <p>{translate(description ?? withoutSteps(shown))}</p>
      {shown.kind === "run" && shown.timeline === undefined && (
        <p>{t("player.truncated")}</p>
      )}
      {warnings.map((warning) => (
        <p key={warning}>{translate({ msg: warning })}</p>
      ))}
    </div>
  );
}

function withoutSteps(shown: Shown): I18nMessage {
  switch (shown.kind) {
    case "nothing":
      return { msg: "player.intro" };
    case "run":
      return shown.result.summary;
    case "stale":
      return { msg: "player.stale" };
    case "failed":
      return { msg: "player.failed" };
  }
}
