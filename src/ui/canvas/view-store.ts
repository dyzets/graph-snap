import { createStore, type StoreApi } from "zustand/vanilla";
import type { Stroke } from "../../core/drawing.ts";
import type {
  EdgeId,
  EditorState,
  Graph,
  Layout,
  NodeId,
} from "../../core/graph.ts";
import type { I18nMessage } from "../../core/i18n-key.ts";
import type { Point } from "../../core/place-nodes.ts";
import type { EditorStore } from "../../store/editor-store.ts";
import { fitViewport, type Size, type Viewport } from "./viewport.ts";

export type Selection =
  | { readonly kind: "node"; readonly id: NodeId }
  | { readonly kind: "edge"; readonly id: EdgeId };

/** What a press on the canvas does instead of editing the graph (D66). */
export type Tool = "fill" | "pen" | "eraser";

/** What the page shows besides the graph; never saved and not part of the history. */
export interface ViewState {
  /** Set once the user zooms, pans or drags. Until then the view follows the graph. */
  readonly manual: Viewport | undefined;
  readonly selection: Selection | undefined;
  /** Counts double-clicks on nodes, each of which focuses the label field (D51). */
  readonly labelRequests: number;
  /** The edge whose weight editor is open. */
  readonly editedEdge: EdgeId | undefined;
  /** The edge being drawn, from a node to the pointer. */
  readonly newEdge: { readonly from: NodeId; readonly to: Point } | undefined;
  readonly tool: Tool | undefined;
  /** The color of the tools; null for the default. */
  readonly ink: string | null;
  /** The line being drawn, and those the eraser has touched, until the pointer is up. */
  readonly stroke: Stroke | undefined;
  readonly erased: ReadonlySet<Stroke> | undefined;
  readonly notice: I18nMessage | undefined;
  readonly shortcutsOpen: boolean;
  readonly exportOpen: boolean;
  readonly randomOpen: boolean;
  /** Presentation mode (D50). */
  readonly presenting: boolean;
  /** From a link, waiting for the user to replace the current graph or keep it. */
  readonly linkedGraph: EditorState | undefined;
}

export type ViewStore = StoreApi<ViewState>;

/** The selection and the weight editor close when their node or edge is gone. */
export function createViewStore(
  store: EditorStore,
  notice?: I18nMessage,
): ViewStore {
  const view = createStore<ViewState>()(() => ({
    manual: undefined,
    selection: undefined,
    labelRequests: 0,
    editedEdge: undefined,
    newEdge: undefined,
    tool: undefined,
    ink: null,
    stroke: undefined,
    erased: undefined,
    notice,
    shortcutsOpen: false,
    exportOpen: false,
    randomOpen: false,
    presenting: false,
    linkedGraph: undefined,
  }));
  store.subscribe((now, before) => {
    const [next, previous] = [now.editor.graph, before.editor.graph];
    if (next === previous) return;
    const { selection, editedEdge } = view.getState();
    if (selection !== undefined && !isSame(selection, previous, next)) {
      view.setState({ selection: undefined });
    }
    if (
      editedEdge !== undefined &&
      !(
        next.weighted &&
        isSame({ kind: "edge", id: editedEdge }, previous, next)
      )
    ) {
      view.setState({ editedEdge: undefined });
    }
  });
  return view;
}

/** Whether an id still means the same thing: deleting a node renumbers others (D16). */
function isSame({ kind, id }: Selection, before: Graph, after: Graph): boolean {
  if (kind === "node") return after.nodes.size === before.nodes.size;
  const [a, b] = [before.edges.get(id), after.edges.get(id)];
  return a !== undefined && a.u === b?.u && a.v === b.v;
}

/** How much larger everything is in presentation mode (D50). */
export const PRESENTATION_SCALE = 1.25;

export const viewportOf = (
  { manual, presenting }: Pick<ViewState, "manual" | "presenting">,
  layout: Layout,
  size: Size,
): Viewport =>
  manual ?? fitViewport(layout, size, presenting ? PRESENTATION_SCALE : 1);

/** A view zoomed by hand keeps its center and grows or shrinks with the mode. */
export function setPresenting(view: ViewStore, presenting: boolean): void {
  const state = view.getState();
  if (state.presenting === presenting) return;
  const factor = presenting ? PRESENTATION_SCALE : 1 / PRESENTATION_SCALE;
  const { manual } = state;
  view.setState({
    presenting,
    manual: manual && { ...manual, scale: manual.scale * factor },
  });
}
