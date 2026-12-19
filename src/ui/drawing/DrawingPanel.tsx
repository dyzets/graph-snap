import { type MouseEvent, type ReactNode, useEffect, useRef } from "react";
import { useStore } from "zustand";
import { t } from "../../i18n/index.ts";
import type { Tool } from "../canvas/view-store.ts";
import type { CanvasSession } from "../editor-session.ts";
import "./drawing-panel.css";
import { HUES, isInPalette, SHADES } from "./palette.ts";

/** Colors, and the tools that use them: fill, pen and eraser (D66, D67). */
export function DrawingPanel({
  session,
  drawable,
}: {
  readonly session: CanvasSession;
  /** Not in an import's draft, which only becomes a graph. */
  readonly drawable: boolean;
}) {
  const { store, view } = session;
  const tool = useStore(view, (s) => s.tool);
  const empty = useStore(store, (s) => s.drawing.length === 0);
  const button = (id: Tool, icon: ReactNode) => (
    <ToolButton
      name={t(`drawing.names.${id}`)}
      label={t(`drawing.${id}`)}
      pressed={tool === id}
      onClick={() => {
        view.setState({
          tool: tool === id ? undefined : id,
          selection: undefined,
        });
      }}
    >
      {icon}
    </ToolButton>
  );

  return (
    <div className="drawing-panel" role="group" aria-label={t("drawing.bar")}>
      <div className="drawing-tools">
        {button(
          "fill",
          <>
            <path d="m11 3 8 8-7.6 7.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8Z" />
            <path d="M3 12h15M8 6 5.5 3.5" />
            <path
              d="M21 15.5s-2 2.4-2 3.7a2 2 0 0 0 4 0c0-1.3-2-3.7-2-3.7Z"
              fill="currentColor"
              stroke="none"
            />
          </>,
        )}
        {drawable && (
          <>
            {button(
              "pen",
              <path d="M17 3.5a2.1 2.1 0 0 1 3 3L8 18.5l-4.5 1.5L5 15.5ZM14.5 6l3 3" />,
            )}
            {button(
              "eraser",
              <path d="m12.5 4.5 7 7a1.8 1.8 0 0 1 0 2.6L14 19.5H8.5l-4-4a1.8 1.8 0 0 1 0-2.6L10 4.5a1.8 1.8 0 0 1 2.5 0ZM7.5 8.5l8 8M14 19.5h7" />,
            )}
          </>
        )}
      </div>
      <Palette session={session} />
      {drawable && (
        <button
          type="button"
          className="btn"
          disabled={empty}
          onClick={() => {
            store.getState().setDrawing([], "command.clearDrawing");
          }}
        >
          {t("drawing.clear")}
        </button>
      )}
    </div>
  );
}

/** One group of radio buttons, so that Tab passes the forty colors in one step. */
function Palette({ session: { view } }: { readonly session: CanvasSession }) {
  const ink = useStore(view, (s) => s.ink);
  const custom = ink !== null && !isInPalette(ink);
  const choose = (color: string | null) => {
    view.setState(({ tool }) => ({
      ink: color,
      // A color is picked to be used: without a tool, to color nodes and edges.
      tool: tool === undefined ? "fill" : tool === "eraser" ? "pen" : tool,
      selection: undefined,
    }));
  };
  // After a click the keys go back to the page, such as the arrows to the player.
  const onClick = (event: MouseEvent<HTMLInputElement>) => {
    if (event.detail > 0) event.currentTarget.blur();
  };

  return (
    <div className="palette" role="radiogroup" aria-label={t("drawing.color")}>
      <input
        type="radio"
        name="ink"
        className="palette-color palette-default"
        aria-label={t("drawing.default")}
        title={t("drawing.default")}
        checked={ink === null}
        onChange={() => {
          choose(null);
        }}
        onClick={onClick}
      />
      {SHADES.map((shade) =>
        HUES.map((hue) => {
          const name = t(`drawing.${shade}`, {
            hue: t(`drawing.hues.${hue.name}`),
          });
          const color = hue[shade];
          return (
            <input
              key={color}
              type="radio"
              name="ink"
              className="palette-color"
              style={{ color }}
              aria-label={name}
              title={name}
              checked={ink === color}
              onChange={() => {
                choose(color);
              }}
              onClick={onClick}
            />
          );
        }),
      )}
      <CustomColor color={custom ? ink : undefined} onChange={choose} />
    </div>
  );
}

function CustomColor({
  color,
  onChange,
}: {
  readonly color: string | undefined;
  readonly onChange: (color: string) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const latest = useRef(onChange);
  latest.current = onChange;

  // React's onChange fires on every move inside the picker; only the final color counts.
  useEffect(() => {
    const input = picker.current;
    if (input === null) return;
    const done = () => {
      latest.current(input.value.toUpperCase());
    };
    input.addEventListener("change", done);
    return () => {
      input.removeEventListener("change", done);
    };
  }, []);

  return (
    <label
      className={
        color === undefined
          ? "palette-color palette-custom"
          : "palette-color palette-custom chosen"
      }
      style={color === undefined ? undefined : { color }}
      title={t("drawing.other")}
    >
      <input
        ref={picker}
        type="color"
        defaultValue="#808080"
        aria-label={
          color === undefined
            ? t("drawing.other")
            : t("drawing.otherChosen", { color })
        }
      />
    </label>
  );
}

function ToolButton({
  name,
  label,
  pressed,
  onClick,
  children,
}: {
  readonly name: string;
  /** The name, and how to use the tool. */
  readonly label: string;
  readonly pressed: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="btn btn-toggle"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <svg
        width="18"
        height="18"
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
      {name}
    </button>
  );
}
