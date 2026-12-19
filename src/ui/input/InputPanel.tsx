import { lazy, Suspense } from "react";
import { useStore } from "zustand";
import { t } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";
import { DetectedLine } from "./DetectedLine.tsx";
import { FlagControls } from "./FlagControls.tsx";
import { clearGraph } from "./new-graph.ts";
import "./input-panel.css";

// CodeMirror is by far the largest library; the graph can show before it has loaded.
const TextBox = lazy(() => import("./TextBox.tsx"));

export function InputPanel({
  session,
  inert = false,
}: {
  readonly session: EditorSession;
  /** While an import's draft is shown, the text box still holds the open graph (D53). */
  readonly inert?: boolean;
}) {
  return (
    <section
      className="input-panel"
      aria-labelledby="input-heading"
      inert={inert}
    >
      <div className="input-top">
        <h2 id="input-heading" className="panel-heading">
          {t("input.heading")}
        </h2>
        <button
          type="button"
          className="btn"
          aria-haspopup="dialog"
          title={t("random.heading")}
          onClick={() => {
            session.view.setState({ randomOpen: true });
          }}
        >
          {t("input.random")}
        </button>
        <ClearButton session={session} />
      </div>
      <Suspense fallback={<div className="text-box-loading" />}>
        <TextBox session={session} />
      </Suspense>
      <DetectedLine session={session} />
      <FlagControls session={session} />
    </section>
  );
}

function ClearButton({ session }: { readonly session: EditorSession }) {
  // Text with errors only gives no nodes, but can be cleared.
  const empty = useStore(
    session.store,
    (s) => s.editor.graph.nodes.size === 0 && s.textView.text === "",
  );
  return (
    <button
      type="button"
      className="btn"
      aria-label={t("input.clearGraph")}
      title={t("input.clearGraph")}
      disabled={empty}
      onClick={() => {
        clearGraph(session);
      }}
    >
      {t("input.clear")}
    </button>
  );
}
