import { createStore, type StoreApi } from "zustand/vanilla";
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

/** What the page shows besides the graph; never saved and not part of the history. */
export interface ViewState {
  /** Set once the user zooms, pans or drags. Until then the view follows the graph. */
  readonly manual: Viewport | undefined;
  readonly selection: Selection | undefined;
  /** The edge whose weight editor is open. */
  readonly editedEdge: EdgeId | undefined;
  /** The edge being drawn, from a node to the pointer. */
  readonly newEdge: { readonly from: NodeId; readonly to: Point } | undefined;
  readonly notice: I18nMessage | undefined;
  readonly shortcutsOpen: boolean;
  readonly exportOpen: boolean;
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
    editedEdge: undefined,
    newEdge: undefined,
    notice,
    shortcutsOpen: false,
    exportOpen: false,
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

export const viewportOf = (
  { manual }: Pick<ViewState, "manual">,
  layout: Layout,
  size: Size,
): Viewport => manual ?? fitViewport(layout, size);
