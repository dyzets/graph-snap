import { lazy, Suspense } from "react";
import { t } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";
import { DetectedLine } from "./DetectedLine.tsx";
import { FlagControls } from "./FlagControls.tsx";
import "./input-panel.css";

// CodeMirror is by far the largest library; the graph can show before it has loaded.
const TextBox = lazy(() => import("./TextBox.tsx"));

export function InputPanel({ session }: { readonly session: EditorSession }) {
  return (
    <section className="input-panel" aria-labelledby="input-heading">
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
