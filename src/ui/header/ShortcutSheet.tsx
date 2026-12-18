import { useEffect, useRef } from "react";
import { useStore } from "zustand";
import { t } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";
import { MOD_KEY } from "../mod-key.ts";
import "./shortcut-sheet.css";

/** Every mouse and keyboard action of spec 3.2 and 4.4. */
const rows = () => [
  [t("shortcuts.dragNode"), t("shortcuts.moveNode")],
  [t("shortcuts.clickNode"), t("shortcuts.pinNode")],
  [t("shortcuts.doubleBackground"), t("shortcuts.addNode")],
  [t("shortcuts.shiftDrag"), t("shortcuts.addEdge")],
  [t("shortcuts.doubleEdge"), t("shortcuts.editWeight")],
  [t("shortcuts.doubleNode"), t("shortcuts.editLabel")],
  [t("shortcuts.clickDelete"), t("shortcuts.delete")],
  [t("shortcuts.wheel"), t("shortcuts.zoom")],
  [t("shortcuts.dragBackground"), t("shortcuts.pan")],
  ["F", t("shortcuts.fit")],
  ["Esc", t("shortcuts.escape")],
  [`${MOD_KEY}+Z`, t("shortcuts.undo")],
  [`${MOD_KEY}+Shift+Z`, t("shortcuts.redo")],
  ["← →", t("shortcuts.step")],
  [t("shortcuts.space"), t("shortcuts.play")],
  ["Home, End", t("shortcuts.ends")],
  ["?", t("shortcuts.sheet")],
];

export function ShortcutSheet({
  session: { view },
}: {
  readonly session: EditorSession;
}) {
  const open = useStore(view, (s) => s.shortcutsOpen);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  const close = () => {
    view.setState({ shortcutsOpen: false });
  };
  return (
    <dialog
      ref={dialog}
      className="shortcut-sheet"
      aria-labelledby="shortcuts-heading"
      // Also fires when Escape closes the dialog. It comes a moment late, when the sheet may
      // have been opened again.
      onClose={(event) => {
        if (!event.currentTarget.open) close();
      }}
      onClick={(event) => {
        // The content fills the dialog, so only the backdrop hits the dialog itself.
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="shortcut-sheet-content">
        <div className="shortcut-sheet-top">
          <h2 id="shortcuts-heading">{t("shortcuts.heading")}</h2>
          <button type="button" className="btn" onClick={close}>
            {t("shortcuts.close")}
          </button>
        </div>
        <dl>
          {rows().map(([action, result]) => (
            <div key={action} className="shortcut-row">
              <dt>{action}</dt>
              <dd>{result}</dd>
            </div>
          ))}
        </dl>
      </div>
    </dialog>
  );
}
