import { useEffect, useId, useRef, useState } from "react";
import { useStore } from "zustand";
import { importers } from "../../importers/registry.ts";
import { t, translate } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";

/** Built from the registry alone: adding an importer adds an item (spec 7.4). */
export function ImportMenu({ session }: { readonly session: EditorSession }) {
  const { importFlow } = session;
  const busy = useStore(importFlow.state, (s) => s.stage.kind !== "closed");
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const id = useId();

  const items = () => [
    ...(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? []),
  ];
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !menu.current?.contains(target) &&
        !button.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    addEventListener("pointerdown", outside);
    return () => {
      removeEventListener("pointerdown", outside);
    };
  }, [open]);

  return (
    <div className="import-menu">
      <button
        ref={button}
        type="button"
        className="btn"
        aria-haspopup="menu"
        aria-expanded={open}
        // The menu is only in the page while open, so point at it only then.
        aria-controls={open ? id : undefined}
        disabled={busy}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {t("header.importFrom")}
      </button>
      {open && (
        <ul
          ref={menu}
          id={id}
          role="menu"
          aria-label={t("import.menu")}
          className="import-menu-list"
          onKeyDown={(event) => {
            const list = items();
            const at = list.findIndex(
              (item) => item === document.activeElement,
            );
            const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            if (step !== undefined) {
              event.preventDefault();
              list[(at + step + list.length) % list.length]?.focus();
            } else if (event.key === "Escape" || event.key === "Tab") {
              // Escape here must not also clear the canvas selection.
              event.stopPropagation();
              close(event.key === "Escape");
            }
          }}
        >
          {importers.map((entry) => (
            <li key={entry.id} role="none">
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  close(false);
                  importFlow.choose(entry);
                }}
              >
                {translate({ msg: entry.name })}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
