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
import { DrawingBar } from "./drawing/DrawingBar.tsx";
import { ExportDialog } from "./export/ExportDialog.tsx";
import { Header } from "./header/Header.tsx";
import { DraftBar } from "./import/DraftBar.tsx";
import type { ImportDraft } from "./import/import-draft.ts";
import { ImportDialog } from "./import/ImportDialog.tsx";
import { ImportPanel } from "./import/ImportPanel.tsx";
import { ShortcutSheet } from "./header/ShortcutSheet.tsx";
import { InputPanel } from "./input/InputPanel.tsx";
import { MOD_KEY } from "./mod-key.ts";
import { PlayerBar } from "./player/PlayerBar.tsx";
import { OpenLinkDialog } from "./share/OpenLinkDialog.tsx";
import { Sidebar } from "./sidebar/Sidebar.tsx";
import type { AppearanceStore } from "./sidebar/sidebar-stores.ts";
import { useShortcuts } from "./use-shortcuts.ts";

const REPORT_URL = "https://github.com/dyzets/graph-snap/issues/new";

export function App({ session }: { readonly session: EditorSession }) {
  useShortcuts(session);
  const presenting = useStore(session.view, (s) => s.presenting);
  const stage = useStore(session.importFlow.state, (s) => s.stage);
  // An import's draft takes the canvas until it is used or discarded (D53).
  const draft = stage.kind === "draft" ? stage : undefined;
  const canvas = draft?.draft.session ?? session;
  const canvasKey = draft === undefined ? "open" : "draft";
  return (
    // Hidden parts stay mounted, so that the text box keeps its state (D50).
    <div className={presenting ? "app presenting" : "app"}>
      <Header session={session} />
      <Notice session={session} />
      <main className="app-main">
        <InputPanel session={session} inert={draft !== undefined} />
        <section className="app-canvas" aria-label={t("canvas.heading")}>
          <DrawingBar
            key={`drawing-${canvasKey}`}
            session={canvas}
            drawable={draft === undefined}
          />
          <div className="app-canvas-area">
            {draft === undefined ? (
              <GraphCanvas
                key="canvas-open"
                session={session}
                appearance={session.appearance}
              />
            ) : (
              <DraftCanvas
                key="canvas-draft"
                draft={draft.draft}
                appearance={session.appearance}
              />
            )}
            <p className="canvas-hint">{t("canvas.hint")}</p>
            <CanvasToolbar key={`toolbar-${canvasKey}`} session={canvas} />
            <div className="canvas-top">
              {draft === undefined ? (
                <StaleBanner session={session} />
              ) : (
                <DraftBar flow={session.importFlow} entry={draft.entry} />
              )}
            </div>
            <StyleBar key={`style-${canvasKey}`} session={canvas} />
            <Legend session={canvas} />
          </div>
          {draft === undefined && <PlayerBar session={session} />}
        </section>
        {draft === undefined ? (
          <Sidebar session={session} />
        ) : (
          <ImportPanel draft={draft.draft} />
        )}
      </main>
      <Footer session={session} />
      <ShortcutSheet session={session} />
      <OpenLinkDialog session={session} />
      <ExportDialog session={session} />
      <ImportDialog session={session} />
    </div>
  );
}

/** The draft's canvas, with its marks kept up to date as it is edited. */
function DraftCanvas({
  draft,
  appearance,
}: {
  readonly draft: ImportDraft;
  readonly appearance: AppearanceStore;
}) {
  const doubt = useStore(draft.marks, (s) => s.doubt);
  return (
    <GraphCanvas
      session={draft.session}
      appearance={appearance}
      doubt={doubt}
    />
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
      <span className="app-footer-end">
        <span className="app-footer-keys">
          {t("footer.keys", { mod: MOD_KEY })}
        </span>
        {/* GitHub learns nothing about the page, and the graph stays open. */}
        <a href={REPORT_URL} target="_blank" rel="noopener noreferrer">
          {t("footer.report")}
        </a>
      </span>
    </footer>
  );
}
