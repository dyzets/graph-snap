import { useStore } from "zustand";
import { t, translate } from "../i18n/index.ts";
import "./app.css";
import { CanvasToolbar } from "./canvas/CanvasToolbar.tsx";
import { GraphCanvas } from "./canvas/GraphCanvas.tsx";
import { Legend } from "./canvas/Legend.tsx";
import { StaleBanner } from "./canvas/StaleBanner.tsx";
import { StyleBar } from "./canvas/StyleBar.tsx";
import "./controls.css";
import type { EditorSession } from "./editor-session.ts";
import { ExportDialog } from "./export/ExportDialog.tsx";
import { Header } from "./header/Header.tsx";
import { ShortcutSheet } from "./header/ShortcutSheet.tsx";
import { InputPanel } from "./input/InputPanel.tsx";
import { MOD_KEY } from "./mod-key.ts";
import { AlgorithmPanel } from "./player/AlgorithmPanel.tsx";
import { PlayerBar } from "./player/PlayerBar.tsx";
import { OpenLinkDialog } from "./share/OpenLinkDialog.tsx";
import { useShortcuts } from "./use-shortcuts.ts";

export function App({ session }: { readonly session: EditorSession }) {
  useShortcuts(session);
  const presenting = useStore(session.view, (s) => s.presenting);
  return (
    // Hidden parts stay mounted, so that the text box keeps its state (D50).
    <div className={presenting ? "app presenting" : "app"}>
      <Header session={session} />
      <Notice session={session} />
      <main className="app-main">
        <InputPanel session={session} />
        <section className="app-canvas" aria-label={t("canvas.heading")}>
          <div className="app-canvas-area">
            <GraphCanvas session={session} />
            <p className="canvas-hint">{t("canvas.hint")}</p>
            <CanvasToolbar session={session} />
            <div className="canvas-top">
              <StaleBanner session={session} />
              <StyleBar session={session} />
            </div>
            <Legend session={session} />
          </div>
          <PlayerBar session={session} />
        </section>
        <AlgorithmPanel session={session} />
      </main>
      <Footer session={session} />
      <ShortcutSheet session={session} />
      <OpenLinkDialog session={session} />
      <ExportDialog session={session} />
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
      <span>
        {[
          t("graph.nodes", { count: graph.nodes.size }),
          t("graph.edges", { count: graph.edges.size }),
          t(`autosave.status.${status}`),
        ].join(" · ")}
      </span>
      <span className="app-footer-keys">
        {t("footer.keys", { mod: MOD_KEY })}
      </span>
    </footer>
  );
}
