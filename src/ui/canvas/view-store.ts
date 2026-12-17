import { createStore, type StoreApi } from "zustand/vanilla";
import type { Layout } from "../../core/graph.ts";
import { fitViewport, type Size, type Viewport } from "./viewport.ts";

export interface ViewState {
  /** Set once the user zooms, pans or drags. Until then the view follows the graph. */
  readonly manual: Viewport | undefined;
}

export type ViewStore = StoreApi<ViewState>;

export const createViewStore = (): ViewStore =>
  createStore<ViewState>()(() => ({ manual: undefined }));

export const viewportOf = (
  { manual }: ViewState,
  layout: Layout,
  size: Size,
): Viewport => manual ?? fitViewport(layout, size);
