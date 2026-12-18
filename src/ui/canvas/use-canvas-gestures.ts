import {
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { moveNodes } from "../../core/commands/index.ts";
import type { EditorState } from "../../core/graph.ts";
import type { Point } from "../../core/place-nodes.ts";
import type { EditorSession } from "../editor-session.ts";
import { addNodeAt, connect, togglePin } from "./edits.ts";
import { type Selection, viewportOf } from "./view-store.ts";
import { panBy, toGraphPoint, zoomAt } from "./viewport.ts";

/** A press that moves less than this is a click, which pins a node instead of moving it. */
const DRAG_THRESHOLD = 4;

interface Press {
  readonly pointerId: number;
  readonly kind: "pan" | "move-node" | "draw-edge";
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
 * Double-click: add a node or edit a weight.
 */
export function useCanvasGestures(
  svg: RefObject<SVGSVGElement | null>,
  session: EditorSession,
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
    return () => {
      element.removeEventListener("wheel", onWheel);
    };
  }, [svg, session]);

  return useMemo(() => {
    const { store, view, forceLayout } = session;

    const abort = () => {
      press.current = undefined;
      view.setState({ newEdge: undefined });
      forceLayout.endDrag();
    };

    const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
      lastPointer.current = event.pointerType;
      if (event.button !== 0 || press.current !== undefined) return;
      const { pixel, point } = locate(session, event.currentTarget, event);
      const { editor } = store.getState();
      const target = targetAt(event);
      const pos =
        target?.kind === "node" ? editor.layout.get(target.id) : undefined;

      event.currentTarget.setPointerCapture(event.pointerId);
      press.current = {
        pointerId: event.pointerId,
        kind:
          pos === undefined
            ? "pan"
            : event.shiftKey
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
      // The browser took the pointer away: keep a moved node, but do not add an edge.
      if (active.kind === "move-node") onPointerUp(event);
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
  { store, view }: EditorSession,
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
