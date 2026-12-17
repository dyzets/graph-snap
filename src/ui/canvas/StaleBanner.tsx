import { useStore } from "zustand";
import { t } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";
import { RunButton } from "../player/RunButton.tsx";

/** After an edit the marks are gone; says why (D25). The panel tells screen readers. */
export function StaleBanner({ session }: { readonly session: EditorSession }) {
  const stale = useStore(session.player.state, (s) => s.shown.kind === "stale");
  if (!stale) return null;
  return (
    <div className="stale-banner">
      {t("player.stale")}
      <RunButton session={session} />
    </div>
  );
}
