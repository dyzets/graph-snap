import {
  type MouseEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { useStore } from "zustand";
import { t } from "../../i18n/index.ts";
import type { Tool } from "../canvas/view-store.ts";
import type { CanvasSession } from "../editor-session.ts";
import "./drawing-bar.css";
import { HUES, isInPalette, SHADES } from "./palette.ts";

/** Colors, and the tools that use them: fill, pen and eraser (D66). */
export function DrawingBar({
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
  const pick = (next: Tool) => {
    view.setState({
      tool: tool === next ? undefined : next,
      selection: undefined,
    });
  };

  return (
    <div className="drawing-bar" role="group" aria-label={t("drawing.bar")}>
      <div className="drawing-bar-row">
        <Palette session={session} />
        <div className="drawing-tools">
          <ToolButton
            label={t("drawing.fill")}
            pressed={tool === "fill"}
            onClick={() => {
              pick("fill");
            }}
          >
            <path d="m11 3 8 8-7.6 7.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8Z" />
            <path d="M3 12h15M8 6 5.5 3.5" />
            <path
              d="M21 15.5s-2 2.4-2 3.7a2 2 0 0 0 4 0c0-1.3-2-3.7-2-3.7Z"
              fill="currentColor"
              stroke="none"
            />
          </ToolButton>
          {drawable && (
            <>
              <ToolButton
                label={t("drawing.pen")}
                pressed={tool === "pen"}
                onClick={() => {
                  pick("pen");
                }}
              >
                <path d="M17 3.5a2.1 2.1 0 0 1 3 3L8 18.5l-4.5 1.5L5 15.5ZM14.5 6l3 3" />
              </ToolButton>
              <ToolButton
                label={t("drawing.eraser")}
                pressed={tool === "eraser"}
                onClick={() => {
                  pick("eraser");
                }}
              >
                <path d="m12.5 4.5 7 7a1.8 1.8 0 0 1 0 2.6L14 19.5H8.5l-4-4a1.8 1.8 0 0 1 0-2.6L10 4.5a1.8 1.8 0 0 1 2.5 0ZM7.5 8.5l8 8M14 19.5h7" />
              </ToolButton>
              <ToolButton
                label={t("drawing.clear")}
                disabled={empty}
                onClick={() => {
                  store.getState().setDrawing([], "command.clearDrawing");
                }}
              >
                <circle cx="12" cy="12" r="9" />
                <path d="m9 9 6 6m0-6-6 6" />
              </ToolButton>
            </>
          )}
          <FullScreenButton />
        </div>
      </div>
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

/** The canvas with its bars on the whole screen; where the browser can do that. */
function FullScreenButton() {
  const [full, setFull] = useState(() => document.fullscreenElement !== null);
  useEffect(() => {
    const update = () => {
      setFull(document.fullscreenElement !== null);
    };
    document.addEventListener("fullscreenchange", update);
    return () => {
      document.removeEventListener("fullscreenchange", update);
    };
  }, []);
  if (!document.fullscreenEnabled) return null;

  return (
    <ToolButton
      className="drawing-full"
      label={t(full ? "drawing.exitFull" : "drawing.full")}
      onClick={(event) => {
        const change = full
          ? document.exitFullscreen()
          : event.currentTarget.closest(".app-canvas")?.requestFullscreen();
        // The browser may refuse, and then nothing changes.
        change?.catch(() => undefined);
      }}
    >
      {full ? (
        <path d="M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5M9 9 4 4m11 5 5-5M9 15l-5 5m11-5 5 5" />
      ) : (
        <path d="M4 9V4h5m6 0h5v5M9 20H4v-5m16 0v5h-5M4 4l5.5 5.5M20 4l-5.5 5.5M4 20l5.5-5.5M20 20l-5.5-5.5" />
      )}
    </ToolButton>
  );
}

function ToolButton({
  className,
  label,
  pressed,
  disabled = false,
  onClick,
  children,
}: {
  readonly className?: string;
  readonly label: string;
  /** For tools that stay on. */
  readonly pressed?: boolean;
  readonly disabled?: boolean;
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={["btn btn-icon btn-toggle", className].join(" ")}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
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
    </button>
  );
}
