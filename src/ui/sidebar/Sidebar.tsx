import { type KeyboardEvent, useEffect, useRef } from "react";
import { useStore } from "zustand";
import { t } from "../../i18n/index.ts";
import { DrawingPanel } from "../drawing/DrawingPanel.tsx";
import type { EditorSession } from "../editor-session.ts";
import { AlgorithmPanel } from "../player/AlgorithmPanel.tsx";
import { AppearancePanel } from "./AppearancePanel.tsx";
import "./sidebar.css";
import type { SidebarTab } from "./sidebar-stores.ts";

const TABS: readonly { readonly id: SidebarTab; readonly name: string }[] = [
  { id: "algorithm", name: t("player.heading") },
  { id: "appearance", name: t("appearance.heading") },
  { id: "drawing", name: t("drawing.heading") },
];

/** The right column: running an algorithm, how the canvas looks, and drawing (D61, D62, D67). */
export function Sidebar({ session }: { readonly session: EditorSession }) {
  const { hidden, tab, pick } = useStore(session.sidebar);
  const list = useRef<HTMLDivElement>(null);

  // A tool whose button is out of sight would change clicks on the canvas for no visible
  // reason.
  const drawing = !hidden && tab === "drawing";
  useEffect(() => {
    if (!drawing) session.view.setState({ tool: undefined });
  }, [drawing, session]);

  const onKeyDown = (event: KeyboardEvent) => {
    const now = TABS.findIndex(({ id }) => id === tab);
    const next = {
      ArrowLeft: (now + TABS.length - 1) % TABS.length,
      ArrowRight: (now + 1) % TABS.length,
      Home: 0,
      End: TABS.length - 1,
    }[event.key];
    const chosen = next === undefined ? undefined : TABS[next];
    if (next === undefined || chosen === undefined) return;
    // During a run the page would also take these keys, to change the step.
    event.stopPropagation();
    event.preventDefault();
    pick(chosen.id);
    list.current?.querySelectorAll("button")[next]?.focus();
  };

  return (
    <aside className="sidebar" aria-label={t("sidebar.label")} hidden={hidden}>
      <div
        ref={list}
        className="sidebar-tabs"
        role="tablist"
        aria-label={t("sidebar.label")}
        onKeyDown={onKeyDown}
      >
        {TABS.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`${id}-heading`}
            className="sidebar-tab"
            aria-selected={id === tab}
            aria-controls={`${id}-panel`}
            tabIndex={id === tab ? 0 : -1}
            onClick={() => {
              pick(id);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {TABS.map(({ id }) => (
        <div
          key={id}
          role="tabpanel"
          id={`${id}-panel`}
          aria-labelledby={`${id}-heading`}
          hidden={id !== tab}
        >
          {id === "algorithm" ? (
            <AlgorithmPanel session={session} />
          ) : id === "appearance" ? (
            <AppearancePanel appearance={session.appearance} />
          ) : (
            <DrawingPanel session={session} drawable />
          )}
        </div>
      ))}
    </aside>
  );
}
