import { useEffect, useState } from "react";
import { t } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";
import { copyLink } from "./links.ts";
import "./share.css";

const CONFIRM_MS = 2_000;

/** Copies a link to the graph, and says so on the button for a moment. */
export function ShareButton({ session }: { readonly session: EditorSession }) {
  const [copied, setCopied] = useState(0);
  useEffect(() => {
    if (copied === 0) return;
    const timer = setTimeout(() => {
      setCopied(0);
    }, CONFIRM_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [copied]);

  return (
    <button
      type="button"
      className="btn btn-primary share-button"
      onClick={() => {
        void copyLink(session).then((done) => {
          // Counts, so that a second click shows it for the full time again.
          if (done) setCopied((count) => count + 1);
        });
      }}
    >
      <span aria-live="polite">
        {t(copied > 0 ? "share.copied" : "share.button")}
      </span>
    </button>
  );
}
