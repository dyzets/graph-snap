import { createStore, type StoreApi } from "zustand/vanilla";
import {
  type Appearance,
  DEFAULT_APPEARANCE,
  isDefaultAppearance,
} from "../../share/appearance.ts";
import type { KeyValueStorage } from "../../share/graph-storage.ts";
import { loadSettings, updateSettings } from "../../share/settings-storage.ts";

export type AppearanceStore = StoreApi<Appearance>;

/** The sizes of the canvas, saved with the UI settings on every change (D62). */
export function createAppearanceStore(
  storage: KeyValueStorage,
): AppearanceStore {
  const store = createStore<Appearance>()(
    () => loadSettings(storage).appearance ?? DEFAULT_APPEARANCE,
  );
  store.subscribe((appearance) => {
    updateSettings(storage, {
      appearance: isDefaultAppearance(appearance) ? undefined : appearance,
    });
  });
  return store;
}

export type SidebarTab = "algorithm" | "appearance" | "drawing";

export interface SidebarState {
  readonly hidden: boolean;
  readonly tab: SidebarTab;
  readonly toggle: () => void;
  readonly pick: (tab: SidebarTab) => void;
}

export type SidebarStore = StoreApi<SidebarState>;

/** The right column (D61). Only whether it is hidden is kept between visits. */
export function createSidebarStore(storage: KeyValueStorage): SidebarStore {
  return createStore<SidebarState>()((set, get) => ({
    hidden: loadSettings(storage).sidebarHidden === true,
    tab: "algorithm",
    toggle: () => {
      const hidden = !get().hidden;
      updateSettings(storage, { sidebarHidden: hidden ? true : undefined });
      set({ hidden });
    },
    pick: (tab) => {
      set({ tab });
    },
  }));
}
