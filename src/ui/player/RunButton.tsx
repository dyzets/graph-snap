import { useStore } from "zustand";
import { runProblem } from "../../algorithms/requirements.ts";
import { t } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";

export function RunButton({
  session: { store, player, textSync },
}: {
  readonly session: EditorSession;
}) {
  const algorithm = useStore(player.state, (s) => s.algorithm);
  const graph = useStore(store, (s) => s.editor.graph);
  return (
    <button
      type="button"
      className="btn btn-primary"
      disabled={runProblem(graph, algorithm) !== undefined}
      onClick={() => {
        textSync.flush();
        void player.run();
      }}
    >
      {t("player.run")}
    </button>
  );
}
