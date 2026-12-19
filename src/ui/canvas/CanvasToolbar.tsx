import { useStore } from "zustand";
import { setPinned } from "../../core/commands/index.ts";
import { t } from "../../i18n/index.ts";
import type { CanvasSession } from "../editor-session.ts";
import { FullScreenButton } from "./FullScreenButton.tsx";

export function CanvasToolbar({
  session: { store, view, forceLayout },
}: {
  readonly session: CanvasSession;
}) {
  const layout = useStore(store, (s) => s.editor.layout);
  const pins = [...layout.values()].map(({ pinned }) => pinned);
  const pinAll = (pinned: boolean) => {
    const s = store.getState();
    const nodes = s.editor.graph.nodes.keys();
    s.dispatch(setPinned(s.editor, "toolbar", nodes, pinned));
  };

  return (
    <div className="canvas-toolbar">
      <button
        type="button"
        className="btn"
        disabled={pins.every(Boolean)}
        onClick={() => {
          // The view follows the graph again, which keeps it in the middle.
          view.setState({ manual: undefined });
          forceLayout.relayout();
        }}
      >
        {t("canvas.relayout")}
      </button>
      <button
        type="button"
        className="btn"
        disabled={pins.every(Boolean)}
        onClick={() => {
          pinAll(true);
        }}
      >
        {t("canvas.pinAll")}
      </button>
      <button
        type="button"
        className="btn"
        disabled={!pins.some(Boolean)}
        onClick={() => {
          pinAll(false);
        }}
      >
        {t("canvas.unpinAll")}
      </button>
      <button
        type="button"
        className="btn btn-icon"
        aria-label={t("canvas.fit")}
        title={t("canvas.fit")}
        onClick={() => {
          view.setState({ manual: undefined });
        }}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </svg>
      </button>
      <FullScreenButton />
    </div>
  );
}
