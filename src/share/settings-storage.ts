import {
  type Appearance,
  isDefaultAppearance,
  readAppearance,
} from "./appearance.ts";
import type { KeyValueStorage } from "./graph-storage.ts";

/** UI settings, kept apart from the graph and never part of a link (D21). */
export interface Settings {
  /** Missing: follow the operating system. */
  readonly theme?: "light" | "dark" | undefined;
  /** Missing: the default sizes (D62). */
  readonly appearance?: Appearance | undefined;
  /** Missing: the right column is shown (D61). */
  readonly sidebarHidden?: true | undefined;
}

export const SETTINGS_KEY = "graph-snap:settings";

/** Losing a setting is not worth a message, so a refusal is ignored. */
export function saveSettings(
  storage: KeyValueStorage,
  settings: Settings,
): void {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage is full or blocked: the setting lasts until the page is closed.
  }
}

/** Changes some settings and keeps the others; undefined goes back to the default. */
export function updateSettings(
  storage: KeyValueStorage,
  changes: Settings,
): void {
  saveSettings(storage, { ...loadSettings(storage), ...changes });
}

/** Anything that cannot be read is left out. */
export function loadSettings(storage: KeyValueStorage): Settings {
  try {
    const value: unknown = JSON.parse(storage.getItem(SETTINGS_KEY) ?? "{}");
    if (typeof value !== "object" || value === null) return {};
    const theme = "theme" in value ? value.theme : undefined;
    const appearance = readAppearance(
      "appearance" in value ? value.appearance : undefined,
    );
    return {
      ...(theme === "light" || theme === "dark" ? { theme } : {}),
      ...(isDefaultAppearance(appearance) ? {} : { appearance }),
      ...("sidebarHidden" in value && value.sidebarHidden === true
        ? { sidebarHidden: true }
        : {}),
    };
  } catch {
    return {};
  }
}
