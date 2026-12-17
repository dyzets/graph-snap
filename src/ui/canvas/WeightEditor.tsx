import { useRef, useState } from "react";
import { parseNumber } from "../../core/text-cp/index.ts";
import { t } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";
import type { WeightPill } from "./edge-geometry.ts";
import { changeWeight } from "./edits.ts";
import { toPixel, type Size, type Viewport } from "./viewport.ts";

/** A text field over the weight. Enter or leaving it saves, Escape cancels. */
export function WeightEditor({
  session,
  edge,
  pill,
  viewport,
  size,
}: {
  readonly session: EditorSession;
  readonly edge: number;
  readonly pill: WeightPill;
  readonly viewport: Viewport;
  readonly size: Size;
}) {
  const [text, setText] = useState(pill.text);
  const closed = useRef(false);
  const value = parseNumber(text.trim());
  const { x, y } = toPixel(viewport, size, pill.center);

  const close = (save: boolean) => {
    // Removing the focused field can fire blur once more.
    if (closed.current) return;
    closed.current = true;
    session.view.setState({ editedEdge: undefined });
    if (save && value !== undefined) changeWeight(session, edge, value);
  };

  return (
    <input
      className="weight-editor"
      style={{ left: x, top: y, width: `${String(text.length + 3)}ch` }}
      aria-label={t("canvas.weight")}
      aria-invalid={value === undefined}
      title={value === undefined ? t("canvas.weightInvalid") : undefined}
      inputMode="decimal"
      autoComplete="off"
      autoFocus
      value={text}
      onFocus={(event) => {
        event.currentTarget.select();
      }}
      onChange={(event) => {
        setText(event.currentTarget.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") close(false);
        else if (event.key === "Enter" && value !== undefined) close(true);
      }}
      onBlur={() => {
        close(true);
      }}
    />
  );
}
