import { createStore, type StoreApi } from "zustand/vanilla";
import type { KeyValueStorage } from "../share/graph-storage.ts";
import { loadSettings, saveSettings } from "../share/settings-storage.ts";

export type ThemeName = "light" | "dark";

export interface ThemeState {
  readonly shown: ThemeName;
  readonly toggle: () => void;
}

export type ThemeStore = StoreApi<ThemeState>;

/** The part of a MediaQueryList used here, so that tests can stand in for the OS. */
export interface DarkModeQuery {
  readonly matches: boolean;
  addEventListener(type: "change", listener: () => void): void;
}

/**
 * Follows the OS until the user switches by hand (spec 3.2). Switching back to what the OS
 * shows follows it again, so no separate "system" setting is needed.
 */
export function createThemeStore(
  storage: KeyValueStorage,
  osDark: DarkModeQuery,
  /** Gets the theme chosen by hand, or undefined while following the OS. */
  apply: (chosen: ThemeName | undefined) => void,
): ThemeStore {
  let chosen = loadSettings(storage).theme;
  const os = (): ThemeName => (osDark.matches ? "dark" : "light");

  const store = createStore<ThemeState>()((set, get) => ({
    shown: chosen ?? os(),
    toggle: () => {
      const next = get().shown === "dark" ? "light" : "dark";
      chosen = next === os() ? undefined : next;
      saveSettings(storage, chosen === undefined ? {} : { theme: chosen });
      apply(chosen);
      set({ shown: next });
    },
  }));
  osDark.addEventListener("change", () => {
    store.setState({ shown: chosen ?? os() });
  });
  apply(chosen);
  return store;
}
