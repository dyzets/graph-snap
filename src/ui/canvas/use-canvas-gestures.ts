import {
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { moveNodes } from "../../core/commands/index.ts";
import { simplify, touches } from "../../core/drawing.ts";
import type { EditorState } from "../../core/graph.ts";
import type { Point } from "../../core/place-nodes.ts";
import type { CanvasSession } from "../editor-session.ts";
import { addNodeAt, connect, paint, togglePin } from "./edits.ts";
import { type Selection, viewportOf } from "./view-store.ts";
import { panBy, toGraphPoint, zoomAt } from "./viewport.ts";

/** A press that moves less than this is a click, which pins a node instead of moving it. */
const DRAG_THRESHOLD = 4;

/** In pixels, as large as its pointer. */
const ERASER_RADIUS = 8;
/** How far, in pixels, a drawn line may be from where the pointer went. */
const STROKE_TOLERANCE = 0.5;

interface Press {
  readonly pointerId: number;
  readonly kind: "pan" | "move-node" | "draw-edge" | "pen" | "eraser";
  /** What was pressed; a click selects it, and pins or unpins a node. */
  readonly target: Selection | undefined;
  /** The state when the press began; undoing a drag goes back to its positions. */
  readonly before: EditorState;
  /** From the pointer to the node's center, so the node does not jump to the pointer. */
  readonly grip: Point;
  last: Point;
  dragging: boolean;
}

const plus = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });

/**
 * The mouse and touch actions of spec 3.2. Wheel: zoom. Drag: pan, or move a node.
 * Shift-drag from a node: add an edge. Click: select, and pin or unpin a node.
 * Double-click: add a node or edit a weight. The tools of D66 take the press for themselves:
 * the pen and the eraser all of it, fill only the click.
 */
export function useCanvasGestures(
  svg: RefObject<SVGSVGElement | null>,
  session: CanvasSession,
) {
  const press = useRef<Press>(undefined);
  const lastPointer = useRef("mouse");

  useEffect(() => {
    const element = svg.current;
    if (element === null) return;
    const onWheel = (event: WheelEvent) => {
      // The page must not scroll, nor zoom when a trackpad pinch arrives as Ctrl+wheel.
      event.preventDefault();
      const { size, pixel, viewport } = locate(session, element, event);
      session.view.setState({
        manual: zoomAt(viewport, size, pixel, wheelFactor(event)),
      });
    };
    // React's onWheel is passive and could not prevent the default.
    element.addEventListener("wheel", onWheel, { passive: false });
    // React does not have this event. Safari selects the box around the canvas even though
    // the canvas cannot be selected (see user-select in graph-canvas.css).
    const prevent = (event: Event) => {
      event.preventDefault();
    };
    element.addEventListener("selectstart", prevent);
    // With the whole page selected (Ctrl+A), a press here would drag the selection away.
    element.addEventListener("dragstart", prevent);
    return () => {
      element.removeEventListener("wheel", onWheel);
      element.removeEventListener("selectstart", prevent);
      element.removeEventListener("dragstart", prevent);
    };
  }, [svg, session]);

  return useMemo(() => {
    const { store, view, forceLayout } = session;

    const abort = () => {
      press.current = undefined;
      view.setState({ newEdge: undefined });
      forceLayout.endDrag();
    };

    /** One step of the pen or the eraser, also between two events of a fast pointer. */
    const draw = (active: Press, at: ReturnType<typeof locate>) => {
      const { stroke, erased, ink } = view.getState();
      if (active.kind === "pen") {
        view.setState({
          stroke: {
            color: ink,
            points: [...(stroke?.points ?? []), at.point],
          },
        });
        return;
      }
      const from = toGraphPoint(at.viewport, at.size, active.last);
      const radius = ERASER_RADIUS / at.viewport.scale;
      const hit = store
        .getState()
        .drawing.filter(
          (line) =>
            erased?.has(line) !== true && touches(line, from, at.point, radius),
        );
      if (hit.length > 0) {
        view.setState({ erased: new Set([...(erased ?? []), ...hit]) });
      }
      active.last = at.pixel;
    };

    /** Takes the pointer's work over from the view, as one undo step. */
    const endDrawing = (scale: number) => {
      const { stroke, erased } = view.getState();
      view.setState({ stroke: undefined, erased: undefined });
      const s = store.getState();
      if (stroke !== undefined) {
        const points = simplify(stroke.points, STROKE_TOLERANCE / scale);
        s.setDrawing([...s.drawing, { ...stroke, points }], "command.draw");
      } else if (erased !== undefined) {
        s.setDrawing(
          s.drawing.filter((line) => !erased.has(line)),
          "command.erase",
        );
      }
    };

    const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
      lastPointer.current = event.pointerType;
      if (event.button !== 0 || press.current !== undefined) return;
      const at = locate(session, event.currentTarget, event);
      const { pixel, point } = at;
      const { editor } = store.getState();
      const { tool } = view.getState();
      if (tool === "pen" || tool === "eraser") {
        event.currentTarget.setPointerCapture(event.pointerId);
        press.current = {
          pointerId: event.pointerId,
          kind: tool,
          target: undefined,
          before: editor,
          grip: { x: 0, y: 0 },
          last: pixel,
          dragging: true,
        };
        // The drawing must not move under the pointer.
        view.setState({ manual: at.viewport });
        draw(press.current, at);
        return;
      }
      const target = targetAt(event);
      const pos =
        target?.kind === "node" ? editor.layout.get(target.id) : undefined;

      event.currentTarget.setPointerCapture(event.pointerId);
      press.current = {
        pointerId: event.pointerId,
        kind:
          pos === undefined
            ? "pan"
            : event.shiftKey && tool === undefined
              ? "draw-edge"
              : "move-node",
        target,
        before: editor,
        grip: pos === undefined ? { x: 0, y: 0 } : minus(pos, point),
        last: pixel,
        dragging: false,
      };
    };

    const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
      const active = press.current;
      if (active?.pointerId !== event.pointerId) return;
      const at = locate(session, event.currentTarget, event);
      if (active.kind === "pen" || active.kind === "eraser") {
        const native = event.nativeEvent;
        // Safari before 18.2 does not have it.
        const all =
          "getCoalescedEvents" in native ? native.getCoalescedEvents() : [];
        for (const step of all.length > 0 ? all : [event]) {
          draw(active, locate(session, event.currentTarget, step));
        }
        return;
      }
      const moved = minus(at.pixel, active.last);

      if (!active.dragging) {
        if (Math.hypot(moved.x, moved.y) < DRAG_THRESHOLD) return;
        active.dragging = true;
        // A view that follows the graph would run away from the pointer.
        view.setState({ manual: at.viewport });
      }
      if (active.kind === "pan") {
        view.setState({ manual: panBy(at.viewport, moved) });
        active.last = at.pixel;
        return;
      }
      if (
        active.target === undefined ||
        store.getState().editor.graph !== active.before.graph
      ) {
        // Changed under the drag, as by Ctrl+Z: the id may mean another node now.
        abort();
        return;
      }
      const { id } = active.target;
      if (active.kind === "draw-edge") {
        view.setState({ newEdge: { from: id, to: at.point } });
      } else {
        forceLayout.dragTo(id, plus(at.point, active.grip));
      }
    };

    const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
      const active = press.current;
      if (active?.pointerId !== event.pointerId) return;
      press.current = undefined;
      const { target, before, grip } = active;
      if (active.kind === "pen" || active.kind === "eraser") {
        endDrawing(locate(session, event.currentTarget, event).viewport.scale);
        return;
      }

      if (!active.dragging && view.getState().tool === "fill") {
        if (target !== undefined) paint(session, target);
        return;
      }
      if (!active.dragging) {
        view.setState({ selection: target });
        if (target !== undefined && active.kind === "move-node") {
          togglePin(session, target.id);
        }
        return;
      }
      view.setState({ newEdge: undefined });
      const s = store.getState();
      if (target !== undefined && s.editor.graph === before.graph) {
        if (active.kind === "draw-edge") {
          const end = targetAt(event);
          if (end?.kind === "node") connect(session, target.id, end.id);
        } else if (active.kind === "move-node") {
          const { point } = locate(session, event.currentTarget, event);
          const to = plus(point, grip);
          s.dispatch(moveNodes(before, "canvas", new Map([[target.id, to]])));
        }
      }
      forceLayout.endDrag();
    };

    const onPointerCancel = (event: PointerEvent<SVGSVGElement>) => {
      const active = press.current;
      if (active?.pointerId !== event.pointerId) return;
      // The browser took the pointer away: keep what was moved or drawn, but do not add an
      // edge.
      if (active.kind !== "pan" && active.kind !== "draw-edge")
        onPointerUp(event);
      else abort();
    };

    const onMouseDown = (event: MouseEvent<SVGSVGElement>) => {
      // A double-click would select a word of the text after the canvas. The first press
      // stays as it is, because it takes the focus out of the text box.
      if (event.detail > 1) event.preventDefault();
    };

    const onDoubleClick = (event: MouseEvent<SVGSVGElement>) => {
      // Touch does not edit the structure (D15).
      if (lastPointer.current === "touch") return;
      // Two quick clicks with a tool are two uses of it.
      if (view.getState().tool !== undefined) return;
      const target = targetAt(event);
      if (target === undefined) {
        const { point, viewport } = locate(session, event.currentTarget, event);
        view.setState({ manual: viewport });
        addNodeAt(session, point);
      } else if (target.kind === "node") {
        view.setState(({ labelRequests }) => ({
          selection: target,
          labelRequests: labelRequests + 1,
        }));
      } else if (store.getState().editor.graph.weighted) {
        view.setState({ editedEdge: target.id });
      }
    };

    return {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onMouseDown,
      onDoubleClick,
    };
  }, [session]);
}

interface ClientPoint {
  readonly clientX: number;
  readonly clientY: number;
}

function locate(
  { store, view }: CanvasSession,
  element: Element,
  { clientX, clientY }: ClientPoint,
) {
  const { left, top, width, height } = element.getBoundingClientRect();
  const size = { width, height };
  const pixel = { x: clientX - left, y: clientY - top };
  const viewport = viewportOf(
    view.getState(),
    store.getState().editor.layout,
    size,
  );
  return { size, pixel, viewport, point: toGraphPoint(viewport, size, pixel) };
}

/** What is drawn at the pointer; event.target is the canvas itself while it is captured. */
function targetAt({ clientX, clientY }: ClientPoint): Selection | undefined {
  const element = document.elementFromPoint(clientX, clientY);
  const node = element?.closest("[data-node]")?.getAttribute("data-node");
  if (node != null) return { kind: "node", id: Number(node) };
  const edge = element?.closest("[data-edge]")?.getAttribute("data-edge");
  if (edge != null) return { kind: "edge", id: Number(edge) };
  return undefined;
}

/** Browsers report the wheel in pixels, lines or pages; a pinch reports small steps. */
function wheelFactor({ deltaY, deltaMode, ctrlKey }: WheelEvent): number {
  const unit =
    deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 0.05
      : deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? 1
        : 0.002;
  return 2 ** (-deltaY * unit * (ctrlKey ? 10 : 1));
}
