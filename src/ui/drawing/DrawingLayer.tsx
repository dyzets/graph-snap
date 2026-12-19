import { memo } from "react";
import { type Drawing, type Stroke, STROKE_WIDTH } from "../../core/drawing.ts";
import type { Point } from "../../core/place-nodes.ts";

const at = ({ x, y }: Point): string => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** Curves through the middles between the points, which rounds off the corners. */
function strokePath(points: readonly Point[]): string {
  const [first, ...rest] = points;
  if (first === undefined) return "";
  let path = `M${at(first)}`;
  rest.forEach((p, i) => {
    const next = rest[i + 1];
    path +=
      next === undefined
        ? `L${at(p)}`
        : `Q${at(p)} ${at({ x: (p.x + next.x) / 2, y: (p.y + next.y) / 2 })}`;
  });
  // A line of no length still gets its round ends.
  return rest.length === 0 ? `${path}h0` : path;
}

const Line = memo(function Line({
  stroke: { color, points },
}: {
  readonly stroke: Stroke;
}) {
  return (
    <path
      className="stroke"
      d={strokePath(points)}
      strokeWidth={STROKE_WIDTH}
      style={color === null ? undefined : { stroke: color }}
    />
  );
});

/** What was drawn by hand, above the graph (D66). */
export const DrawingLayer = memo(function DrawingLayer({
  drawing,
  erased,
  current,
}: {
  readonly drawing: Drawing;
  /** Touched by the eraser, which is still down. */
  readonly erased: ReadonlySet<Stroke> | undefined;
  readonly current: Stroke | undefined;
}) {
  return (
    <g className="drawing">
      {drawing.map(
        (stroke, i) =>
          erased?.has(stroke) !== true && <Line key={i} stroke={stroke} />,
      )}
      {current && <Line stroke={current} />}
    </g>
  );
});
