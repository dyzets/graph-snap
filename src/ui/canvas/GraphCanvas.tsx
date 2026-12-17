import { memo, useMemo, useRef } from "react";
import { useStore } from "zustand";
import { nodeLabel } from "../../core/node-label.ts";
import { t } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";
import { type EdgeShape, edgeShapes, NODE_RADIUS } from "./edge-geometry.ts";
import "./graph-canvas.css";
import { useCanvasGestures } from "./use-canvas-gestures.ts";
import { useElementSize } from "./use-element-size.ts";
import { viewportOf } from "./view-store.ts";
import { gridBackground, viewportTransform } from "./viewport.ts";

/** Lower right on the circle, where no marker of a run is drawn (D35). */
const PIN_OFFSET = NODE_RADIUS * Math.SQRT1_2;

/** Draws the graph in the store, and lets the user zoom, pan and drag nodes. */
export function GraphCanvas({ session }: { readonly session: EditorSession }) {
  const { graph, layout } = useStore(session.store, (s) => s.editor);
  const view = useStore(session.view);
  const svg = useRef<SVGSVGElement>(null);
  const size = useElementSize(svg);
  const viewport =
    size === undefined ? undefined : viewportOf(view, layout, size);
  const gestures = useCanvasGestures(svg, session);
  const shapes = useMemo(() => edgeShapes(graph, layout), [graph, layout]);

  return (
    <svg
      ref={svg}
      className="graph-canvas"
      role="img"
      style={size && viewport ? gridBackground(viewport, size) : undefined}
      {...gestures}
      aria-label={t("canvas.label", {
        nodes: t("graph.nodes", { count: graph.nodes.size }),
        edges: t("graph.edges", { count: graph.edges.size }),
      })}
    >
      {size && viewport && (
        <g transform={viewportTransform(viewport, size)}>
          {shapes.map((shape) => (
            <EdgeLine
              key={shape.id}
              shape={shape}
              color={graph.edges.get(shape.id)?.color}
            />
          ))}
          {/* Above every line, so that a crossing edge does not strike out a weight. */}
          {shapes.map((shape) => (
            <EdgeWeight key={shape.id} shape={shape} />
          ))}
          {[...graph.nodes.values()].map((node) => {
            const pos = layout.get(node.id);
            return (
              pos !== undefined && (
                <NodeCircle
                  key={node.id}
                  id={node.id}
                  x={pos.x}
                  y={pos.y}
                  label={nodeLabel(graph, node)}
                  color={node.color}
                  pinned={pos.pinned}
                />
              )
            );
          })}
        </g>
      )}
    </svg>
  );
}

const EdgeLine = memo(function EdgeLine({
  shape: { id, line, arrow },
  color,
}: {
  readonly shape: EdgeShape;
  readonly color: string | undefined;
}) {
  return (
    <g className="edge" data-edge={id} style={{ color }}>
      <path className="edge-line" d={line} />
      {arrow !== undefined && <path className="edge-arrow" d={arrow} />}
    </g>
  );
});

const EdgeWeight = memo(function EdgeWeight({
  shape: { id, weight },
}: {
  readonly shape: EdgeShape;
}) {
  if (weight === undefined) return null;
  const { text, center, width, height } = weight;
  return (
    <g
      className="edge-weight"
      data-weight={id}
      transform={`translate(${String(center.x)} ${String(center.y)})`}
    >
      <rect
        x={-width / 2}
        y={-height / 2}
        width={width}
        height={height}
        rx={6}
      />
      <text dy="0.35em">{text}</text>
    </g>
  );
});

const NodeCircle = memo(function NodeCircle({
  id,
  x,
  y,
  label,
  color,
  pinned,
}: {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly color: string | undefined;
  readonly pinned: boolean;
}) {
  return (
    <g
      className="node"
      data-node={id}
      transform={`translate(${String(x)} ${String(y)})`}
    >
      <circle
        className="node-circle"
        r={NODE_RADIUS}
        style={{ stroke: color }}
      />
      <text dy="0.35em">{label}</text>
      {pinned && (
        <circle className="node-pin" cx={PIN_OFFSET} cy={PIN_OFFSET} r={4.5} />
      )}
    </g>
  );
});
