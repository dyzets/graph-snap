import { useEffect, useRef } from "react";
import { useStore } from "zustand";
import { t } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";
import { answerLink } from "./links.ts";
import "./share.css";

/** Asks before a link replaces the graph of the user (spec 7.2). */
export function OpenLinkDialog({
  session,
}: {
  readonly session: EditorSession;
}) {
  const linked = useStore(session.view, (s) => s.linkedGraph);
  const dialog = useRef<HTMLDialogElement>(null);
  const open = linked !== undefined;

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      className="open-link"
      aria-labelledby="open-link-heading"
      aria-describedby="open-link-text"
      // Escape keeps the current graph. After an answer there is nothing left to do here.
      onClose={(event) => {
        if (!event.currentTarget.open) answerLink(session, false);
      }}
    >
      <h2 id="open-link-heading">{t("share.replace.heading")}</h2>
      <p id="open-link-text">
        {t("share.replace.text", {
          nodes: t("graph.nodes", { count: linked?.graph.nodes.size ?? 0 }),
          edges: t("graph.edges", { count: linked?.graph.edges.size ?? 0 }),
        })}
      </p>
      <div className="open-link-buttons">
        <button
          type="button"
          className="btn"
          onClick={() => {
            answerLink(session, false);
          }}
        >
          {t("share.replace.keep")}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            answerLink(session, true);
          }}
        >
          {t("share.replace.replace")}
        </button>
      </div>
    </dialog>
  );
}
