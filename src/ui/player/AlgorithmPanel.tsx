import { useStore } from "zustand";
import { categoryName } from "../../algorithms/categories.ts";
import { algorithmGroups } from "../../algorithms/registry.ts";
import { runProblem } from "../../algorithms/requirements.ts";
import type { I18nMessage } from "../../core/i18n-key.ts";
import { nodeLabel } from "../../core/node-label.ts";
import { t, translate } from "../../i18n/index.ts";
import { isOutdated } from "../app-update.ts";
import type { EditorSession } from "../editor-session.ts";
import "./algorithm-panel.css";
import { EdgeKinds } from "./EdgeKinds.tsx";
import { NodeTable } from "./NodeTable.tsx";
import { paramsFor, type Shown } from "./player.ts";
import { RunButton } from "./RunButton.tsx";
import { StepHistory } from "./StepHistory.tsx";
import { useRunState } from "./use-run-state.ts";

/** Pick and run an algorithm, and follow its current step (spec 3.3, 4.4). */
export function AlgorithmPanel({
  session,
}: {
  readonly session: EditorSession;
}) {
  const { store, player } = session;
  const algorithm = useStore(player.state, (s) => s.algorithm);
  const graph = useStore(store, (s) => s.editor.graph);
  const now = useRunState(session);

  return (
    <div className="algorithm-panel">
      <RunControls session={session} />
      <div>
        <StepBox session={session} description={now.description} />
        <StepHistory session={session} />
      </div>

      <section aria-labelledby="pseudocode-heading">
        <h2 id="pseudocode-heading" className="panel-heading">
          {t("player.pseudocode")}
        </h2>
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
          <h2 className="panel-heading">{translate({ msg: name })}</h2>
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
      {now.edgeKinds.size > 0 && (
        <EdgeKinds graph={graph} kinds={now.edgeKinds} />
      )}
    </div>
  );
}

function RunControls({ session }: { readonly session: EditorSession }) {
  const { store, player } = session;
  const { algorithm, params, running, shown } = useStore(player.state);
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
            {algorithmGroups().map(({ category, algorithms }) => (
              <optgroup
                key={category}
                label={translate({ msg: categoryName(category) })}
              >
                {algorithms.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {translate({ msg: name })}
                  </option>
                ))}
              </optgroup>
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
        <div className="run-actions">
          {running === "slow" ? (
            <button type="button" className="btn" onClick={player.cancel}>
              {t("player.cancel")}
            </button>
          ) : (
            <RunButton session={session} />
          )}
          <button
            type="button"
            className="btn"
            disabled={shown.kind === "nothing"}
            onClick={player.clear}
          >
            {t("player.clear")}
          </button>
        </div>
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
  const warnings = shown.kind === "run" ? (shown.result.warnings ?? []) : [];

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
        <p key={warning} className="step-box-note">
          {translate({ msg: warning })}
        </p>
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
      return { msg: isOutdated() ? "app.updated" : "player.failed" };
  }
}
