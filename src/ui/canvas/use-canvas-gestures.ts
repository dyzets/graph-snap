import {
  type PointerEvent,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { moveNodes } from "../../core/commands/index.ts";
import type { EditorState, NodeId } from "../../core/graph.ts";
import type { Point } from "../../core/place-nodes.ts";
import type { EditorSession } from "../editor-session.ts";
import { viewportOf } from "./view-store.ts";
import { panBy, toGraphPoint, zoomAt } from "./viewport.ts";

/** A press that moves less than this is a click, so clicking never pins a node. */
const DRAG_THRESHOLD = 4;

interface Pan {
  readonly kind: "pan";
  readonly pointerId: number;
  last: Point;
}

interface NodeDrag {
  readonly kind: "node";
  readonly pointerId: number;
  readonly id: NodeId;
  /** The state when the node was pressed; undo goes back to its position there. */
  readonly before: EditorState;
  readonly pressedAt: Point;
  /** From the pointer to the node's center, so the node does not jump to the pointer. */
  readonly grip: Point;
  /** Where the node was dragged to; undefined until the press becomes a drag. */
  to: Point | undefined;
}

const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });

/** Wheel: zoom. Drag the background: pan. Drag a node: move and pin it (spec 3.2). */
export function useCanvasGestures(
  svg: RefObject<SVGSVGElement | null>,
  { store, view, forceLayout }: EditorSession,
) {
  const gesture = useRef<Pan | NodeDrag>(undefined);

  useEffect(() => {
    const element = svg.current;
    if (element === null) return;
    const onWheel = (event: WheelEvent) => {
      // The page must not scroll, nor zoom when a trackpad pinch arrives as Ctrl+wheel.
      event.preventDefault();
      const { size, pixel } = locate(element, event);
      const viewport = viewportOf(
        view.getState(),
        store.getState().editor.layout,
        size,
      );
      view.setState({
        manual: zoomAt(viewport, size, pixel, wheelFactor(event)),
      });
    };
    // React's onWheel is passive and could not prevent the default.
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      element.removeEventListener("wheel", onWheel);
    };
  }, [svg, store, view]);

  return useMemo(() => {
    const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
      if (event.button !== 0 || gesture.current !== undefined) return;
      const { size, pixel } = locate(event.currentTarget, event);
      const { editor } = store.getState();
      const { pointerId } = event;
      const id = nodeAt(event.target);
      const pos = id === undefined ? undefined : editor.layout.get(id);

      event.currentTarget.setPointerCapture(pointerId);
      if (id === undefined || pos === undefined) {
        gesture.current = { kind: "pan", pointerId, last: pixel };
        return;
      }
      const viewport = viewportOf(view.getState(), editor.layout, size);
      gesture.current = {
        kind: "node",
        pointerId,
        id,
        before: editor,
        pressedAt: pixel,
        grip: minus(pos, toGraphPoint(viewport, size, pixel)),
        to: undefined,
      };
    };

    const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
      const active = gesture.current;
      if (active?.pointerId !== event.pointerId) return;
      const { size, pixel } = locate(event.currentTarget, event);
      const { editor } = store.getState();
      const viewport = viewportOf(view.getState(), editor.layout, size);

      if (active.kind === "pan") {
        view.setState({ manual: panBy(viewport, minus(pixel, active.last)) });
        active.last = pixel;
        return;
      }
      if (editor.graph !== active.before.graph) {
        // Changed under the drag, as by Ctrl+Z: the id may mean another node now.
        forceLayout.endDrag();
        gesture.current = undefined;
        return;
      }
      if (active.to === undefined) {
        const { x, y } = minus(pixel, active.pressedAt);
        if (Math.hypot(x, y) < DRAG_THRESHOLD) return;
        // A view that follows the graph would run away from the pointer.
        view.setState({ manual: viewport });
      }
      const at = toGraphPoint(viewport, size, pixel);
      active.to = { x: at.x + active.grip.x, y: at.y + active.grip.y };
      forceLayout.dragTo(active.id, active.to);
    };

    const onPointerEnd = (event: PointerEvent<SVGSVGElement>) => {
      const active = gesture.current;
      if (active?.pointerId !== event.pointerId) return;
      gesture.current = undefined;
      if (active.kind === "pan" || active.to === undefined) return;

      const s = store.getState();
      if (s.editor.graph === active.before.graph) {
        const to = new Map([[active.id, { ...active.to, pinned: true }]]);
        s.dispatch(moveNodes(active.before, "canvas", to));
      }
      forceLayout.endDrag();
    };

    return {
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
    };
  }, [store, view, forceLayout]);
}

function locate(
  element: Element,
  event: { readonly clientX: number; readonly clientY: number },
) {
  const { left, top, width, height } = element.getBoundingClientRect();
  return {
    size: { width, height },
    pixel: { x: event.clientX - left, y: event.clientY - top },
  };
}

function nodeAt(target: EventTarget): NodeId | undefined {
  if (!(target instanceof Element)) return undefined;
  const id = target.closest("[data-node]")?.getAttribute("data-node");
  return id == null ? undefined : Number(id);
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
