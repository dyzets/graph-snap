import { memo, useMemo, useRef } from "react";
import { useStore } from "zustand";
import { componentName } from "../../core/component-name.ts";
import { nodeLabel } from "../../core/node-label.ts";
import { t } from "../../i18n/index.ts";
import { INITIAL_STATE } from "../../player/state.ts";
import type { CanvasSession } from "../editor-session.ts";
import { type Doubt, NO_DOUBT } from "../import/import-draft.ts";
import { useRunState } from "../player/use-run-state.ts";
import { componentStyle } from "./component-colors.ts";
import { type EdgeShape, edgeShapes, NODE_RADIUS } from "./edge-geometry.ts";
import "./graph-canvas.css";
import {
  componentOf,
  type EdgeMark,
  edgeMark,
  nodeMarks,
} from "./run-marks.ts";
import { FULL_LABEL_SIZE, labelFontSize } from "./style-choices.ts";
import { useCanvasGestures } from "./use-canvas-gestures.ts";
import { useElementSize } from "./use-element-size.ts";
import { WeightEditor } from "./WeightEditor.tsx";
import { viewportOf } from "./view-store.ts";
import { gridBackground, viewportTransform } from "./viewport.ts";

/** Lower right on the circle, where no marker of a run is drawn (D35). */
const PIN_OFFSET = NODE_RADIUS * Math.SQRT1_2;

/** The size that has to stay smooth (spec 8.1). A jump can change every mark at once. */
const MAX_ANIMATED = 1_200;

/** Draws the graph in the store with the marks of a run, and lets the user edit it (3.2). */
export function GraphCanvas({
  session,
  doubt = NO_DOUBT,
}: {
  readonly session: CanvasSession;
  /** In an import's draft: what the importer was not sure of (spec 7.4). */
  readonly doubt?: Doubt;
}) {
  const { graph, layout } = useStore(session.store, (s) => s.editor);
  const view = useStore(session.view);
  const run = useRunState(session);
  // Only during a run, so that edits show at once.
  const animated =
    run !== INITIAL_STATE &&
    graph.nodes.size + graph.edges.size <= MAX_ANIMATED;
  const svg = useRef<SVGSVGElement>(null);
  const size = useElementSize(svg);
  const viewport =
    size === undefined ? undefined : viewportOf(view, layout, size);
  const gestures = useCanvasGestures(svg, session);
  const shapes = useMemo(() => edgeShapes(graph, layout), [graph, layout]);

  const { selection, editedEdge, newEdge } = view;
  const selectedNode = selection?.kind === "node" ? selection.id : undefined;
  const selectedEdge = selection?.kind === "edge" ? selection.id : undefined;
  const editedPill = shapes.find(({ id }) => id === editedEdge)?.weight;
  const newEdgeStart =
    newEdge === undefined ? undefined : layout.get(newEdge.from);

  return (
    <>
      <svg
        ref={svg}
        className={classes("graph-canvas", animated && "animated")}
        role="img"
        style={size && viewport ? gridBackground(viewport, size) : undefined}
        {...gestures}
        aria-label={t("canvas.label", {
          nodes: t("graph.nodes", { count: graph.nodes.size }),
          edges: t("graph.edges", { count: graph.edges.size }),
        })}
      >
        {size && viewport && (
          <g
            className="graph-drawing"
            transform={viewportTransform(viewport, size)}
          >
            {shapes.map((shape) => (
              <EdgeLine
                key={shape.id}
                shape={shape}
                color={graph.edges.get(shape.id)?.color}
                mark={edgeMark(run, shape.id)}
                selected={shape.id === selectedEdge}
                doubtful={doubt.edges.has(shape.id)}
              />
            ))}
            {/* Above every line, so that a crossing edge does not strike out a weight. */}
            {shapes.map((shape) => (
              <EdgeWeight key={shape.id} shape={shape} />
            ))}
            {newEdge && newEdgeStart && (
              <line
                className="new-edge"
                x1={newEdgeStart.x}
                y1={newEdgeStart.y}
                x2={newEdge.to.x}
                y2={newEdge.to.y}
              />
            )}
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
                    marks={nodeMarks(run, node.id)}
                    value={run.labels.get(node.id)}
                    component={componentOf(run, node.id)}
                    pinned={pos.pinned}
                    selected={node.id === selectedNode}
                    doubtful={doubt.nodes.has(node.id)}
                  />
                )
              );
            })}
          </g>
        )}
      </svg>
      {size && viewport && editedEdge !== undefined && editedPill && (
        <WeightEditor
          key={editedEdge}
          session={session}
          edge={editedEdge}
          pill={editedPill}
          viewport={viewport}
          size={size}
        />
      )}
    </>
  );
}

/** Only long labels get a size of their own; the others keep the one of the canvas. */
function labelStyle(label: string): { fontSize: string } | undefined {
  const size = labelFontSize(label);
  return size === FULL_LABEL_SIZE
    ? undefined
    : { fontSize: `${String(size)}px` };
}

const classes = (...names: (string | false)[]): string =>
  names.filter(Boolean).join(" ");

const EdgeLine = memo(function EdgeLine({
  shape: { id, line, arrow },
  color,
  mark,
  selected,
  doubtful,
}: {
  readonly shape: EdgeShape;
  readonly color: string | undefined;
  readonly mark: EdgeMark | undefined;
  readonly selected: boolean;
  readonly doubtful: boolean;
}) {
  return (
    <g
      className={classes(
        "edge",
        selected && "selected",
        doubtful && "doubtful",
        mark !== undefined && `run-${mark}`,
      )}
      data-edge={id}
      // The marks of a run have their own colors, which must mean the same everywhere.
      style={mark === undefined ? { color } : undefined}
    >
      {/* Wider than the line, to be easy to click; shows the selection. */}
      <path className="edge-hit" d={line} />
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
      data-edge={id}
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
  marks,
  value,
  component,
  pinned,
  selected,
  doubtful,
}: {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly color: string | undefined;
  readonly marks: string;
  /** Such as the distance found so far. */
  readonly value: string | undefined;
  readonly component: number | undefined;
  readonly pinned: boolean;
  readonly selected: boolean;
  readonly doubtful: boolean;
}) {
  return (
    <g
      className={classes(
        "node",
        selected && "selected",
        doubtful && "doubtful",
        marks === "" && color !== undefined && "colored",
        marks,
      )}
      data-node={id}
      transform={`translate(${String(x)} ${String(y)})`}
      style={component === undefined ? undefined : componentStyle(component)}
    >
      {selected && <circle className="node-selection" r={NODE_RADIUS + 5} />}
      <circle
        className="node-circle"
        r={NODE_RADIUS}
        style={marks === "" && !doubtful ? { stroke: color } : undefined}
      />
      {marks.includes("run-finished") && (
        <circle className="node-ring" r={NODE_RADIUS + 5} />
      )}
      {marks.includes("run-current") && (
        <circle className="node-halo" r={NODE_RADIUS + 10} />
      )}
      <text className="node-label" dy="0.35em" style={labelStyle(label)}>
        {label}
      </text>
      {value !== undefined && (
        // A new element for a new value, so that it appears again.
        <text key={value} className="node-value" y={-NODE_RADIUS - 16}>
          {value}
        </text>
      )}
      {component !== undefined && (
        <text className="node-value node-component" y={NODE_RADIUS + 24}>
          {componentName(component)}
        </text>
      )}
      {pinned && (
        <circle className="node-pin" cx={PIN_OFFSET} cy={PIN_OFFSET} r={4.5} />
      )}
    </g>
  );
});
