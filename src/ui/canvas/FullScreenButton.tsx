import { useEffect, useState } from "react";
import { t } from "../../i18n/index.ts";

/**
 * The canvas and the player on the whole screen; only where the browser can do that. It
 * sits on the canvas, because nothing else is left to press in full screen (D67).
 */
export function FullScreenButton() {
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

  const label = t(full ? "canvas.exitFull" : "canvas.full");
  return (
    <button
      type="button"
      className="btn btn-icon"
      aria-label={label}
      title={label}
      onClick={(event) => {
        const change = full
          ? document.exitFullscreen()
          : event.currentTarget.closest(".app-canvas")?.requestFullscreen();
        // The browser may refuse, and then nothing changes.
        change?.catch(() => undefined);
      }}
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
        {full ? (
          <path d="M20 10h-6V4M4 14h6v6M14 10l7-7M10 14l-7 7" />
        ) : (
          <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
        )}
      </svg>
    </button>
  );
}
