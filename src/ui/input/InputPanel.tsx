import { lazy, Suspense } from "react";
import { t } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";
import { DetectedLine } from "./DetectedLine.tsx";
import { FlagControls } from "./FlagControls.tsx";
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
      <h2 id="input-heading" className="panel-heading">
        {t("input.heading")}
      </h2>
      <Suspense fallback={<div className="text-box-loading" />}>
        <TextBox session={session} />
      </Suspense>
      <DetectedLine session={session} />
      <FlagControls session={session} />
    </section>
  );
}
