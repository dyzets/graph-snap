import { type CSSProperties, memo, useMemo, useRef } from "react";
import { useStore } from "zustand";
import { componentName } from "../../core/component-name.ts";
import { nodeLabel } from "../../core/node-label.ts";
import { t } from "../../i18n/index.ts";
import { INITIAL_STATE } from "../../player/state.ts";
import { type Appearance } from "../../share/appearance.ts";
import { DrawingLayer } from "../drawing/DrawingLayer.tsx";
import type { CanvasSession } from "../editor-session.ts";
import { type Doubt, NO_DOUBT } from "../import/import-draft.ts";
import { useRunState } from "../player/use-run-state.ts";
import type { AppearanceStore } from "../sidebar/sidebar-stores.ts";
import { componentStyle } from "./component-colors.ts";
import { type EdgeShape, edgeShapes } from "./edge-geometry.ts";
import "./graph-canvas.css";
import {
  componentOf,
  type EdgeMark,
  edgeMark,
  nodeMarks,
} from "./run-marks.ts";
import { fitLabel, labelColorOn } from "./style-choices.ts";
import { useCanvasGestures } from "./use-canvas-gestures.ts";
import { useElementSize } from "./use-element-size.ts";
import { WeightEditor } from "./WeightEditor.tsx";
import { viewportOf } from "./view-store.ts";
import { gridBackground, viewportTransform } from "./viewport.ts";

/** The size that has to stay smooth (spec 8.1). A jump can change every mark at once. */
const MAX_ANIMATED = 1_200;

/** Draws the graph in the store with the marks of a run, and lets the user edit it (3.2). */
export function GraphCanvas({
  session,
  appearance,
  doubt = NO_DOUBT,
}: {
  readonly session: CanvasSession;
  readonly appearance: AppearanceStore;
  /** In an import's draft: what the importer was not sure of (spec 7.4). */
  readonly doubt?: Doubt;
}) {
  const { graph, layout } = useStore(session.store, (s) => s.editor);
  const drawing = useStore(session.store, (s) => s.drawing);
  const view = useStore(session.view);
  const run = useRunState(session);
  const running = run !== INITIAL_STATE;
  const sizes = useStore(appearance);
  // Only during a run, so that edits show at once.
  const animated =
    running && graph.nodes.size + graph.edges.size <= MAX_ANIMATED;
  const svg = useRef<SVGSVGElement>(null);
  const size = useElementSize(svg);
  const viewport =
    size === undefined ? undefined : viewportOf(view, layout, size);
  const gestures = useCanvasGestures(svg, session);
  const shapes = useMemo(
    () => edgeShapes(graph, layout, sizes),
    [graph, layout, sizes],
  );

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
        className={classes(
          "graph-canvas",
          sizes.dotGrid && "dotted",
          view.tool !== undefined && `tool-${view.tool}`,
          animated && "animated",
        )}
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
            className={classes("graph-drawing", running && "running")}
            // On the drawing itself, so that the copy for a picture has them too (D49).
            style={sizeStyle(sizes)}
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
              const label = nodeLabel(graph, node);
              const { fontSize, extra } = fitLabel(label, sizes);
              return (
                pos !== undefined && (
                  <NodeCircle
                    key={node.id}
                    id={node.id}
                    x={pos.x}
                    y={pos.y}
                    radius={sizes.nodeSize / 2}
                    extra={extra}
                    label={label}
                    labelSize={fontSize}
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
            <DrawingLayer
              drawing={drawing}
              erased={view.erased}
              current={view.stroke}
            />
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

/** Widths that the marks of a run are measured from, for graph-canvas.css. */
function sizeStyle({ nodeBorder, edgeWidth }: Appearance): CSSProperties {
  const style: CSSProperties & Record<`--${string}`, string> = {
    "--node-border": `${String(nodeBorder)}px`,
    "--edge-width": `${String(edgeWidth)}px`,
  };
  return style;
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
      {/* Easier to click than the digits alone. */}
      <rect
        className="edge-weight-hit"
        x={-width / 2}
        y={-height / 2}
        width={width}
        height={height}
      />
      <text dy="0.35em">{text}</text>
    </g>
  );
});

const NodeCircle = memo(function NodeCircle({
  id,
  x,
  y,
  radius,
  extra,
  label,
  labelSize,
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
  readonly radius: number;
  /** How much wider than a circle on each side, for a long label (D64). */
  readonly extra: number;
  readonly label: string;
  /** In px. */
  readonly labelSize: number;
  readonly color: string | undefined;
  readonly marks: string;
  /** Such as the distance found so far. */
  readonly value: string | undefined;
  readonly component: number | undefined;
  readonly pinned: boolean;
  readonly selected: boolean;
  readonly doubtful: boolean;
}) {
  // The fill of a finished node means the same everywhere, so it replaces the user's (D60).
  const fill = marks.includes("run-finished") ? undefined : color;
  // Lower right on the circle, where no marker of a run is drawn (D35).
  const pin = radius * Math.SQRT1_2;
  const shape = { radius, extra };
  return (
    <g
      className={classes(
        "node",
        selected && "selected",
        doubtful && "doubtful",
        marks,
      )}
      data-node={id}
      transform={`translate(${String(x)} ${String(y)})`}
      style={component === undefined ? undefined : componentStyle(component)}
    >
      {selected && <Outline className="node-selection" {...shape} gap={5} />}
      <Outline className="node-circle" {...shape} fill={fill} />
      {marks.includes("run-finished") && (
        <Outline className="node-ring" {...shape} gap={5} />
      )}
      {marks.includes("run-current") && (
        <Outline className="node-halo" {...shape} gap={10} />
      )}
      <text
        className="node-label"
        dy="0.35em"
        style={{
          fontSize: `${String(labelSize)}px`,
          fill: fill && labelColorOn(fill),
        }}
      >
        {label}
      </text>
      {value !== undefined && (
        // A new element for a new value, so that it appears again.
        <text key={value} className="node-value" y={-radius - 16}>
          {value}
        </text>
      )}
      {component !== undefined && (
        <text className="node-value node-component" y={radius + 24}>
          {componentName(component)}
        </text>
      )}
      {pinned && (
        <circle className="node-pin" cx={pin + extra} cy={pin} r={4.5} />
      )}
    </g>
  );
});

/** The shape of a node, or a ring around it: a circle, or a box with round ends. */
function Outline({
  className,
  radius,
  extra,
  gap = 0,
  fill,
}: {
  readonly className: string;
  readonly radius: number;
  readonly extra: number;
  readonly gap?: number;
  readonly fill?: string | undefined;
}) {
  const r = radius + gap;
  if (extra === 0) {
    return <circle className={className} r={r} style={{ fill }} />;
  }
  return (
    <rect
      className={className}
      x={-r - extra}
      y={-r}
      width={2 * (r + extra)}
      height={2 * r}
      rx={r}
      style={{ fill }}
    />
  );
}
