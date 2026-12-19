import type { ReactNode } from "react";
import { useStore } from "zustand";
import { t, translate } from "../../i18n/index.ts";
import {
  canRedo,
  canUndo,
  type EditorStoreState,
} from "../../store/editor-store.ts";
import type { EditorSession } from "../editor-session.ts";
import { ImportMenu } from "../import/ImportMenu.tsx";
import { MOD_KEY } from "../mod-key.ts";
import { REPO_URL } from "../repo-url.ts";
import { setPresenting } from "../canvas/view-store.ts";
import { ShareButton } from "../share/ShareButton.tsx";
import "./header.css";

export function Header({ session }: { readonly session: EditorSession }) {
  const { view, theme } = session;
  // Undo and redo act on an import's draft while it is shown (D53).
  const draft = useStore(session.importFlow.state, (s) =>
    s.stage.kind === "draft" ? s.stage.draft.session : undefined,
  );
  const store = draft?.store ?? session.store;
  const undoLabel = useStore(store, labelToUndo);
  const redoLabel = useStore(store, (s) => s.future.at(-1)?.command.label);
  const undo = () => {
    if (draft === undefined) session.undo();
    else store.getState().undo();
  };
  const redo = () => {
    if (draft === undefined) session.redo();
    else store.getState().redo();
  };
  const { shown, toggle } = useStore(theme);
  const presenting = useStore(view, (s) => s.presenting);
  const sidebar = useStore(session.sidebar);

  return (
    <header className="header">
      <Logo />
      <h1>{t("app.title")}</h1>
      <div className="header-group header-editing">
        <IconButton
          label={t("header.undo", { key: `${MOD_KEY}+Z` })}
          detail={undoLabel}
          disabled={!useStore(store, canUndo)}
          onClick={undo}
        >
          <path d="M9 14 4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
        </IconButton>
        <IconButton
          label={t("header.redo", { key: `${MOD_KEY}+Shift+Z` })}
          detail={redoLabel}
          disabled={!useStore(store, canRedo)}
          onClick={redo}
        >
          <path d="m15 14 5-5-5-5" />
          <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
        </IconButton>
      </div>
      <div className="header-group header-end">
        <span className="header-editing">
          <ImportMenu session={session} />
        </span>
        <button
          type="button"
          className="btn header-editing"
          aria-haspopup="dialog"
          // It would export the open graph, not the draft on the canvas.
          disabled={draft !== undefined}
          onClick={() => {
            view.setState({ exportOpen: true });
          }}
        >
          {t("header.export")}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setPresenting(view, !presenting);
          }}
        >
          {t(presenting ? "header.exitPresentation" : "header.present")}
        </button>
        <IconButton
          label={t(shown === "dark" ? "header.toLight" : "header.toDark")}
          onClick={toggle}
        >
          {shown === "dark" ? (
            <>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </>
          ) : (
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
          )}
        </IconButton>
        <IconButton
          className="header-editing"
          label={t("header.shortcuts")}
          onClick={() => {
            view.setState({ shortcutsOpen: true });
          }}
        >
          <path d="M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 18v.01" />
        </IconButton>
        {/* A new tab, so that the graph stays open. */}
        <a
          className="btn btn-icon header-editing"
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t("header.github")}
          title={t("header.github")}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 16 16"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
          </svg>
        </a>
        <span className="header-editing" inert={draft !== undefined}>
          <ShareButton session={session} />
        </span>
        <IconButton
          label={t(sidebar.hidden ? "sidebar.show" : "sidebar.hide")}
          // A draft has a panel of its own there, which is always shown (D61).
          disabled={draft !== undefined}
          onClick={sidebar.toggle}
        >
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M15 4v16" />
          {!sidebar.hidden && (
            <path d="M15 5h5v14h-5z" fill="currentColor" stroke="none" />
          )}
        </IconButton>
      </div>
    </header>
  );
}

/** Text over the size limit is taken back before anything in the history (D34). */
const labelToUndo = (s: EditorStoreState): string | undefined =>
  s.textView === s.committedView
    ? s.past.at(-1)?.command.label
    : "command.editText";

function IconButton({
  className,
  label,
  detail,
  disabled = false,
  onClick,
  children,
}: {
  readonly className?: string;
  readonly label: string;
  /** An i18n key for the tooltip: what will be undone or redone (spec 6.3). */
  readonly detail?: string | undefined;
  readonly disabled?: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={
        className === undefined ? "btn btn-icon" : `btn btn-icon ${className}`
      }
      aria-label={label}
      title={
        detail === undefined ? label : `${label}: ${translate({ msg: detail })}`
      }
      disabled={disabled}
      onClick={onClick}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {children}
      </svg>
    </button>
  );
}

function Logo() {
  return (
    <svg
      className="header-logo"
      width="26"
      height="26"
      viewBox="0 0 26 26"
      strokeWidth="2.2"
      aria-hidden="true"
    >
      <path d="M6 19 13 6" stroke="var(--blue)" />
      <path d="m13 6 8 11" stroke="var(--text)" />
      <path d="m6 19 15-2" stroke="var(--edge)" strokeDasharray="2 3" />
      <circle cx="6" cy="19" r="4" fill="var(--blue)" />
      <g fill="var(--panel)" strokeWidth="2">
        <circle cx="13" cy="6" r="4" stroke="var(--text)" />
        <circle cx="21" cy="17" r="4" stroke="var(--orange)" />
      </g>
    </svg>
  );
}
