import { useStore } from "zustand";
import { t, translate } from "../i18n/index.ts";
import "./app.css";
import { CanvasToolbar } from "./canvas/CanvasToolbar.tsx";
import { GraphCanvas } from "./canvas/GraphCanvas.tsx";
import "./controls.css";
import type { EditorSession } from "./editor-session.ts";
import { useShortcuts } from "./use-shortcuts.ts";

export function App({ session }: { readonly session: EditorSession }) {
  const { notice } = session;
  useShortcuts(session);
  return (
    <div className="app">
      <header className="app-header">
        <h1>{t("app.title")}</h1>
      </header>
      {notice !== undefined && (
        <p className="app-notice" role="status">
          {translate(notice)}
        </p>
      )}
      <main className="app-canvas">
        <GraphCanvas session={session} />
        <CanvasToolbar session={session} />
      </main>
      <Footer session={session} />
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
