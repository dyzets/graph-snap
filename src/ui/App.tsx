import { useStore } from "zustand";
import { t, translate } from "../i18n/index.ts";
import "./app.css";
import { CanvasToolbar } from "./canvas/CanvasToolbar.tsx";
import { GraphCanvas } from "./canvas/GraphCanvas.tsx";
import "./controls.css";
import type { EditorSession } from "./editor-session.ts";
import { InputPanel } from "./input/InputPanel.tsx";
import { useShortcuts } from "./use-shortcuts.ts";

export function App({ session }: { readonly session: EditorSession }) {
  useShortcuts(session);
  return (
    <div className="app">
      <header className="app-header">
        <h1>{t("app.title")}</h1>
      </header>
      <Notice session={session} />
      <main className="app-main">
        <InputPanel session={session} />
        <section className="app-canvas" aria-label={t("canvas.heading")}>
          <GraphCanvas session={session} />
          <p className="canvas-hint">{t("canvas.hint")}</p>
          <CanvasToolbar session={session} />
        </section>
      </main>
      <Footer session={session} />
    </div>
  );
}

function Notice({ session: { view } }: { readonly session: EditorSession }) {
  const notice = useStore(view, (s) => s.notice);
  if (notice === undefined) return null;
  return (
    <div className="app-notice">
      <p role="status">{translate(notice)}</p>
      <button
        type="button"
        className="btn"
        onClick={() => {
          view.setState({ notice: undefined });
        }}
      >
        {t("app.dismiss")}
      </button>
    </div>
  );
}

function Footer({
  session: { store, autosave },
}: {
  readonly session: EditorSession;
}) {
  const graph = useStore(store, (s) => s.editor.graph);
  const status = useStore(autosave.status);
  return (
    <footer className="app-footer">
      {[
        t("graph.nodes", { count: graph.nodes.size }),
        t("graph.edges", { count: graph.edges.size }),
        t(`autosave.status.${status}`),
      ].join(" · ")}
    </footer>
  );
}
